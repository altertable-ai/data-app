import { addReactTypeImportFix } from './rules.lib.mjs';

const REACT_TYPE_EXPORTS = new Set([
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
]);

function getReactTypeExportName(node) {
  if (node?.type !== 'TSQualifiedName') return null;
  if (node.left.type !== 'Identifier' || node.left.name !== 'React')
    return null;
  if (node.right.type !== 'Identifier') return null;

  const exportName = node.right.name;
  return REACT_TYPE_EXPORTS.has(exportName) ? exportName : null;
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
    schema: [],
    messages: {
      preferNamedImport:
        'Import {{exportName}} from "react" instead of using React.{{exportName}}.',
    },
  },

  create(context) {
    return {
      TSQualifiedName(node) {
        const exportName = getReactTypeExportName(node);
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
