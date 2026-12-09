import { rule } from './no-smooth-scroll.mjs';
import { RuleTester } from './rule-tester.mjs';

const ruleTester = new RuleTester();

ruleTester.run('no-smooth-scroll', rule, {
  valid: [
    {
      code: `
        import { scrollBehavior } from './motion.ts';
        window.scrollBy({ top: 10, behavior: scrollBehavior() });
      `,
    },
    {
      code: `element.scrollIntoView({ block: 'center', behavior: 'instant' });`,
    },
  ],
  invalid: [
    {
      code: `window.scrollBy({ top: 10, behavior: 'smooth' });`,
      errors: [{ messageId: 'useScrollBehavior' }],
    },
    {
      code: `element.scrollIntoView({ 'behavior': 'smooth' });`,
      errors: [{ messageId: 'useScrollBehavior' }],
    },
    {
      code: `element.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });`,
      errors: [{ messageId: 'useScrollBehavior' }],
    },
    {
      code: `const a = <div style={{ scrollBehavior: 'smooth' }} />;`,
      errors: [{ messageId: 'useScrollBehavior' }],
    },
  ],
});
