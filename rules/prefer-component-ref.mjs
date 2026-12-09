import {
  TAGS_BY_ELEMENT_TYPE,
  isElementPropsType,
} from './intrinsic-elements.lib.mjs';
import { addReactTypeImportFix, getReferenceName } from './rules.lib.mjs';

// prefer-component-props rewrites `HTMLAttributes<HTMLDivElement>` as a whole,
// so fixing the element type too would overlap with its fix.
function isElementPropsTypeArgument(node) {
  const typeArguments = node.parent;
  if (typeArguments?.type !== 'TSTypeParameterInstantiation') return false;
  if (typeArguments.params.length !== 1) return false;

  const { parent } = typeArguments;
  const nameNode = parent?.typeName ?? parent?.expression;
  const reference = nameNode && getReferenceName(nameNode);
  return Boolean(reference && isElementPropsType(reference.name));
}

function formatComponentRef(tag) {
  return `ComponentRef<'${tag}'>`;
}

export const rule = {
  meta: {
    name: 'data-app/prefer-component-ref',
    type: 'suggestion',
    docs: {
      description:
        "Type native elements with ComponentRef<'tag'> instead of their DOM interface (HTMLSpanElement → ComponentRef<'span'>).",
      recommended: false,
      category: 'Best Practices',
    },
    fixable: 'code',
    schema: [],
    messages: {
      preferComponentRef: 'Use {{ replacement }} instead of {{ elementType }}.',
      preferComponentRefForTag:
        'Use ComponentRef with the rendered tag ({{ replacements }}) instead of {{ elementType }}.',
    },
  },

  create(context) {
    return {
      TSTypeReference(node) {
        if (node.typeName.type !== 'Identifier') return;

        const elementType = node.typeName.name;
        const tags = TAGS_BY_ELEMENT_TYPE.get(elementType);
        if (!tags) return;

        if (tags.length > 1) {
          context.report({
            node,
            messageId: 'preferComponentRefForTag',
            data: {
              elementType,
              replacements: tags.map(formatComponentRef).join(', '),
            },
          });
          return;
        }

        if (isElementPropsTypeArgument(node)) return;

        const replacement = formatComponentRef(tags[0]);
        context.report({
          node,
          messageId: 'preferComponentRef',
          data: { elementType, replacement },
          fix: fixer => [
            fixer.replaceText(node.typeName, replacement),
            ...addReactTypeImportFix(fixer, context.sourceCode, 'ComponentRef'),
          ],
        });
      },
    };
  },
};
