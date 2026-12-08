import { rule } from './no-state-from-props.mjs';
import { RuleTester } from './rule-tester.mjs';

const ruleTester = new RuleTester();

ruleTester.run('no-state-from-props', rule, {
  valid: [
    {
      code: `function RangeField({ value }) {
        const [draft, setDraft] = useState(value);
        const [previous, setPrevious] = useState(value);
        if (previous.min !== value.min || previous.max !== value.max) {
          setPrevious(value);
          setDraft(value);
        }
        return <input value={draft.min} />;
      }`,
    },
    {
      code: `function Dialog({ open }) {
        const [previousOpen, setPreviousOpen] = useState(open);
        if (previousOpen !== open) setPreviousOpen(open);
      }`,
    },
    {
      code: `function Editor({ value }) {
        const [draft, setDraft] = useState(value);
        const [previousInput, setPreviousInput] = useState({ open, value });
        if (previousInput.value !== value) {
          setPreviousInput({ open, value });
          if (open) setDraft(value);
        }
      }`,
    },
    {
      code: `function Section({ containsActivePath }) {
        const [isOpen, setIsOpen] = useState(containsActivePath);
        const [previous, setPrevious] = useState(containsActivePath);
        if (previous !== containsActivePath) {
          setPrevious(containsActivePath);
          if (containsActivePath) setIsOpen(true);
        }
      }`,
    },
    {
      code: `function Editor({ initialValue }) { const [value] = useState(initialValue); }`,
    },
    {
      code: `function Editor({ value }) { const [isOpen] = useState(false); }`,
    },
    {
      code: `function useDraft({ value }) { const [draft] = useState(value); }`,
    },
    {
      filename: '/repo/src/features/a/Editor.stories.tsx',
      code: `function Editor({ value }) { const [draft] = useState(value); }`,
    },
  ],
  invalid: [
    {
      code: `function Editor({ value }) {
        const [draft, setDraft] = useState(value);
        const isDirty = draft !== value;
      }`,
      errors: [{ messageId: 'deriveFromProp' }],
    },
    {
      code: `function Editor({ value }) {
        const [draft, setDraft] = useState(value);
        return <button disabled={draft === value} />;
      }`,
      errors: [{ messageId: 'deriveFromProp' }],
    },
    {
      code: `function Editor({ value }) {
        const [draft, setDraft] = useState(value);
        if (draft !== value) console.log(draft);
      }`,
      errors: [{ messageId: 'deriveFromProp' }],
    },
    {
      code: `function Editor({ value, open }) {
        const [draft, setDraft] = useState(value);
        const [previousOpen, setPreviousOpen] = useState(open);
        if (previousOpen !== open) {
          setPreviousOpen(open);
          setDraft(value);
        }
      }`,
      errors: [{ messageId: 'deriveFromProp' }],
    },
    {
      code: `function Editor({ value }) {
        const [draft, setDraft] = useState(value);
        if (value !== '') setDraft(value);
      }`,
      errors: [{ messageId: 'deriveFromProp' }],
    },
    {
      code: `function Editor({ value }) {
        const [draft, setDraft] = useState(value);
        const [previousValue, setPreviousValue] = useState(value);
        if (previousValue !== value) setPreviousValue(value);
        function reset() {
          if (previousValue !== value) setDraft(value);
        }
      }`,
      errors: [{ messageId: 'deriveFromProp' }],
    },
    {
      code: `function Editor({ value: defaultDraft }) { const [draft] = useState(defaultDraft); }`,
      errors: [{ messageId: 'deriveFromProp' }],
    },
    {
      code: `function Editor({ value }) { const [draft] = useState(value); }`,
      errors: [{ messageId: 'deriveFromProp' }],
    },
    {
      code: `const Editor = ({ value = '' }) => { const [draft] = React.useState(value); };`,
      errors: [{ messageId: 'deriveFromProp' }],
    },
  ],
});
