import {
  dataAppStyleTokens,
  dataAppStyleClasses,
  dataAppStyleHooks,
} from './style-contract.ts';

/** Static authoring checks; app-owned names are allowed, package implementation names are not. */
export function validateAuthoredStyles(
  source: string,
  kind: 'css' | 'markup'
): string[] {
  const diagnostics = new Set<string>();
  for (const match of source.matchAll(/--atbl-[\w-]+/g)) {
    const name = match[0];
    // A template may select an existing public family, such as chart colors.
    // Its interpolated value is a runtime concern; private or invented families remain invalid.
    const publicFamily =
      kind === 'markup' &&
      name.endsWith('-') &&
      source.slice(match.index + name.length).startsWith('${') &&
      dataAppStyleTokens.some(token => token.startsWith(name));
    if (
      !publicFamily &&
      !(dataAppStyleTokens as readonly string[]).includes(name)
    )
      diagnostics.add(
        `Unsupported token ${name}. Use a public token from docs/styling.md.`
      );
  }
  for (const [name] of source.matchAll(/--at-[\w-]+|data-at-[\w-]+/g))
    diagnostics.add(
      `Unsupported styling namespace ${name}. Use the atbl contract.`
    );

  // CSS selectors and DOM queries may select stable roots, but not private descendants.
  for (const [, name] of source.matchAll(/\.(altertable-[\w-]+)/g)) {
    if (name && !Object.hasOwn(dataAppStyleClasses, name))
      diagnostics.add(
        `Unsupported selector .${name}. Use a component className or documented root.`
      );
  }
  // Check literal classes in plain attributes and common JSX expression forms.
  for (const match of source.matchAll(
    /\bclass(?:Name)?\s*=\s*(?:["']([^"']*)["']|\{([^}]*)\})/g
  )) {
    const [, quoted, expression = ''] = match;
    const values =
      quoted !== undefined
        ? [quoted]
        : Array.from(
            expression.matchAll(/['"`]([^'"`]+)['"`]/g),
            ([, literal]) => literal
          );
    for (const value of values) {
      if (value === undefined) continue;
      for (const name of value
        .split(/\s+/)
        .filter(name => name.startsWith('altertable-'))) {
        const hook = Object.hasOwn(dataAppStyleClasses, name)
          ? dataAppStyleClasses[name as keyof typeof dataAppStyleClasses]
          : undefined;
        if (!hook || hook.kind !== 'utility')
          diagnostics.add(
            `Do not copy ${name} onto markup. Render its package component and use className for app-owned styling.`
          );
      }
    }
  }
  for (const [attribute] of source.matchAll(/data-atbl-[\w-]+/g)) {
    if (!Object.hasOwn(dataAppStyleHooks, attribute))
      diagnostics.add(
        `Unsupported attribute ${attribute}. Use a component or a documented native control hook.`
      );
  }
  for (const [attribute, values] of Object.entries(dataAppStyleHooks)) {
    const pattern = new RegExp(
      `${attribute}["']?\\s*(?:=|:)\\s*(?:\\{\\s*)?["']([^"']+)["']`,
      'g'
    );
    for (const [, value] of source.matchAll(pattern)) {
      if (value !== undefined && !(values as readonly string[]).includes(value))
        diagnostics.add(
          `Unsupported ${attribute} value ${value}. Expected ${values.join(', ')}.`
        );
    }
  }
  // A parent can size the iframe to its content, so viewport heights feed back into it.
  const viewportHeights =
    kind === 'css'
      ? /(?:^|[;{])\s*(?:min-)?(?:height|block-size)\s*:[^;{}]*\d[dsl]?vh\b/im
      : /\b(?:min)?(?:height|Height|blockSize|BlockSize)\s*:\s*['"`][^'"`]*\d[dsl]?vh\b/;
  if (viewportHeights.test(source))
    diagnostics.add(
      'Size page content without viewport-height units such as vh and dvh; a content-sized frame grows with them.'
    );
  const literalColors =
    kind === 'css'
      ? /(?:^|[;{])\s*(?:color|background(?:-color)?|border(?:-[\w-]+)?|fill|stroke|box-shadow)\s*:[^;{}]*(?:#[\da-f]{3,8}\b|(?:rgb|hsl|oklch)\()/gim
      : /\b(?:color|backgroundColor|borderColor|fill|stroke|boxShadow)\s*:\s*['"](?:#[\da-f]{3,8}\b|(?:rgb|hsl|oklch)\()/gi;
  if (literalColors.test(source))
    diagnostics.add(
      'Use appearance configuration or semantic tokens instead of repeated literal UI colors.'
    );
  return [...diagnostics];
}
