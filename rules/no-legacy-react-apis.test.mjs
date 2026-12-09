import { rule } from './no-legacy-react-apis.mjs';
import { RuleTester } from './rule-tester.mjs';

const ruleTester = new RuleTester();

ruleTester.run('no-legacy-react-apis', rule, {
  valid: [
    { code: `import { use } from 'react'; const value = use(ThemeContext);` },
    { code: `import * as React from 'react'; const id = React.useId();` },
    { code: `import { forwardRef } from 'other-library';` },
    { code: `<ThemeContext value={theme}>{children}</ThemeContext>;` },
    { code: `<Toast.Provider limit={1}>{children}</Toast.Provider>;` },
  ],
  invalid: [
    {
      code: `import { forwardRef } from 'react';`,
      errors: [{ messageId: 'legacyHook' }],
    },
    {
      code: `import { useContext } from 'react';`,
      errors: [{ messageId: 'legacyHook' }],
    },
    {
      code: `import * as React from 'react'; const value = React.useContext(ThemeContext);`,
      errors: [{ messageId: 'legacyHook' }],
    },
    {
      code: `const ChartValueFormat = createContext(null);\nconst view = <ChartValueFormat.Provider value={format}>{children}</ChartValueFormat.Provider>;`,
      output: `const ChartValueFormat = createContext(null);\nconst view = <ChartValueFormat value={format}>{children}</ChartValueFormat>;`,
      errors: [{ messageId: 'renderContext' }, { messageId: 'renderContext' }],
    },
    {
      code: `<ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;`,
      output: `<ThemeContext value={theme}>{children}</ThemeContext>;`,
      errors: [{ messageId: 'renderContext' }, { messageId: 'renderContext' }],
    },
  ],
});
