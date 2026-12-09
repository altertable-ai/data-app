const FUNCTION_TYPES = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
]);

function functionName(node) {
  if (node.id?.type === 'Identifier') return node.id.name;
  const parent = node.parent;
  if (parent?.type === 'VariableDeclarator' && parent.id.type === 'Identifier')
    return parent.id.name;
  if (parent?.type === 'MethodDefinition' && parent.key.type === 'Identifier')
    return parent.key.name;
  return null;
}

/** The nearest named function decides the phase; anonymous callbacks run inside it. */
function renderPhase(node) {
  for (let current = node.parent; current; current = current.parent) {
    if (!FUNCTION_TYPES.has(current.type)) continue;
    const name = functionName(current);
    if (name === null) continue;
    if (current.parent?.type === 'MethodDefinition') return name === 'render';
    return /^[A-Z]/.test(name) || /^use[A-Z]/.test(name);
  }
  return false;
}

export const rule = {
  meta: {
    name: 'data-app/no-invariant-in-components',
    type: 'problem',
    docs: {
      description:
        'Disallow invariant() in components and hooks; render checks props, which are app contracts.',
      recommended: false,
      category: 'Correctness',
    },
    fixable: null,
    schema: [],
    messages: {
      noInvariantInComponents:
        'invariant() marks an SDK bug and fails the whole app. In a component or hook, fall back with a warning, or use assertAuthoring() so the widget shows its error.',
    },
  },

  create(context) {
    return {
      CallExpression(node) {
        if (
          node.callee.type !== 'Identifier' ||
          node.callee.name !== 'invariant'
        )
          return;
        if (renderPhase(node))
          context.report({
            node: node.callee,
            messageId: 'noInvariantInComponents',
          });
      },
    };
  },
};
