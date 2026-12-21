import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import {
  TokenFlags,
  type Node,
  type TypeReferenceNode,
} from 'typescript/unstable/ast';
import {
  createIdentifier,
  createImportTypeNode,
  createLiteralTypeNode,
  createStringLiteral,
} from 'typescript/unstable/ast/factory';
import {
  isIdentifier,
  isImportDeclaration,
  isNamedImports,
  isParameterDeclaration,
  isPropertyDeclaration,
  isPropertySignatureDeclaration,
  isStringLiteral,
  isTemplateLiteralTypeNode,
  isTypeQueryNode,
  isTypeParameterDeclaration,
  isTypeReferenceNode,
} from 'typescript/unstable/ast/is';
import { visitEachChild } from 'typescript/unstable/ast/visitor';
import {
  API,
  NodeBuilderFlags,
  SignatureKind,
  SymbolFlags,
  TypeFlags,
  type Checker,
  type Project,
  type Signature,
  type Symbol,
  type Type,
} from 'typescript/unstable/async';

import { packages } from '@/scripts/packages';

// Generates REFERENCE.md from the emitted declarations: one line per public
// authoring export and one per prop or option, resolved by the TypeScript checker.
// Runs in `bun run build` after declarations; `--check` compares the staged
// file without writing.

const root = process.cwd();
const output = join(root, 'REFERENCE.md');
const check = process.argv.includes('--check');
const maxDocLength = 200;
const maxTypeLength = 300;
const minCollapsedRun = 8;
const typeFlags =
  NodeBuilderFlags.UseSingleQuotesForStringLiteralType |
  NodeBuilderFlags.UseAliasDefinedOutsideCurrentScope;
const absent = TypeFlags.Never | TypeFlags.Undefined;

// Source modules own the authoring boundary. Published declarations own the
// signatures and import paths; host and tooling entry points stay out.
const authoring = [
  ['@altertable/data-app', 'authoring/index.ts'],
  ['@altertable/data-app/config', 'authoring/index.ts'],
  ['@altertable/data-app/contract', 'authoring/contract.ts'],
  ['@altertable/data-app/client', 'authoring/client.ts'],
  ['@altertable/data-app/appearance', 'authoring/appearance.ts'],
  ['@altertable/data-app/format', 'core/format.ts'],
  ['@altertable/data-app-react', 'authoring/index.ts'],
  ['@altertable/data-app-react/ui', 'ui/index.ts'],
] as const;
const entryPoints = authoring.map(([specifier, source]) => {
  for (const { directory, manifest } of packages)
    for (const [subpath, target] of Object.entries(
      manifest.exports as Record<string, { types?: string }>
    )) {
      const name =
        subpath === '.' ? manifest.name : manifest.name + subpath.slice(1);
      if (name === specifier && target.types)
        return {
          specifier,
          file: resolve(root, directory, target.types),
          source: resolve(root, directory, 'src', source),
        };
    }
  throw new Error(`Unknown authoring entry point: ${specifier}`);
});

type Export = { name: string; symbol: Symbol; specifiers: string[] };
type Entry = Export & { kind: string; lines: string[] };
type Property = {
  name: string;
  optional: boolean;
  type: string;
  doc: string;
  variants?: string;
};

const failures: string[] = [];

function summarize(documentation: string) {
  const text = documentation.replace(/\s+/g, ' ').trim();
  if (text.length <= maxDocLength) return text;
  const sentences = text.match(/.*?[.!?](?=\s|$)|.+$/g) ?? [text];
  let summary = '';
  for (const sentence of sentences) {
    if (summary && summary.length + sentence.length > maxDocLength) break;
    summary += sentence;
  }
  return clip(summary.trim(), maxDocLength);
}

function clip(text: string, length: number) {
  return text.length > length
    ? `${text.slice(0, length - 1).trimEnd()}…`
    : text;
}

function fromDependency(symbol: Symbol) {
  return (
    symbol.declarations.length > 0 &&
    symbol.declarations.every(declaration =>
      declaration.path.includes('/node_modules/')
    )
  );
}

function dependencyName(path: string) {
  const name = path.match(/.*\/node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1];
  if (name === '@types/react') return 'React';
  if (name?.startsWith('@typescript/')) return 'built-in';
  return name ?? 'dependency';
}

/** Unique-symbol keys and private fields are internal and print unstable ids. */
function isSymbolKeyed(symbol: Symbol) {
  return /^__[@#]/.test(symbol.name);
}

class Reference {
  private readonly owners = new Map<number, string>();

  private readonly imports = new Map<
    string,
    Map<string, { module: string; exported: string }>
  >();

  private readonly checker: Checker;

  constructor(
    private readonly project: Project,
    /** Public export names by symbol id, which props may print instead of expanding. */
    private readonly exported: ReadonlyMap<number, string>
  ) {
    this.checker = project.checker;
  }

  private async doc(symbol: Symbol) {
    const [documentation, tags] = await Promise.all([
      this.checker.getDocumentationCommentOfSymbol(symbol),
      this.checker.getJsDocTagsOfSymbol(symbol),
    ]);
    const notes = [summarize(documentation)];
    for (const { name, text = '' } of tags) {
      if (name === 'deprecated')
        notes.unshift(`Deprecated${text ? `: ${summarize(text)}` : '.'}`);
      if (name === 'default' || name === 'defaultValue')
        notes.push(`Default: ${summarize(text)}.`);
    }
    return notes.filter(Boolean).join(' ');
  }

  private async text(type: Type, flags = 0) {
    const text = await this.checker.typeToString(
      type,
      undefined,
      typeFlags | flags
    );
    const flat = text.replace(/\s+/g, ' ').trim();
    return flags & NodeBuilderFlags.NoTruncation
      ? flat
      : clip(flat, maxTypeLength);
  }

  /**
   * A prop declared as a public alias, such as `icon: AppIconName`, keeps that
   * name, unless instantiation or intersection changed the type it resolves to.
   */
  private async publicAlias(property: Symbol, resolved: Type) {
    const defined =
      (await this.checker.getNonNullableType(resolved)) ?? resolved;
    // Intersected props, such as `AppIconProps.name`, also carry dependency declarations.
    for (const declaration of property.declarations) {
      const node = await declaration.resolve(this.project);
      const type =
        node &&
        (isPropertySignatureDeclaration(node) || isPropertyDeclaration(node))
          ? node.type
          : undefined;
      if (!type || !isTypeReferenceNode(type) || type.typeArguments?.length)
        continue;
      const symbol = await this.referenced(type);
      const name = symbol && this.exported.get(symbol.id);
      if (!symbol || !name) continue;
      const declared = await this.checker.getDeclaredTypeOfSymbol(symbol);
      if (declared.id === defined.id) return name;
    }
    return undefined;
  }

  private async referenced(node: TypeReferenceNode) {
    const symbol = await this.checker.getSymbolAtLocation(node.typeName);
    return symbol && symbol.flags & SymbolFlags.Alias
      ? this.checker.getAliasedSymbol(symbol)
      : symbol;
  }

  /** Whether a declaration, or a type alias it references, uses a template literal. */
  private async usesTemplateLiteral(
    symbol: Symbol,
    seen = new Set<number>()
  ): Promise<boolean> {
    if (seen.has(symbol.id)) return false;
    seen.add(symbol.id);
    const pending: Node[] = [];
    for (const declaration of symbol.declarations) {
      const node = await declaration.resolve(this.project);
      if (node) pending.push(node);
    }
    for (let node = pending.pop(); node; node = pending.pop()) {
      if (isTemplateLiteralTypeNode(node)) return true;
      if (isTypeReferenceNode(node)) {
        const target = await this.referenced(node);
        if (target && (await this.usesTemplateLiteral(target, seen)))
          return true;
      }
      node.forEachChild(child => {
        pending.push(child);
      });
    }
    return false;
  }

  /**
   * Lists every value of a closed literal union, such as icon names. Unions
   * generated from template literals, such as `QueryMaxAge`, keep a sample:
   * their documentation states the pattern.
   */
  private async listsEveryValue(symbol: Symbol, type: Type) {
    if (!type.isUnionType()) return false;
    const members = await type.getTypes();
    if (
      !members.every(member => member.flags & TypeFlags.StringOrNumberLiteral)
    )
      return false;
    return !(await this.usesTemplateLiteral(symbol));
  }

  private async typeOf(symbol: Symbol, context: string) {
    const type = await this.checker.getTypeOfSymbol(symbol);
    if (!type || type.isErrorType()) {
      failures.push(`${context} has no resolvable type.`);
      return undefined;
    }
    return type;
  }

  /** Object shapes whose properties are worth listing one per line. */
  private async shapes(type: Type): Promise<Type[] | undefined> {
    const defined = (await this.checker.getNonNullableType(type)) ?? type;
    if (defined.isUnionType()) {
      const members = await defined.getTypes();
      const shapes: Type[] = [];
      for (const member of members) {
        const shape = await this.shapes(member);
        if (!shape) return undefined;
        shapes.push(...shape);
      }
      return shapes.length ? shapes : undefined;
    }
    if (!(defined.flags & (TypeFlags.Object | TypeFlags.Intersection)))
      return undefined;
    if (
      (await this.checker.isArrayType(defined)) ||
      (await this.checker.isTupleType(defined))
    )
      return undefined;
    const [calls, constructs, properties] = await Promise.all([
      this.checker.getSignaturesOfType(defined, SignatureKind.Call),
      this.checker.getSignaturesOfType(defined, SignatureKind.Construct),
      this.checker.getPropertiesOfType(defined),
    ]);
    if (calls.length || constructs.length || !properties.length)
      return undefined;
    return [defined];
  }

  private async properties(shape: Type, context: string) {
    const properties: Property[] = [];
    const inherited = new Set<string>();
    for (const property of await this.checker.getPropertiesOfType(shape)) {
      if (fromDependency(property)) {
        inherited.add(dependencyName(property.declarations[0]!.path));
        continue;
      }
      if (isSymbolKeyed(property)) continue;
      const type = await this.typeOf(property, `${context}.${property.name}`);
      if (!type || type.flags & absent) continue;
      const optional = Boolean(property.flags & SymbolFlags.Optional);
      const doc = await this.doc(property);
      // Methods list one line per overload so no signature hides behind another's clip.
      const calls = await this.checker.getSignaturesOfType(
        (await this.checker.getNonNullableType(type)) ?? type,
        SignatureKind.Call
      );
      if (calls.length > 1) {
        for (const [index, call] of calls.entries())
          properties.push({
            name: property.name,
            optional,
            type: await this.signature(call, 'function'),
            doc: index === 0 ? doc : '',
          });
        continue;
      }
      let text =
        (await this.publicAlias(property, type)) ?? (await this.text(type));
      if (optional) text = text.replace(/ \| undefined$/, '');
      properties.push({ name: property.name, optional, type: text, doc });
    }
    return { properties, inherited };
  }

  /** Merges union variants: shared props once, the rest tagged by variant. */
  private async propertyLines(prefix: string, shapes: Type[]) {
    const variants = await Promise.all(
      shapes.map(shape => this.properties(shape, prefix))
    );
    const merged = new Map<string, Property & { in: number[] }>();
    for (const [index, { properties }] of variants.entries()) {
      for (const property of properties) {
        const key = `${property.name}\0${property.type}`;
        const existing = merged.get(key);
        if (existing) {
          existing.optional ||= property.optional;
          existing.in.push(index + 1);
        } else merged.set(key, { ...property, in: [index + 1] });
      }
    }
    const total = variants.length;
    const lines = collapse(
      prefix,
      [...merged.values()].map(({ in: present, ...property }) =>
        present.length === total
          ? property
          : {
              ...property,
              variants: `${present.length > 1 ? 'variants' : 'variant'} ${present.join(', ')} of ${total}`,
            }
      )
    );
    const inherited = new Set(
      variants.flatMap(variant => [...variant.inherited])
    );
    if (inherited.size)
      lines.push(
        `${prefix}.…: plus props inherited from ${[...inherited]
          .sort((left, right) => left.localeCompare(right, 'en'))
          .join(', ')}`
      );
    return lines;
  }

  private async kind(name: string, signatures: readonly Signature[]) {
    if (/^use[A-Z]/.test(name)) return 'hook';
    if (!/^[A-Z]/.test(name)) return 'function';
    for (const signature of signatures) {
      const returned = await this.checker.getReturnTypeOfSignature(signature);
      const text = returned ? await this.text(returned) : '';
      if (!/^(?:Element|ReactNode|JSX\.Element)\b/.test(text))
        return 'function';
    }
    return 'component';
  }

  private parameterName(parameter: Symbol, kind: string) {
    if (!parameter.name.startsWith('__')) return parameter.name;
    return kind === 'component' ? 'props' : 'options';
  }

  private async externalImports(path: string) {
    const cached = this.imports.get(path);
    if (cached) return cached;
    const imports = new Map<string, { module: string; exported: string }>();
    const source = await this.project.program.getSourceFile(path);
    for (const statement of source?.statements ?? []) {
      if (
        !isImportDeclaration(statement) ||
        !isStringLiteral(statement.moduleSpecifier) ||
        statement.moduleSpecifier.text.startsWith('.')
      )
        continue;
      const bindings = statement.importClause?.namedBindings;
      if (!bindings || !isNamedImports(bindings)) continue;
      for (const binding of bindings.elements)
        imports.set(binding.name.text, {
          module: statement.moduleSpecifier.text,
          exported: binding.propertyName?.text ?? binding.name.text,
        });
    }
    this.imports.set(path, imports);
    return imports;
  }

  /** Parameter symbols never carry `SymbolFlags.Optional`; read the declaration. */
  private async isOptionalParameter(symbol: Symbol) {
    const node = await symbol.declarations[0]?.resolve(this.project);
    return Boolean(
      node &&
      isParameterDeclaration(node) &&
      (node.questionToken || node.initializer)
    );
  }

  /** Keep declared types, qualifying imported values whose local aliases are opaque. */
  private async declared(symbol: Symbol | undefined) {
    const declaration = symbol?.declarations[0];
    const node = await declaration?.resolve(this.project);
    if (!node || !declaration) return undefined;
    const type = isTypeParameterDeclaration(node)
      ? node
      : isParameterDeclaration(node)
        ? node.type
        : undefined;
    if (!type) return undefined;
    const imports = await this.externalImports(declaration.path);
    function qualify(node: Node): Node {
      if (isTypeQueryNode(node) && isIdentifier(node.exprName)) {
        const imported = imports.get(node.exprName.text);
        if (imported)
          return createImportTypeNode(
            true,
            createLiteralTypeNode(
              createStringLiteral(imported.module, TokenFlags.SingleQuote)
            ),
            undefined,
            createIdentifier(imported.exported),
            node.typeArguments
          );
      }
      return visitEachChild(node, qualify);
    }
    return (await this.project.emitter.printNode(qualify(type))).replace(
      /\s+/g,
      ' '
    );
  }

  private async signature(signature: Signature, kind: string) {
    const typeParameters = await Promise.all(
      (await signature.getTypeParameters()).map(
        async parameter =>
          (await this.declared(await parameter.getSymbol())) ??
          (await this.text(parameter))
      )
    );
    const parameters = await signature.getParameters();
    const list = await Promise.all(
      parameters.map(async (parameter, index) => {
        const type = await this.checker.getTypeOfSymbol(parameter);
        const rest =
          signature.hasRestParameter && index === parameters.length - 1
            ? '...'
            : '';
        const optional = (await this.isOptionalParameter(parameter)) ? '?' : '';
        let text =
          (await this.declared(parameter)) ??
          (type ? await this.text(type) : 'unknown');
        if (text.startsWith('{') && type && (await this.shapes(type)))
          text = '{…}';
        return `${rest}${this.parameterName(parameter, kind)}${optional}: ${clip(text, maxTypeLength)}`;
      })
    );
    const generic = typeParameters.length
      ? `<${typeParameters.join(', ')}>`
      : '';
    const returned = await this.checker.getReturnTypeOfSignature(signature);
    const result =
      kind === 'component' || !returned ? '' : `: ${await this.text(returned)}`;
    return clip(`${generic}(${list.join(', ')})${result}`, maxTypeLength);
  }

  private async callable(name: string, type: Type, factory = true) {
    const signatures = await this.checker.getSignaturesOfType(
      type,
      SignatureKind.Call
    );
    const kind = await this.kind(name, signatures);
    const heads: string[] = [];
    const members: string[] = [];
    for (const signature of signatures) {
      heads.push(await this.signature(signature, kind));
      for (const parameter of await signature.getParameters()) {
        const parameterType = await this.checker.getTypeOfSymbol(parameter);
        const shapes = parameterType && (await this.shapes(parameterType));
        if (!parameterType || !shapes) continue;
        const prefix =
          kind === 'component' && signatures.length === 1
            ? name
            : `${name}.${this.parameterName(parameter, kind)}`;
        const owner =
          (await parameterType.getAliasSymbol()) ??
          (await parameterType.getSymbol());
        const properties = await this.propertyLines(prefix, shapes);
        // An opaque type, such as a chart link, lists nothing to point to.
        if (owner && properties.length > 0 && !this.owners.has(owner.id))
          this.owners.set(owner.id, prefix);
        members.push(...properties);
      }
    }
    // A factory returning an anonymous object of functions lists each one as `name().member`.
    if (factory && kind === 'function' && signatures.length === 1)
      members.push(...(await this.factoryMembers(name, signatures[0]!)));
    for (const property of await this.checker.getPropertiesOfType(type)) {
      if (fromDependency(property) || isSymbolKeyed(property)) continue;
      const member = await this.typeOf(property, `${name}.${property.name}`);
      if (!member) continue;
      const calls = await this.checker.getSignaturesOfType(
        member,
        SignatureKind.Call
      );
      const memberKind = await this.kind(property.name, calls);
      const text = calls.length
        ? (
            await Promise.all(
              calls.map(call => this.signature(call, memberKind))
            )
          ).join('; ')
        : await this.text(member);
      members.push(`${name}.${property.name}: ${text}`);
    }
    return {
      kind,
      head: heads.join('; '),
      members: [...new Set(members)],
    };
  }

  /** One line per method of a signature's returned object, without expanding further. */
  private async methods(prefix: string, signature: Signature) {
    const returned = await this.checker.getReturnTypeOfSignature(signature);
    if (!returned) return [];
    const lines: string[] = [];
    for (const property of await this.checker.getPropertiesOfType(returned)) {
      if (fromDependency(property) || isSymbolKeyed(property)) continue;
      const member = await this.checker.getTypeOfSymbol(property);
      if (!member || member.isErrorType()) continue;
      const calls = await this.checker.getSignaturesOfType(
        member,
        SignatureKind.Call
      );
      if (!calls.length) continue;
      const doc = await this.doc(property);
      for (const [index, call] of calls.entries())
        lines.push(
          joinDoc(
            `${prefix}.${property.name}: ${await this.signature(call, 'function')}`,
            index === 0 ? doc : ''
          )
        );
    }
    return lines;
  }

  private async factoryMembers(name: string, signature: Signature) {
    const returned = await this.checker.getReturnTypeOfSignature(signature);
    // Primitives return built-in methods, which are not part of this API.
    if (
      !returned ||
      !(returned.flags & TypeFlags.Object) ||
      (await returned.getAliasSymbol())
    )
      return [];
    const properties = await this.checker.getPropertiesOfType(returned);
    const lines: string[] = [];
    for (const property of properties) {
      const member = await this.typeOf(property, `${name}().${property.name}`);
      if (!member) return [];
      const calls = await this.checker.getSignaturesOfType(
        member,
        SignatureKind.Call
      );
      if (!calls.length) return [];
      const prefix = `${name}().${property.name}`;
      const { head, members } = await this.callable(prefix, member, false);
      const doc = await this.doc(property);
      lines.push(joinDoc(`${prefix}: ${head}`, doc), ...members);
      // What the factory method returns, such as a view's dataset() and metric().
      if (calls.length === 1)
        lines.push(...(await this.methods(`${prefix}()`, calls[0]!)));
    }
    return lines;
  }

  async value(exported: Export): Promise<Entry> {
    const { name, symbol } = exported;
    const doc = await this.doc(symbol);
    const type = await this.typeOf(symbol, name);
    if (!type) return { ...exported, kind: 'unresolved', lines: [] };
    const calls = await this.checker.getSignaturesOfType(
      type,
      SignatureKind.Call
    );
    if (calls.length) {
      const { kind, head, members } = await this.callable(name, type);
      return { ...exported, kind, lines: [joinDoc(head, doc), ...members] };
    }
    const shapes = await this.shapes(type);
    if (shapes) {
      const named = await type.getAliasSymbol();
      return {
        ...exported,
        kind: 'const',
        lines: [
          joinDoc(named ? await this.text(type) : '', doc),
          ...(await this.propertyLines(name, shapes)),
        ],
      };
    }
    return {
      ...exported,
      kind: 'const',
      lines: [joinDoc(await this.text(type), doc)],
    };
  }

  async type(exported: Export): Promise<Entry> {
    const { name, symbol } = exported;
    const doc = await this.doc(symbol);
    const type = await this.checker.getDeclaredTypeOfSymbol(symbol);
    if (type.isErrorType()) {
      failures.push(`${name} has no resolvable type.`);
      return { ...exported, kind: 'unresolved', lines: [] };
    }
    const kind =
      symbol.flags & SymbolFlags.Class
        ? 'class'
        : symbol.flags & SymbolFlags.Enum
          ? 'enum'
          : 'type';
    const parameters = (await type.getAliasTypeArguments()).length
      ? await type.getAliasTypeArguments()
      : type.isClassOrInterface()
        ? await type.getTypeParameters()
        : [];
    const generic = parameters.length
      ? `<${(await Promise.all(parameters.map(parameter => this.text(parameter)))).join(', ')}>`
      : '';
    const owner = this.owners.get(symbol.id);
    const shapes = await this.shapes(type);
    if (owner && shapes)
      return {
        ...exported,
        kind,
        lines: [joinDoc(`${generic} = props listed as ${owner}.*`, doc)],
      };
    if (shapes)
      return {
        ...exported,
        kind,
        lines: [
          joinDoc(generic, doc),
          ...(await this.propertyLines(name, shapes)),
        ],
      };
    const flags =
      NodeBuilderFlags.InTypeAlias |
      ((await this.listsEveryValue(symbol, type))
        ? NodeBuilderFlags.NoTruncation
        : 0);
    return {
      ...exported,
      kind,
      lines: [joinDoc(`${generic} = ${await this.text(type, flags)}`, doc)],
    };
  }
}

function joinDoc(text: string, doc: string) {
  return [text.trim(), doc].filter(Boolean).join(' — ');
}

/** Long runs of undocumented props with one type, such as style tokens, share a line. */
function collapse(prefix: string, properties: Property[]) {
  const lines: string[] = [];
  function line({ name, optional, type, doc, variants }: Property) {
    return `${prefix}.${name}${optional ? '?' : ''}: ${type}${variants ? ` [${variants}]` : ''}${doc ? ` — ${doc}` : ''}`;
  }
  for (let start = 0; start < properties.length;) {
    const first = properties[start]!;
    let end = start + 1;
    function plain(property: Property) {
      return (
        !property.doc &&
        !property.variants &&
        property.type === first.type &&
        property.optional === first.optional
      );
    }
    while (end < properties.length && plain(first) && plain(properties[end]!))
      end++;
    if (end - start >= minCollapsedRun) {
      const names = properties.slice(start, end).map(({ name }) => name);
      lines.push(
        `${prefix}.{${names.join(', ')}}${first.optional ? '?' : ''}: ${first.type}`
      );
    } else
      for (const property of properties.slice(start, end))
        lines.push(line(property));
    start = end;
  }
  return lines;
}

async function collect({ checker, program }: Project) {
  const exports = new Map<string, Export>();
  for (const { specifier, file, source: boundary } of entryPoints) {
    const authoringSource = await program.getSourceFile(boundary);
    const authoringModule =
      authoringSource && (await checker.getSymbolAtLocation(authoringSource));
    if (!authoringModule) {
      failures.push(
        `${specifier}: cannot load authoring boundary ${boundary}.`
      );
      continue;
    }
    const selected = new Set(
      (await checker.getExportsOfModule(authoringModule)).map(
        symbol => symbol.name
      )
    );
    const source = await program.getSourceFile(file);
    const module = source && (await checker.getSymbolAtLocation(source));
    if (!module) {
      failures.push(`${specifier}: cannot load ${file}; build first.`);
      continue;
    }
    for (const exported of await checker.getExportsOfModule(module)) {
      if (!selected.delete(exported.name)) continue;
      const symbol =
        exported.flags & SymbolFlags.Alias
          ? await checker.getAliasedSymbol(exported)
          : exported;
      if (
        (await checker.isUnknownSymbol(symbol)) ||
        !symbol.declarations.length
      ) {
        failures.push(
          `${specifier}: export ${exported.name} does not resolve.`
        );
        continue;
      }
      const key = `${exported.name}\0${symbol.id}`;
      const existing = exports.get(key);
      if (existing) existing.specifiers.push(specifier);
      else
        exports.set(key, {
          name: exported.name,
          symbol,
          specifiers: [specifier],
        });
    }
    for (const name of selected)
      failures.push(`${specifier}: authoring export ${name} is not published.`);
  }
  return [...exports.values()];
}

async function generate() {
  const directory = await mkdtemp(join(tmpdir(), 'data-app-reference-'));
  const config = join(directory, 'tsconfig.json');
  await writeFile(
    config,
    JSON.stringify({
      compilerOptions: {
        target: 'ESNext',
        module: 'Preserve',
        moduleResolution: 'bundler',
        jsx: 'react-jsx',
        strict: true,
        noEmit: true,
        allowImportingTsExtensions: true,
        typeRoots: [join(root, 'node_modules/@types')],
        types: ['bun'],
      },
      files: entryPoints.flatMap(entry => [entry.file, entry.source]),
    })
  );
  const api = new API({ cwd: root });
  try {
    const snapshot = await api.updateSnapshot({ openProjects: [config] });
    const project = snapshot.getProjects()[0];
    if (!project) throw new Error('TypeScript did not load the declarations.');
    const exports = await collect(project);
    const reference = new Reference(
      project,
      new Map(exports.map(({ symbol, name }) => [symbol.id, name]))
    );
    const entries: Entry[] = [];
    // Values first so props types can point at the component that lists them.
    for (const exported of exports)
      if (exported.symbol.flags & (SymbolFlags.Function | SymbolFlags.Variable))
        entries.push(await reference.value(exported));
    for (const exported of exports)
      if (
        exported.symbol.flags &
        (SymbolFlags.Class |
          SymbolFlags.Enum |
          SymbolFlags.Interface |
          SymbolFlags.TypeAlias)
      )
        entries.push(await reference.type(exported));
      else if (
        !(exported.symbol.flags & (SymbolFlags.Function | SymbolFlags.Variable))
      )
        failures.push(
          `${exported.name}: unsupported symbol flags ${exported.symbol.flags}.`
        );
    return entries.sort(
      (left, right) =>
        left.name.toLowerCase().localeCompare(right.name.toLowerCase(), 'en') ||
        left.name.localeCompare(right.name, 'en') ||
        left.kind.localeCompare(right.kind, 'en') ||
        left.specifiers[0]!.localeCompare(right.specifiers[0]!, 'en')
    );
  } finally {
    await api.close();
    await rm(directory, { recursive: true, force: true });
  }
}

function render(entries: Entry[]) {
  const body = entries.flatMap(({ name, kind, specifiers, lines }) => {
    const [first = '', ...rest] = lines;
    const head = `${name} (${kind}, ${specifiers.join(', ')})`;
    return [first ? `${head}: ${first}` : head, ...rest];
  });
  const header = `# Data app API reference

Search an export or method to find its import paths, signature, and props:

\`\`\`sh
rg '(^|\\.)LineChart\\b' REFERENCE.md
rg '(^|\\.)defineView\\b' REFERENCE.md
\`\`\`

Each export and field has its own line. \`?\` marks optional fields;
\`[variant 2 of 3]\` identifies union-specific fields.
\`= props listed as Name.*\` points to a component's prop definitions.
A field typed with an exported name, such as \`AppIconName\`, has its
values on that name's line.
Methods are listed under the function that returns them, such as
\`createDataHooks().defineView().dataset\`.
`;
  return `${header}
\`\`\`text
${body.join('\n')}
\`\`\`
`;
}

/** Declaration bundles may import one type twice (`X, X as X$1`); both mean `X`. */
async function sameNameAliases() {
  const aliases = new Set<string>();
  for await (const path of new Bun.Glob(
    'packages/*/dist/types/**/*.d.ts'
  ).scan())
    for (const [, name, alias] of (await Bun.file(path).text()).matchAll(
      /\b([A-Za-z_][\w]*) as (\1\$\d+)\b/g
    ))
      if (name) aliases.add(alias!);
  return aliases;
}

const aliases = await sameNameAliases();
const reference = render(await generate()).replace(
  /\b([A-Za-z_][\w]*)\$\d+\b/g,
  (alias, name: string) => (aliases.has(alias) ? name : alias)
);
for (const alias of new Set(reference.match(/\b[A-Za-z_$][\w$]*\$\d+\b/g)))
  failures.push(
    `Bundler alias ${alias} has no standalone meaning in the reference.`
  );
if (failures.length)
  throw new Error(
    `REFERENCE.md generation failed:\n${failures.map(failure => `- ${failure}`).join('\n')}`
  );

if (check) {
  // The build rewrites the working copy, so compare with the staged file.
  const staged = Bun.spawnSync(['git', 'show', ':REFERENCE.md'], { cwd: root });
  if (staged.exitCode !== 0 || staged.stdout.toString() !== reference)
    throw new Error(
      'REFERENCE.md is stale. Run `bun run build` and commit REFERENCE.md.'
    );
} else {
  await writeFile(output, reference);
  await writeFile(join(root, 'packages/data-app/REFERENCE.md'), reference);
}
