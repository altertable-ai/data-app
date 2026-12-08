const CACHE_FILE_PATH = 'packages/data-app/src/core/intl-cache.ts';

// Each formatter the cache shares, and the helper that returns it.
const CACHED_FORMATTERS = new Map([
  ['DateTimeFormat', 'dateTimeFormat'],
  ['NumberFormat', 'numberFormat'],
  ['RelativeTimeFormat', 'relativeTimeFormat'],
]);

const FUNCTION_TYPES = new Set([
  'ArrowFunctionExpression',
  'FunctionDeclaration',
  'FunctionExpression',
]);

function getFormatterName(callee) {
  if (
    callee?.type !== 'MemberExpression' ||
    callee.computed ||
    callee.object.type !== 'Identifier' ||
    callee.object.name !== 'Intl' ||
    callee.property.type !== 'Identifier'
  )
    return null;
  return CACHED_FORMATTERS.has(callee.property.name)
    ? callee.property.name
    : null;
}

function isInsideFunction(node) {
  for (let current = node.parent; current; current = current.parent) {
    if (FUNCTION_TYPES.has(current.type)) return true;
  }
  return false;
}

export const rule = {
  meta: {
    name: 'data-app/no-uncached-intl-formatter',
    type: 'suggestion',
    docs: {
      description:
        'Disallow constructing Intl formatters inside functions; share them through the Intl cache, because creating one costs far more than formatting with it.',
      recommended: false,
      category: 'Performance',
    },
    fixable: null,
    schema: [],
    messages: {
      useCachedFormatter:
        'Use {{ helper }}() from core/intl-cache.ts (`@altertable/data-app/internal` in other packages) instead of new Intl.{{ formatter }}(): creating a formatter per call costs far more than formatting with it.',
    },
  },

  create(context) {
    const filename = context.getFilename().replaceAll('\\', '/');
    if (filename.endsWith(CACHE_FILE_PATH)) return {};

    return {
      NewExpression(node) {
        const formatter = getFormatterName(node.callee);
        // A module-level formatter is built once, which is what the cache is for.
        if (!formatter || !isInsideFunction(node)) return;

        context.report({
          node,
          messageId: 'useCachedFormatter',
          data: { formatter, helper: CACHED_FORMATTERS.get(formatter) },
        });
      },
    };
  },
};
