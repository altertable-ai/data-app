import { addReactTypeImportFix } from './rules.lib.mjs';

const DEFAULT_REACT_TYPE_EXPORTS = [
  'ReactNode',
  'ReactElement',
  'FC',
  'PropsWithChildren',
  'CSSProperties',
  'ComponentProps',
  'Ref',
  'RefObject',
  'RefCallback',
  'Key',
];

function getReactTypeExportName(node, allowedExports) {
  if (node?.type !== 'TSQualifiedName') return null;
  if (node.left.type !== 'Identifier' || node.left.name !== 'React')
    return null;
  if (node.right.type !== 'Identifier') return null;

  const exportName = node.right.name;
  return allowedExports.has(exportName) ? exportName : null;
}

export const rule = {
  meta: {
    name: 'data-app/prefer-react-named-imports',
    type: 'suggestion',
    docs: {
      description:
        'Prefer importing React types from "react" instead of using the React namespace (React.ReactNode → ReactNode)',
      recommended: false,
      category: 'Best Practices',
    },
    fixable: 'code',
    schema: [
      {
        type: 'object',
        properties: {
          types: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      preferNamedImport:
        'Import {{exportName}} from "react" instead of using React.{{exportName}}.',
    },
  },

  create(context) {
    const allowedExports = new Set(
      context.options[0]?.types ?? DEFAULT_REACT_TYPE_EXPORTS
    );
    return {
      TSQualifiedName(node) {
        const exportName = getReactTypeExportName(node, allowedExports);
        if (!exportName) return;

        context.report({
          node,
          messageId: 'preferNamedImport',
          data: { exportName },
          fix: fixer => [
            fixer.replaceText(node, exportName),
            ...addReactTypeImportFix(fixer, context.sourceCode, exportName),
          ],
        });
      },
    };
  },
};
