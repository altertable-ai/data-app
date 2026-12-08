const COMPONENT_NAME_PATTERN = /^[A-Z][A-Za-z0-9]*$/;
const COMPONENT_WRAPPERS = new Set(['memo', 'forwardRef']);
const STATEMENT_LISTS = new Set([
  'Program',
  'BlockStatement',
  'StaticBlock',
  'SwitchCase',
  'TSModuleBlock',
]);

function isFunctionNode(node) {
  return (
    node?.type === 'ArrowFunctionExpression' ||
    node?.type === 'FunctionExpression'
  );
}

function getCalleeName(callee) {
  if (callee.type === 'Identifier') return callee.name;
  if (
    callee.type === 'MemberExpression' &&
    callee.property.type === 'Identifier'
  ) {
    return callee.property.name;
  }
  return null;
}

function unwrapComponentFunction(node) {
  if (isFunctionNode(node)) return node;
  if (
    node?.type === 'CallExpression' &&
    COMPONENT_WRAPPERS.has(getCalleeName(node.callee))
  ) {
    return unwrapComponentFunction(node.arguments[0]);
  }
  return null;
}

function getInlinePropsType(fn) {
  if (fn.typeParameters) return null;

  const [param] = fn.params;
  const annotatedParam =
    param?.type === 'AssignmentPattern' ? param.left : param;
  const type = annotatedParam?.typeAnnotation?.typeAnnotation;

  return type?.type === 'TSTypeLiteral' ? type : null;
}

function getEnclosingStatement(node) {
  let current = node;
  while (current.parent && !STATEMENT_LISTS.has(current.parent.type)) {
    current = current.parent;
  }
  return current;
}

function getLeadingComments(sourceCode, statement) {
  const previousToken = sourceCode.getTokenBefore(statement);
  const previousLine = previousToken?.loc.end.line ?? 0;

  return sourceCode
    .getCommentsBefore(statement)
    .filter(comment => comment.loc.start.line > previousLine);
}

function isNameDeclared(sourceCode, name) {
  return new RegExp(`\\b${name}\\b`).test(sourceCode.text);
}

export const rule = {
  meta: {
    name: 'data-app/no-inline-component-props',
    type: 'suggestion',
    docs: {
      description:
        'Require component props to use a named type so wrappers can reuse, extend, or Omit it.',
      recommended: false,
      category: 'Style',
    },
    fixable: 'code',
    schema: [],
    messages: {
      noInlineComponentProps:
        'Declare `type {{typeName}} = { … }` next to {{componentName}} instead of an inline props type.',
    },
  },

  create(context) {
    const { sourceCode } = context;

    function check(componentName, fn) {
      if (!fn || !COMPONENT_NAME_PATTERN.test(componentName)) return;

      const propsType = getInlinePropsType(fn);
      if (!propsType) return;

      const typeName = `${componentName}Props`;

      context.report({
        node: propsType,
        messageId: 'noInlineComponentProps',
        data: { typeName, componentName },
        fix: isNameDeclared(sourceCode, typeName)
          ? null
          : fixer => {
              const statement = getEnclosingStatement(fn);
              const insertionStart =
                getLeadingComments(sourceCode, statement)[0]?.range[0] ??
                statement.range[0];

              return [
                fixer.insertTextBeforeRange(
                  [insertionStart, insertionStart],
                  `type ${typeName} = ${sourceCode.getText(propsType)};\n\n`
                ),
                fixer.replaceText(propsType, typeName),
              ];
            },
      });
    }

    return {
      FunctionDeclaration(node) {
        if (node.id) check(node.id.name, node);
      },
      VariableDeclarator(node) {
        if (node.id.type !== 'Identifier') return;
        check(node.id.name, unwrapComponentFunction(node.init));
      },
    };
  },
};
