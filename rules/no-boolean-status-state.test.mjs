import { rule } from './no-boolean-status-state.mjs';
import { RuleTester } from './rule-tester.mjs';

const ruleTester = new RuleTester();

ruleTester.run('no-boolean-status-state', rule, {
  valid: [
    {
      code: `function Form() { const [isOpen] = useState(false); const [isLoading] = useState(false); }`,
    },
    {
      code: `function Form() { const [state] = useState({ status: 'idle' }); }`,
    },
    {
      code: `function A() { const [isLoading] = useState(false); } function B() { const [hasError] = useState(false); }`,
    },
  ],
  invalid: [
    {
      code: `function Form() { const [isLoading] = useState(false); const [hasError] = useState(false); }`,
      errors: [{ messageId: 'useStatusUnion' }],
    },
  ],
});
