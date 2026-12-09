import { rule } from './prefer-component-props.mjs';
import { RuleTester } from './rule-tester.mjs';

const ruleTester = new RuleTester();

ruleTester.run('prefer-component-props', rule, {
  valid: [
    {
      code: `import type { ComponentProps } from 'react'; type Props = ComponentProps<'div'>;`,
    },
    {
      code: `import type { HTMLAttributes } from 'react'; type Props = HTMLAttributes<HTMLElement>;`,
    },
    {
      code: `import type { HTMLAttributes } from 'react'; type Props<T extends HTMLElement> = HTMLAttributes<T>;`,
    },
    {
      code: `import type { HTMLAttributes } from 'react'; type Props = HTMLAttributes<HTMLHeadingElement>;`,
    },
    {
      code: `type HTMLAttributes<T> = { element: T }; type Props = HTMLAttributes<HTMLDivElement>;`,
    },
  ],
  invalid: [
    {
      code: `import type { ComponentPropsWithoutRef } from 'react';\ntype Props = Omit<ComponentPropsWithoutRef<'div'>, 'onSubmit'>;`,
      errors: [{ messageId: 'preferComponentPropsWithoutRef' }],
    },
    {
      code: `import type { ComponentProps, ComponentPropsWithRef } from 'react';\ntype Props = ComponentPropsWithRef<typeof Chips>;`,
      output: `import type { ComponentProps, ComponentPropsWithRef } from 'react';\ntype Props = ComponentProps<typeof Chips>;`,
      errors: [{ messageId: 'preferComponentProps' }],
    },
    {
      code: `import type { ComponentRef, TimeHTMLAttributes } from 'react';\ntype Props = TimeHTMLAttributes<ComponentRef<'time'>>;`,
      output: `import type { ComponentRef, TimeHTMLAttributes, ComponentProps } from 'react';\ntype Props = ComponentProps<'time'>;`,
      errors: [{ messageId: 'preferComponentProps' }],
    },
    {
      code: `import * as React from 'react';\ninterface Props extends React.HTMLAttributes<HTMLDivElement> {}`,
      output: `import type { ComponentProps } from 'react';\nimport * as React from 'react';\ninterface Props extends ComponentProps<'div'> {}`,
      errors: [{ messageId: 'preferComponentProps' }],
    },
    {
      code: `import * as React from 'react';\ntype Icon = React.ComponentType<React.SVGProps<SVGSVGElement>>;`,
      output: `import type { ComponentProps } from 'react';\nimport * as React from 'react';\ntype Icon = React.ComponentType<ComponentProps<'svg'>>;`,
      errors: [{ messageId: 'preferComponentProps' }],
    },
    {
      code: `import type { HTMLAttributes } from 'react';\ninterface Props extends HTMLAttributes<HTMLInputElement> { value: number }`,
      errors: [{ messageId: 'preferWiderComponentProps' }],
    },
    {
      code: `import type { ComponentPropsWithRef, ComponentProps as Props } from 'react';\ntype P = ComponentPropsWithRef<'div'>;`,
      output: `import type { ComponentPropsWithRef, ComponentProps as Props, ComponentProps } from 'react';\ntype P = ComponentProps<'div'>;`,
      errors: [{ messageId: 'preferComponentProps' }],
    },
    {
      code: `import type { HTMLAttributes, Ref } from 'react';\ninterface Props extends HTMLAttributes<HTMLDivElement> { ref?: Ref<Handle> }`,
      errors: [{ messageId: 'preferComponentPropsWithOwnRef' }],
    },
    {
      code: `import type { ComponentPropsWithoutRef, Ref } from 'react';\ntype Props = Omit<ComponentPropsWithoutRef<'div'>, 'id'> & { ref?: Ref<Handle> };`,
      errors: [{ messageId: 'preferComponentPropsWithOwnRef' }],
    },
  ],
});
