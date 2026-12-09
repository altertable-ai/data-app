import { rule } from './no-uncached-intl-formatter.mjs';
import { RuleTester } from './rule-tester.mjs';

const ruleTester = new RuleTester();

ruleTester.run('no-uncached-intl-formatter', rule, {
  valid: [
    {
      code: `
        import { numberFormat } from '@altertable/data-app/internal';
        function format(value) { return numberFormat('en', {}).format(value); }
      `,
    },
    {
      code: `const pluralRules = new Intl.PluralRules();`,
    },
    {
      code: `const formatter = new Intl.NumberFormat('en');`,
    },
    {
      code: `function plural(count) { return new Intl.PluralRules().select(count); }`,
    },
    {
      filename: '/repo/packages/data-app/src/core/intl-cache.ts',
      code: `const create = (locale, options) => new Intl.NumberFormat(locale, options);`,
    },
  ],
  invalid: [
    {
      code: `function format(value) { return new Intl.NumberFormat('en').format(value); }`,
      errors: [{ messageId: 'useCachedFormatter' }],
    },
    {
      code: `const label = month => new Intl.DateTimeFormat('en', { month: 'long' }).format(month);`,
      errors: [{ messageId: 'useCachedFormatter' }],
    },
    {
      code: `function Age({ locale }) { const relative = new Intl.RelativeTimeFormat(locale); return relative.format(-1, 'day'); }`,
      errors: [{ messageId: 'useCachedFormatter' }],
    },
  ],
});
