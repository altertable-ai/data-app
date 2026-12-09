const HELPER_FILE_PATH = 'packages/data-app/src/core/uuid.ts';

function getPropertyName(node) {
  if (!node) return null;
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'Literal') return String(node.value);
  return null;
}

function unwrapChainExpression(node) {
  return node?.type === 'ChainExpression' ? node.expression : node;
}

function isGlobalCryptoObject(node) {
  const expression = unwrapChainExpression(node);

  if (!expression) return false;

  if (expression.type === 'Identifier') {
    return expression.name === 'crypto';
  }

  if (expression.type !== 'MemberExpression') {
    return false;
  }

  const object = unwrapChainExpression(expression.object);
  const propertyName = getPropertyName(expression.property);

  return (
    propertyName === 'crypto' &&
    object?.type === 'Identifier' &&
    ['globalThis', 'window', 'self'].includes(object.name)
  );
}

function isCryptoRandomUuidCall(node) {
  const callee = unwrapChainExpression(node.callee);

  if (callee?.type !== 'MemberExpression') {
    return false;
  }

  return (
    getPropertyName(callee.property) === 'randomUUID' &&
    isGlobalCryptoObject(callee.object)
  );
}

function isRandomUuidHelperFile(filename) {
  return filename.replaceAll('\\', '/').endsWith(HELPER_FILE_PATH);
}

export const rule = {
  meta: {
    name: 'data-app/no-crypto-random-uuid',
    type: 'problem',
    docs: {
      description:
        'Disallow direct crypto.randomUUID() calls; use randomUuid() so documents without randomUUID are handled consistently.',
      recommended: false,
      category: 'Best Practices',
    },
    fixable: null,
    schema: [],
    messages: {
      useGenerateRandomUuid:
        'Use randomUuid() from core/uuid.ts (`@altertable/data-app/internal` in other packages) instead of crypto.randomUUID(): opaque documents, such as sandboxed iframes, can lack it.',
    },
  },

  create(context) {
    if (isRandomUuidHelperFile(context.getFilename())) {
      return {};
    }

    return {
      CallExpression(node) {
        if (!isCryptoRandomUuidCall(node)) {
          return;
        }

        context.report({
          node: unwrapChainExpression(node.callee),
          messageId: 'useGenerateRandomUuid',
        });
      },
    };
  },
};
