const LEGACY_HOOKS = new Map([
  [
    'forwardRef',
    'React 19 passes ref as a prop. Declare ref in the component props instead of using forwardRef.',
  ],
  [
    'useContext',
    'Read context with use() from react, paired with invariant() when the value can be missing.',
  ],
]);

function getProviderObjectName(node) {
  return node?.type === 'JSXMemberExpression' &&
    node.property.name === 'Provider' &&
    node.object.type === 'JSXIdentifier'
    ? node.object.name
    : null;
}

function isCreateContextCall(node) {
  if (node?.type !== 'CallExpression') return false;
  const { callee } = node;
  if (callee.type === 'Identifier') return callee.name === 'createContext';
  return (
    callee.type === 'MemberExpression' &&
    callee.property.type === 'Identifier' &&
    callee.property.name === 'createContext'
  );
}

export const rule = {
  meta: {
    name: 'data-app/no-legacy-react-apis',
    type: 'suggestion',
    docs: {
      description:
        'Disallow React APIs that React 19 replaced: forwardRef, useContext, and Context.Provider.',
      recommended: false,
      category: 'Best Practices',
    },
    fixable: 'code',
    schema: [],
    messages: {
      legacyHook: '{{ message }}',
      renderContext:
        'Render <{{ name }}> directly; in React 19 the context is the provider.',
    },
  },

  create(context) {
    const reactNamespaces = new Set();
    // Contexts created in this file, whatever their names.
    const localContexts = new Set();
    const providerNames = [];

    function reportHook(node, name) {
      context.report({
        node,
        messageId: 'legacyHook',
        data: { message: LEGACY_HOOKS.get(name) },
      });
    }

    function collectProvider(node) {
      if (getProviderObjectName(node.name)) providerNames.push(node.name);
    }

    function reportProvider(nameNode) {
      const name = nameNode.object.name;
      if (!name.endsWith('Context') && !localContexts.has(name)) return;
      context.report({
        node: nameNode,
        messageId: 'renderContext',
        data: { name },
        fix: fixer => fixer.replaceText(nameNode, name),
      });
    }

    return {
      ImportDeclaration(node) {
        if (node.source.value !== 'react') return;

        for (const specifier of node.specifiers) {
          if (specifier.type !== 'ImportSpecifier') {
            reactNamespaces.add(specifier.local.name);
            continue;
          }

          const importedName = specifier.imported.name;
          if (LEGACY_HOOKS.has(importedName)) {
            reportHook(specifier, importedName);
          }
        }
      },
      MemberExpression(node) {
        if (
          node.object.type === 'Identifier' &&
          reactNamespaces.has(node.object.name) &&
          node.property.type === 'Identifier' &&
          LEGACY_HOOKS.has(node.property.name)
        ) {
          reportHook(node, node.property.name);
        }
      },
      VariableDeclarator(node) {
        if (node.id.type === 'Identifier' && isCreateContextCall(node.init))
          localContexts.add(node.id.name);
      },
      JSXOpeningElement: collectProvider,
      JSXClosingElement: collectProvider,
      'Program:exit'() {
        providerNames.forEach(reportProvider);
      },
    };
  },
};
