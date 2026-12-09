const SEED_PROP_PATTERN = /^(initial|default)[A-Z]/;
const COMPARISON_OPERATORS = new Set(['===', '!==', '==', '!=']);

function isComponentName(name) {
  return typeof name === 'string' && /^[A-Z]/.test(name);
}

function getFunctionName(node) {
  if (node.id?.name) return node.id.name;
  if (node.parent?.type === 'VariableDeclarator') return node.parent.id.name;
  return null;
}

function collectPropNames(param) {
  if (param?.type === 'ObjectPattern') {
    return new Map(
      param.properties
        .filter(property => property.type === 'Property')
        .map(property => [
          property.value.type === 'AssignmentPattern'
            ? property.value.left.name
            : property.value.name,
          property.key.name,
        ])
        .filter(([localName]) => localName)
    );
  }
  return new Map();
}

function isUseStateCall(node) {
  const callee = node.callee;
  return (
    (callee.type === 'Identifier' && callee.name === 'useState') ||
    (callee.type === 'MemberExpression' &&
      callee.property.type === 'Identifier' &&
      callee.property.name === 'useState')
  );
}

function getStateBinding(useStateCall) {
  const declarator = useStateCall.parent;
  if (
    declarator?.type !== 'VariableDeclarator' ||
    declarator.id.type !== 'ArrayPattern'
  ) {
    return { value: null, setter: null };
  }
  const [value, setter] = declarator.id.elements;
  return {
    value: value?.type === 'Identifier' ? value.name : null,
    setter: setter?.type === 'Identifier' ? setter.name : null,
  };
}

function getRootName(node) {
  let current = node;
  while (current?.type === 'MemberExpression') current = current.object;
  return current?.type === 'Identifier' ? current.name : null;
}

function* walk(node) {
  if (!node || typeof node.type !== 'string') return;
  yield node;
  for (const [key, value] of Object.entries(node)) {
    if (key === 'parent') continue;
    for (const child of Array.isArray(value) ? value : [value]) {
      if (child && typeof child === 'object') yield* walk(child);
    }
  }
}

// Comparisons between a state value (or a field of it) and a prop, such as
// `previousValue !== value`, `previousInputs.value !== value`, or
// `previous.min !== value.min`.
function* stateToPropComparisons(node, component) {
  for (const child of walk(node)) {
    if (
      child.type !== 'BinaryExpression' ||
      !COMPARISON_OPERATORS.has(child.operator)
    ) {
      continue;
    }
    for (const [propSide, stateSide] of [
      [child.left, child.right],
      [child.right, child.left],
    ]) {
      const stateName = getRootName(stateSide);
      const propLocalName = getRootName(propSide);
      if (
        propLocalName &&
        component.props.has(propLocalName) &&
        stateName &&
        component.stateValues.has(stateName)
      ) {
        yield { stateName, propLocalName };
      }
    }
  }
}

function getEnclosingGuardTests(node, functionNode) {
  const tests = [];
  for (let child = node; child.parent && child !== functionNode;) {
    const parent = child.parent;
    if (parent.type === 'IfStatement' && parent.consequent === child) {
      tests.push(parent.test);
    }
    child = parent;
  }
  return tests;
}

export const rule = {
  meta: {
    name: 'data-app/no-state-from-props',
    type: 'suggestion',
    docs: {
      description:
        'Disallow copying a prop into state. Derive from the prop, key the component, adjust the state when the prop changes, or name the prop initialX/defaultX when it only seeds state.',
      recommended: false,
      category: 'Best Practices',
    },
    fixable: null,
    schema: [],
    messages: {
      deriveFromProp:
        'useState({{ name }}) copies a prop into state, which goes stale when the prop changes. Derive from the prop, key the component by it, adjust the state when the prop changes, or rename the prop initial{{ suffix }} if it only seeds state.',
    },
  },

  create(context) {
    if (
      /\.(test|stories)\.|\/testing\//.test(
        context.getFilename().replaceAll('\\', '/')
      )
    ) {
      return {};
    }

    const components = [];

    function enter(node) {
      components.push(
        isComponentName(getFunctionName(node))
          ? {
              node,
              props: collectPropNames(node.params[0]),
              stateValues: new Set(),
              seededStates: [],
              setterCalls: [],
            }
          : null
      );
    }

    // React's adjust-state-when-a-prop-changes pattern: the state's own setter
    // runs during render inside an `if` that compares its seed prop with state.
    function isAdjustedWhenPropChanges(component, seededState) {
      const { setterName, propLocalName } = seededState;
      return component.setterCalls.some(
        call =>
          call.setterName === setterName &&
          call.guardTests.some(test =>
            [...stateToPropComparisons(test, component)].some(
              comparison => comparison.propLocalName === propLocalName
            )
          )
      );
    }

    function exit() {
      const component = components.pop();
      if (!component) return;

      for (const seededState of component.seededStates) {
        if (isAdjustedWhenPropChanges(component, seededState)) continue;
        const propName = component.props.get(seededState.propLocalName);
        context.report({
          node: seededState.argument,
          messageId: 'deriveFromProp',
          data: {
            name: seededState.propLocalName,
            suffix: propName.charAt(0).toUpperCase() + propName.slice(1),
          },
        });
      }
    }

    return {
      FunctionDeclaration: enter,
      'FunctionDeclaration:exit': exit,
      ArrowFunctionExpression: enter,
      'ArrowFunctionExpression:exit': exit,
      FunctionExpression: enter,
      'FunctionExpression:exit': exit,
      CallExpression(node) {
        const component = components.at(-1);
        if (!component) return;

        if (node.callee.type === 'Identifier') {
          component.setterCalls.push({
            setterName: node.callee.name,
            guardTests: getEnclosingGuardTests(node, component.node),
          });
        }

        if (!isUseStateCall(node)) return;
        const { value, setter } = getStateBinding(node);
        if (value) component.stateValues.add(value);

        const [argument] = node.arguments;
        if (argument?.type !== 'Identifier') return;
        const propName = component.props.get(argument.name);
        if (!propName || SEED_PROP_PATTERN.test(propName)) return;

        component.seededStates.push({
          argument,
          propLocalName: argument.name,
          setterName: setter,
        });
      },
    };
  },
};
