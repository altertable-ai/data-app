import { rule } from './prefer-react-named-imports.mjs';
import { RuleTester } from './rule-tester.mjs';

const ruleTester = new RuleTester();

ruleTester.run('prefer-react-named-imports', rule, {
  valid: [
    { code: `import type { ReactNode } from 'react'; type Slot = ReactNode;` },
    { code: `type Fiber = React.Fiber;` },
    {
      code: `type Node = React.ReactNode;`,
      options: [{ types: ['CSSProperties'] }],
    },
  ],
  invalid: [
    {
      code: `import { useState } from 'react';\nexport function Title({ children }: { children: React.ReactNode }) { return children; }\n`,
      output: `import { useState, type ReactNode } from 'react';\nexport function Title({ children }: { children: ReactNode }) { return children; }\n`,
      errors: [{ messageId: 'preferNamedImport' }],
    },
    {
      code: `export const node: React.ReactNode = null;\n`,
      output: `import type { ReactNode } from 'react';\n\nexport const node: ReactNode = null;\n`,
      errors: [{ messageId: 'preferNamedImport' }],
    },
  ],
});
