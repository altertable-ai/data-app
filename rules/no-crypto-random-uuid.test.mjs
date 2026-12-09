import { rule } from './no-crypto-random-uuid.mjs';
import { RuleTester } from './rule-tester.mjs';

const ruleTester = new RuleTester();

ruleTester.run('no-crypto-random-uuid', rule, {
  valid: [
    {
      code: `
        import { randomUuid } from '../core/uuid.ts';
        const id = randomUuid();
      `,
    },
    {
      filename: '/repo/packages/data-app/src/core/uuid.ts',
      code: `
        const id = globalThis.crypto.randomUUID();
      `,
    },
    {
      code: `
        const method = crypto.randomUUID;
      `,
    },
  ],
  invalid: [
    {
      code: `
        const id = crypto.randomUUID();
      `,
      errors: [{ messageId: 'useGenerateRandomUuid' }],
    },
    {
      code: `
        const id = globalThis.crypto.randomUUID();
      `,
      errors: [{ messageId: 'useGenerateRandomUuid' }],
    },
    {
      code: `
        const id = window.crypto.randomUUID();
      `,
      errors: [{ messageId: 'useGenerateRandomUuid' }],
    },
    {
      code: `
        const id = self.crypto?.randomUUID?.();
      `,
      errors: [{ messageId: 'useGenerateRandomUuid' }],
    },
  ],
});
