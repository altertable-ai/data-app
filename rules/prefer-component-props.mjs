import {
  TAGS_BY_ELEMENT_TYPE,
  getAttributeType,
  isElementPropsType,
} from './intrinsic-elements.lib.mjs';
import { addReactTypeImportFix, getReferenceName } from './rules.lib.mjs';

const REF_VARIANTS = new Set([
  'ComponentPropsWithRef',
  'ComponentPropsWithoutRef',
]);

function getTypeArguments(node) {
  return (node.typeArguments ?? node.typeParameters)?.params ?? [];
}

// The tag in `HTMLDivElement` or `ComponentRef<'div'>`, when there is exactly one.
function getTag(typeNode) {
  if (typeNode?.type !== 'TSTypeReference') return null;
  if (typeNode.typeName.type !== 'Identifier') return null;

  const { name } = typeNode.typeName;
  if (name === 'ComponentRef') {
    const [argument] = getTypeArguments(typeNode);
    return argument?.type === 'TSLiteralType' &&
      typeof argument.literal.value === 'string'
      ? argument.literal.value
      : null;
  }

  const tags = TAGS_BY_ELEMENT_TYPE.get(name);
  return tags?.length === 1 ? tags[0] : null;
}

const TYPE_WRAPPERS = new Set([
  'TSIntersectionType',
  'TSTypeParameterInstantiation',
  'TSTypeReference',
]);

function hasRefMember(members) {
  return members.some(
    member =>
      member.type === 'TSPropertySignature' &&
      (member.key.name ?? member.key.value) === 'ref'
  );
}

// ComponentProps includes `ref`, so it conflicts with a `ref` declared next to
// it, like `interface Props extends HTMLAttributes<HTMLDivElement> { ref: … }`.
function declaresOwnRef(node) {
  for (let current = node; current; current = current.parent) {
    if (current.type === 'TSInterfaceHeritage') {
      return hasRefMember(current.parent.body.body);
    }
    if (current !== node && !TYPE_WRAPPERS.has(current.type)) return false;
    if (
      current.type === 'TSIntersectionType' &&
      current.types.some(
        type => type.type === 'TSTypeLiteral' && hasRefMember(type.members)
      )
    ) {
      return true;
    }
  }
  return false;
}

// `isEquivalent` is false when ComponentProps would type more props than the
// original, like `ComponentProps<'input'>` for `HTMLAttributes<HTMLInputElement>`.
function getReplacement(exportName, typeArguments, sourceCode) {
  if (typeArguments.length !== 1) return null;
  const [typeArgument] = typeArguments;

  if (REF_VARIANTS.has(exportName)) {
    return {
      replacement: `ComponentProps<${sourceCode.getText(typeArgument)}>`,
      // ComponentProps includes `ref`, so it only equals the WithRef variant.
      isEquivalent: exportName === 'ComponentPropsWithRef',
      addsRef: exportName === 'ComponentPropsWithoutRef',
    };
  }

  if (!isElementPropsType(exportName)) return null;
  const tag = getTag(typeArgument);
  if (!tag) return null;

  return {
    replacement: `ComponentProps<'${tag}'>`,
    isEquivalent: getAttributeType(tag) === exportName,
  };
}

export const rule = {
  meta: {
    name: 'data-app/prefer-component-props',
    type: 'suggestion',
    docs: {
      description:
        "Type element props with ComponentProps<'tag'> instead of React's attribute types or ref variants (HTMLAttributes<HTMLDivElement> → ComponentProps<'div'>).",
      recommended: false,
      category: 'Best Practices',
    },
    fixable: 'code',
    schema: [],
    messages: {
      preferComponentProps: 'Use {{ replacement }} instead of {{ original }}.',
      preferWiderComponentProps:
        'Use {{ replacement }} instead of {{ original }}, and check the props it adds.',
      preferComponentPropsWithoutRef:
        "Use {{ replacement }} instead of {{ original }}, and omit 'ref' unless the component passes it to the element.",
      preferComponentPropsWithOwnRef:
        'Use {{ replacement }} instead of {{ original }}, and resolve its ref prop with the declared one.',
    },
  },

  create(context) {
    const { sourceCode } = context;
    const reactExportsByLocalName = new Map();
    const reactNamespaces = new Set();

    function getReactExportName(nameNode) {
      const reference = getReferenceName(nameNode);
      if (!reference) return null;
      if (reference.namespace) {
        return reactNamespaces.has(reference.namespace) ? reference.name : null;
      }
      return reactExportsByLocalName.get(reference.name) ?? null;
    }

    function check(node, nameNode) {
      const exportName = getReactExportName(nameNode);
      if (!exportName) return;

      const result = getReplacement(
        exportName,
        getTypeArguments(node),
        sourceCode
      );
      if (!result) return;

      const { replacement, isEquivalent, addsRef } = result;
      const range = [nameNode.range[0], node.range[1]];
      const data = { replacement, original: sourceCode.text.slice(...range) };

      if (declaresOwnRef(node)) {
        context.report({
          node,
          messageId: 'preferComponentPropsWithOwnRef',
          data,
        });
        return;
      }

      if (!isEquivalent) {
        context.report({
          node,
          messageId: addsRef
            ? 'preferComponentPropsWithoutRef'
            : 'preferWiderComponentProps',
          data,
        });
        return;
      }

      context.report({
        node,
        messageId: 'preferComponentProps',
        data,
        fix: fixer => [
          fixer.replaceTextRange(range, replacement),
          ...addReactTypeImportFix(fixer, sourceCode, 'ComponentProps'),
        ],
      });
    }

    return {
      ImportDeclaration(node) {
        if (node.source.value !== 'react') return;

        for (const specifier of node.specifiers) {
          if (specifier.type === 'ImportSpecifier') {
            reactExportsByLocalName.set(
              specifier.local.name,
              specifier.imported.name
            );
          } else {
            reactNamespaces.add(specifier.local.name);
          }
        }
      },
      TSTypeReference(node) {
        check(node, node.typeName);
      },
      TSInterfaceHeritage(node) {
        check(node, node.expression);
      },
    };
  },
};
