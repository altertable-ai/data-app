/**
 * WCAG 2.5.3 (Label in Name): a control's accessible name must contain its
 * visible text, so speech users can say what they see and screen reader users
 * hear it. `aria-label` replaces the name computed from content, and hiding the
 * visible text with `aria-hidden` does not change what sighted users read.
 *
 * Applies only to roles named from their content: landmarks, groups, and lists
 * take their name from `aria-label` and never from their text. Popovers render
 * their `trigger` prop in a button named by `triggerLabel`, so the same applies.
 * `DateTimeTooltip` renders its children as the trigger, which they must name.
 */

const NAMED_FROM_CONTENT_TAGS = new Set(['a', 'button', 'summary']);
const NAMED_FROM_CONTENT_ROLES = new Set([
  'button',
  'checkbox',
  'link',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'option',
  'radio',
  'switch',
  'tab',
  'treeitem',
]);
const NAMED_FROM_CONTENT_COMPONENT =
  /(Button|Link|Tab|MenuItem|ListBoxItem|GridListItem|TreeItem|Option|Trigger|Checkbox|Radio|Switch|Tag)$/;

function attributeName(attribute) {
  return attribute.type === 'JSXAttribute' &&
    attribute.name.type === 'JSXIdentifier'
    ? attribute.name.name
    : null;
}

function findAttribute(openingElement, name) {
  return openingElement.attributes.find(
    attribute => attributeName(attribute) === name
  );
}

function isNamedFromContent(openingElement) {
  const role = openingElement.attributes.find(
    attribute => attributeName(attribute) === 'role'
  );
  if (role?.value?.type === 'Literal')
    return NAMED_FROM_CONTENT_ROLES.has(role.value.value);
  if (openingElement.name.type !== 'JSXIdentifier') return false;
  const { name } = openingElement.name;
  return /^[a-z]/.test(name)
    ? NAMED_FROM_CONTENT_TAGS.has(name)
    : NAMED_FROM_CONTENT_COMPONENT.test(name);
}

/** Expressions that render text rather than elements, icons, or nothing. */
function rendersText(expression) {
  switch (expression.type) {
    case 'Literal':
      return typeof expression.value === 'string' && hasWords(expression.value);
    case 'TemplateLiteral':
    case 'CallExpression':
      return true;
    case 'ChainExpression':
      return rendersText(expression.expression);
    case 'MemberExpression':
      return !expression.computed && rendersText(expression.property);
    case 'Identifier':
      // Values named for icons render images, not text.
      return (
        expression.name !== 'undefined' && !/icon|glyph/i.test(expression.name)
      );
    case 'ConditionalExpression':
      return (
        rendersText(expression.consequent) || rendersText(expression.alternate)
      );
    case 'LogicalExpression':
      return rendersText(expression.right);
    case 'JSXFragment':
      return expression.children.some(childRendersText);
    case 'JSXElement':
      return (
        !isScreenReaderOnly(expression) &&
        expression.children.some(childRendersText)
      );
    default:
      return false;
  }
}

function childRendersText(child) {
  if (child.type === 'JSXText') return hasWords(child.value);
  if (child.type === 'JSXExpressionContainer')
    return (
      child.expression.type !== 'JSXEmptyExpression' &&
      rendersText(child.expression)
    );
  return rendersText(child);
}

/** Symbols such as `›` or `·` are not text that people read or speak. */
function hasWords(text) {
  return /[\p{L}\p{N}]/u.test(text);
}

function isScreenReaderOnly(element) {
  return element.openingElement.attributes.some(
    attribute =>
      attributeName(attribute) === 'className' &&
      attribute.value?.type === 'Literal' &&
      attribute.value.value.split(/\s+/).includes('altertable-sr-only')
  );
}

/** One placeholder word per distinct expression, so labels and content compare by source. */
function placeholder(expression, sourceCode, words) {
  const source = sourceCode.getText(expression);
  if (!words.has(source)) words.set(source, `expr${words.size}x`);
  return ` ${words.get(source)} `;
}

/** Visible text in order, with placeholders for expressions. */
function collectText(children, sourceCode, words, parts = []) {
  for (const child of children) {
    if (child.type === 'JSXText') {
      if (hasWords(child.value)) parts.push(child.value);
    } else if (child.type === 'JSXExpressionContainer') {
      const { expression } = child;
      if (expression.type === 'Literal' && rendersText(expression))
        parts.push(expression.value);
      else if (
        expression.type !== 'JSXEmptyExpression' &&
        rendersText(expression)
      )
        parts.push(placeholder(expression, sourceCode, words));
    } else if (child.type === 'JSXFragment') {
      collectText(child.children, sourceCode, words, parts);
    } else if (child.type === 'JSXElement' && !isScreenReaderOnly(child)) {
      collectText(child.children, sourceCode, words, parts);
    }
  }
  return parts;
}

/** The label with placeholders for expressions, or null when it is not static. */
function labelText(value, sourceCode, words) {
  if (value?.type === 'Literal') return String(value.value);
  const expression =
    value?.type === 'JSXExpressionContainer' ? value.expression : null;
  if (expression?.type === 'Literal') return String(expression.value);
  if (
    expression?.type === 'Identifier' ||
    expression?.type === 'MemberExpression'
  )
    return placeholder(expression, sourceCode, words);
  if (expression?.type !== 'TemplateLiteral') return null;
  return expression.quasis
    .map((quasi, index) => {
      const next = expression.expressions[index];
      return (
        quasi.value.cooked + (next ? placeholder(next, sourceCode, words) : '')
      );
    })
    .join('');
}

function normalize(text) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export const rule = {
  meta: {
    name: 'data-app/visible-text-in-name',
    type: 'problem',
    docs: {
      description:
        'Disallow aria-label on elements that render visible text, which the label would replace (WCAG 2.5.3).',
      recommended: false,
      category: 'Accessibility',
    },
    fixable: null,
    schema: [],
    messages: {
      nameReplacesText:
        '`aria-label` replaces the visible text in the accessible name (WCAG 2.5.3). Remove it and let the content name the element. Put context that only assistive technology needs in `altertable-sr-only` text inside the element.',
      triggerLabelReplacesText:
        "`triggerLabel` replaces the trigger's visible text in its accessible name (WCAG 2.5.3). Remove it and let the text name the trigger.",
      unnamedTrigger:
        'A trigger without visible text needs a name. Add `triggerLabel`.',
      unnamedChildrenTrigger:
        "The children are this trigger's name, so they need visible text. Render the date or a label, not only an icon.",
    },
  },

  create(context) {
    const sourceCode = context.sourceCode ?? context.getSourceCode();
    function checkPopoverTrigger(openingElement) {
      if (
        openingElement.name.type !== 'JSXIdentifier' ||
        !openingElement.name.name.endsWith('Popover')
      )
        return;
      const trigger = findAttribute(openingElement, 'trigger')?.value;
      const expression =
        trigger?.type === 'JSXExpressionContainer'
          ? trigger.expression
          : trigger;
      if (!expression) return;
      const isJsx =
        expression.type === 'JSXElement' || expression.type === 'JSXFragment';
      const hasText = isJsx
        ? collectText([expression], sourceCode, new Map()).length > 0
        : rendersText(expression);
      const triggerLabel = findAttribute(openingElement, 'triggerLabel');
      if (hasText && triggerLabel)
        context.report({
          node: triggerLabel,
          messageId: 'triggerLabelReplacesText',
        });
      // A trigger that is only an element, such as an icon, has nothing to read.
      else if (
        isJsx &&
        !hasText &&
        !triggerLabel &&
        !findAttribute(openingElement, 'triggerProps')
      )
        context.report({ node: openingElement, messageId: 'unnamedTrigger' });
    }
    return {
      JSXOpeningElement: checkPopoverTrigger,
      JSXElement(node) {
        const { name } = node.openingElement;
        if (
          name.type === 'JSXIdentifier' &&
          name.name === 'DateTimeTooltip' &&
          node.children.some(child => child.type !== 'JSXText') &&
          collectText(node.children, sourceCode, new Map()).length === 0
        )
          context.report({
            node: node.openingElement,
            messageId: 'unnamedChildrenTrigger',
          });
        const attribute = node.openingElement.attributes.find(
          attribute => attributeName(attribute) === 'aria-label'
        );
        if (!attribute || !isNamedFromContent(node.openingElement)) return;
        const words = new Map();
        const visible = collectText(node.children, sourceCode, words);
        if (visible.length === 0) return;
        const label = labelText(attribute.value, sourceCode, words);
        // Compare whole words, so a label such as "Padding" does not contain "Add".
        if (
          label !== null &&
          ` ${normalize(label)} `.includes(` ${normalize(visible.join(' '))} `)
        )
          return;
        context.report({
          node: attribute,
          messageId: 'nameReplacesText',
        });
      },
    };
  },
};
