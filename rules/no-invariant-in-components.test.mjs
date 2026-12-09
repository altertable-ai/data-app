import { rule } from './no-invariant-in-components.mjs';
import { RuleTester } from './rule-tester.mjs';

const ruleTester = new RuleTester();

ruleTester.run('no-invariant-in-components', rule, {
  valid: [
    {
      code: `
        function hashId(id) {
          for (const character of id) invariant(character, 'Characters exist.');
        }
      `,
    },
    {
      code: `
        function Table({ pageSize }) {
          assertAuthoring(pageSize > 0, 'pageSize must be positive.');
          return null;
        }
      `,
    },
    {
      code: `
        function Chart() {
          return null;
        }
        const color = index => invariant(index >= 0, 'Index is nonnegative.');
      `,
    },
  ],
  invalid: [
    {
      code: `
        function Table({ pageSize }) {
          invariant(pageSize > 0, 'pageSize must be positive.');
          return null;
        }
      `,
      errors: [{ messageId: 'noInvariantInComponents' }],
    },
    {
      code: `
        const useRows = rows => {
          rows.forEach(row => invariant(row.id, 'Rows need IDs.'));
        };
      `,
      errors: [{ messageId: 'noInvariantInComponents' }],
    },
    {
      code: `
        class Boundary {
          render() {
            invariant(this.props.child, 'A child is required.');
          }
        }
      `,
      errors: [{ messageId: 'noInvariantInComponents' }],
    },
  ],
});
