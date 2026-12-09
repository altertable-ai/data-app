/** Keys whose value sets how scripted or styled scrolling moves. */
const SCROLL_KEYS = new Set(['behavior', 'scrollBehavior']);

function keyName(key) {
  if (key?.type === 'Identifier') return key.name;
  if (key?.type === 'Literal') return String(key.value);
  return null;
}

/** The `'smooth'` literals a value can produce, including either branch of a condition. */
function smoothLiterals(value) {
  if (value?.type === 'Literal') return value.value === 'smooth' ? [value] : [];
  if (value?.type === 'ConditionalExpression')
    return [
      ...smoothLiterals(value.consequent),
      ...smoothLiterals(value.alternate),
    ];
  if (value?.type === 'LogicalExpression')
    return [...smoothLiterals(value.left), ...smoothLiterals(value.right)];
  return [];
}

export const rule = {
  meta: {
    name: 'data-app/no-smooth-scroll',
    type: 'problem',
    docs: {
      description:
        "Disallow `'smooth'` scroll behavior; scrolling must honor prefers-reduced-motion.",
      recommended: false,
      category: 'Accessibility',
    },
    fixable: null,
    schema: [],
    messages: {
      useScrollBehavior:
        "Use `behavior: scrollBehavior()` from ui/motion.ts instead of 'smooth': it jumps when the reader prefers reduced motion (WCAG 2.3.3).",
    },
  },

  create(context) {
    return {
      Property(node) {
        if (!SCROLL_KEYS.has(keyName(node.key))) return;
        for (const literal of smoothLiterals(node.value))
          context.report({ node: literal, messageId: 'useScrollBehavior' });
      },
    };
  },
};
