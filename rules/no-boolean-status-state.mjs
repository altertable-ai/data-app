const STATUS_FLAG_PATTERN =
  /^(is|has)(Loading|Pending|Submitting|Saving|Fetching|Running|Error|Errored|Failed|Success|Succeeded|Done|Complete|Completed|Idle)$/;

function isUseStateCall(node) {
  const callee = node?.callee;
  return (
    node?.type === 'CallExpression' &&
    ((callee.type === 'Identifier' && callee.name === 'useState') ||
      (callee.type === 'MemberExpression' &&
        callee.property.type === 'Identifier' &&
        callee.property.name === 'useState'))
  );
}

function getStateName(declarator) {
  if (declarator.id.type !== 'ArrayPattern') return null;
  const [state] = declarator.id.elements;
  return state?.type === 'Identifier' ? state.name : null;
}

export const rule = {
  meta: {
    name: 'data-app/no-boolean-status-state',
    type: 'suggestion',
    docs: {
      description:
        'Disallow tracking one process with several boolean status states; model it as one discriminated union.',
      recommended: false,
      category: 'Best Practices',
    },
    fixable: null,
    schema: [],
    messages: {
      useStatusUnion:
        '{{ names }} track one process with parallel booleans, which allows impossible combinations. Use one state with a discriminated union such as { status: "idle" } | { status: "running" } | { status: "failed"; error }.',
    },
  },

  create(context) {
    const scopes = [];

    function enter() {
      scopes.push([]);
    }

    function exit() {
      const flags = scopes.pop();
      if (!flags || flags.length < 2) return;

      context.report({
        node: flags[1].node,
        messageId: 'useStatusUnion',
        data: { names: flags.map(flag => flag.name).join(', ') },
      });
    }

    return {
      FunctionDeclaration: enter,
      'FunctionDeclaration:exit': exit,
      ArrowFunctionExpression: enter,
      'ArrowFunctionExpression:exit': exit,
      FunctionExpression: enter,
      'FunctionExpression:exit': exit,
      VariableDeclarator(node) {
        if (!isUseStateCall(node.init)) return;

        const name = getStateName(node);
        if (name && STATUS_FLAG_PATTERN.test(name)) {
          scopes.at(-1)?.push({ name, node });
        }
      },
    };
  },
};
