import { rule } from './no-inline-component-props.mjs';
import { RuleTester } from './rule-tester.mjs';

const ruleTester = new RuleTester();

function error(componentName) {
  return {
    messageId: 'noInlineComponentProps',
    data: { componentName, typeName: `${componentName}Props` },
  };
}

ruleTester.run('no-inline-component-props', rule, {
  valid: [
    `type FooProps = { a: string };
function Foo({ a }: FooProps) { return <div>{a}</div>; }`,
    `const Foo = ({ a }: FooProps & { b: string }) => <div>{a}</div>;`,
    `const Foo = (props: ComponentProps<'div'>) => <div {...props} />;`,
    `function List<T>({ items }: { items: T[] }) { return null; }`,
    `function formatLabel({ a }: { a: string }) { return a; }`,
    `const useThing = ({ a }: { a: string }) => a;`,
    `function Foo() { return null; }`,
    `const Foo = memo(({ a }: FooProps) => <div>{a}</div>);`,
  ],
  invalid: [
    {
      code: `function Foo({ a }: { a: string }) { return <div>{a}</div>; }`,
      output: `type FooProps = { a: string };

function Foo({ a }: FooProps) { return <div>{a}</div>; }`,
      errors: [error('Foo')],
    },
    {
      code: `export const Foo = ({ a }: { a: string }) => <div>{a}</div>;`,
      output: `type FooProps = { a: string };

export const Foo = ({ a }: FooProps) => <div>{a}</div>;`,
      errors: [error('Foo')],
    },
    {
      code: `const x = 1; // trailing
/** Docs. */
export default function Foo(props: { a?: string } = {}) { return null; }`,
      output: `const x = 1; // trailing
type FooProps = { a?: string };

/** Docs. */
export default function Foo(props: FooProps = {}) { return null; }`,
      errors: [error('Foo')],
    },
    {
      code: `const Foo = memo(forwardRef(({ a }: { a: string }, ref) => <div ref={ref}>{a}</div>));`,
      output: `type FooProps = { a: string };

const Foo = memo(forwardRef(({ a }: FooProps, ref) => <div ref={ref}>{a}</div>));`,
      errors: [error('Foo')],
    },
    {
      code: `function Page() {
  function Row({ a }: { a: string }) { return <div>{a}</div>; }
  return <Row a="x" />;
}`,
      output: `function Page() {
  type RowProps = { a: string };

function Row({ a }: RowProps) { return <div>{a}</div>; }
  return <Row a="x" />;
}`,
      errors: [error('Row')],
    },
    {
      code: `namespace Ui {
  type Label = string;
  export function Row({ a }: { a: Label }) { return <div>{a}</div>; }
}`,
      output: `namespace Ui {
  type Label = string;
  type RowProps = { a: Label };

export function Row({ a }: RowProps) { return <div>{a}</div>; }
}`,
      errors: [error('Row')],
    },
    {
      code: `import type { FooProps } from './Foo';
const Foo = ({ a }: { a: string }) => <div>{a}</div>;`,
      output: null,
      errors: [error('Foo')],
    },
  ],
});
