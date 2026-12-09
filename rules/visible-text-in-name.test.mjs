import { RuleTester } from './rule-tester.mjs';
import { rule } from './visible-text-in-name.mjs';

const ruleTester = new RuleTester();

ruleTester.run('visible-text-in-name', rule, {
  valid: [
    // Content names the control.
    { code: `const a = <button>Clear filters</button>;` },
    // Hidden context extends the visible text instead of replacing it.
    {
      code: `const a = <Button>Clear<span className="altertable-sr-only"> filters</span></Button>;`,
    },
    // The label contains the visible text.
    {
      code: `const a = <button aria-label="Clear all filters">Clear</button>;`,
    },
    {
      code: `const a = <Button aria-label={\`\${label}, filtered\`}>{label}</Button>;`,
    },
    // Icons and symbols are not text people read or speak.
    {
      code: `const a = <Button size="icon" aria-label="Refresh"><AppIcon name="refresh" /></Button>;`,
    },
    { code: `const a = <Button aria-label="Expand step 2">›</Button>;` },
    // Punctuation and separate elements do not change the words people say.
    {
      code: `const a = <button aria-label="Amount: at least 10"><span>Amount</span> <strong>At least 10</strong></button>;`,
    },
    // Icons are images, and a label that is the content's own value matches it.
    {
      code: `const a = <Button size="icon" aria-label="Close">{icon}</Button>;`,
    },
    { code: `const a = <Button aria-label="Close">{props.icon}</Button>;` },
    { code: `const a = <Button aria-label={label}>{label}</Button>;` },
    // A popover trigger is named by its text, or by triggerLabel when it has none.
    {
      code: `const a = <HelpPopover label="Details" trigger={<>Details</>}>x</HelpPopover>;`,
    },
    {
      code: `const a = <HelpPopover label="Help" triggerLabel="Help" trigger={<AppIcon name="help" />}>x</HelpPopover>;`,
    },
    {
      code: `const a = <DateTimeTooltip date={date}><time>{formatDateTime(date)}</time></DateTimeTooltip>;`,
    },
    // Landmarks and groups are named by aria-label, not by their content.
    { code: `const a = <nav aria-label="Pages">Home</nav>;` },
    { code: `const a = <div role="group" aria-label="Step 2">Signup</div>;` },
  ],
  invalid: [
    {
      code: `const a = <DateTimeTooltip date={date}><AppIcon name="clock" /></DateTimeTooltip>;`,
      errors: [{ messageId: 'unnamedChildrenTrigger' }],
    },
    {
      code: `const a = <HelpPopover label="Details" triggerLabel="More" trigger={<span>Details</span>}>x</HelpPopover>;`,
      errors: [{ messageId: 'triggerLabelReplacesText' }],
    },
    {
      code: `const a = <HelpPopover label="Help" trigger={<AppIcon name="help" />}>x</HelpPopover>;`,
      errors: [{ messageId: 'unnamedTrigger' }],
    },
    {
      code: `const a = <button aria-label="Review annotations">Annotating</button>;`,
      errors: [{ messageId: 'nameReplacesText' }],
    },
    {
      code: `const a = <MenuButton aria-label={label}>{contents}</MenuButton>;`,
      errors: [{ messageId: 'nameReplacesText' }],
    },
    {
      code: `const a = <Button aria-label={filtered ? \`\${label}, filtered\` : label}><span>{header}</span></Button>;`,
      errors: [{ messageId: 'nameReplacesText' }],
    },
    // Screen-reader-only text is not visible, so the title still goes unnamed.
    {
      code: `const a = <Button aria-label="Explore"><span className="altertable-sr-only">Explore </span>{title}</Button>;`,
      errors: [{ messageId: 'nameReplacesText' }],
    },
    {
      code: `const a = <div role="tab" aria-label="First">Overview</div>;`,
      errors: [{ messageId: 'nameReplacesText' }],
    },
    // Formatted values are text too.
    {
      code: `const a = <Button aria-label="Total">{formatValue(total)}</Button>;`,
      errors: [{ messageId: 'nameReplacesText' }],
    },
    {
      code: `const a = <Checkbox aria-label="Agree">Accept terms</Checkbox>;`,
      errors: [{ messageId: 'nameReplacesText' }],
    },
    // Words match whole: "Padding" does not contain the visible "Add".
    {
      code: `const a = <button aria-label="Padding">Add</button>;`,
      errors: [{ messageId: 'nameReplacesText' }],
    },
  ],
});
