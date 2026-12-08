import { rule } from './prefer-component-ref.mjs';
import { RuleTester } from './rule-tester.mjs';

const ruleTester = new RuleTester();

ruleTester.run('prefer-component-ref', rule, {
  valid: [
    {
      code: `import { type ComponentRef, useRef } from 'react'; const ref = useRef<ComponentRef<'span'>>(null);`,
    },
    { code: `function focus(element: HTMLElement) { element.focus(); }` },
    { code: `const isInput = target instanceof HTMLInputElement;` },
    { code: `type Input = typeof HTMLInputElement;` },
    {
      code: `import type { HTMLAttributes } from 'react'; type Props = HTMLAttributes<HTMLDivElement>;`,
    },
    {
      code: `import type { SVGProps } from 'react'; type Props = SVGProps<SVGSVGElement>;`,
    },
  ],
  invalid: [
    {
      code: `import { useRef } from 'react';\nconst ref = useRef<HTMLSpanElement>(null);`,
      output: `import { useRef, type ComponentRef } from 'react';\nconst ref = useRef<ComponentRef<'span'>>(null);`,
      errors: [{ messageId: 'preferComponentRef' }],
    },
    {
      code: `import type { RefObject } from 'react';\nimport { useRef } from 'react';\ntype Props = { ref: RefObject<HTMLDivElement | null>; input: HTMLInputElement };`,
      output: `import type { RefObject, ComponentRef } from 'react';\nimport { useRef } from 'react';\ntype Props = { ref: RefObject<ComponentRef<'div'> | null>; input: HTMLInputElement };`,
      errors: [
        { messageId: 'preferComponentRef' },
        { messageId: 'preferComponentRef' },
      ],
    },
    {
      code: `import type { ComponentRef } from 'react';\nconst input = element as HTMLInputElement;`,
      output: `import type { ComponentRef } from 'react';\nconst input = element as ComponentRef<'input'>;`,
      errors: [{ messageId: 'preferComponentRef' }],
    },
    {
      code: `import React from 'react';\nfunction handleClick(event: React.MouseEvent<HTMLButtonElement>) {}`,
      output: `import type { ComponentRef } from 'react';\nimport React from 'react';\nfunction handleClick(event: React.MouseEvent<ComponentRef<'button'>>) {}`,
      errors: [{ messageId: 'preferComponentRef' }],
    },
    {
      code: `const anchor = document.querySelector<HTMLAnchorElement>('a');`,
      output: `import type { ComponentRef } from 'react';\n\nconst anchor = document.querySelector<ComponentRef<'a'>>('a');`,
      errors: [{ messageId: 'preferComponentRef' }],
    },
    {
      code: `'use client';\nconst anchor = document.querySelector<HTMLAnchorElement>('a');`,
      output: `'use client';\n\nimport type { ComponentRef } from 'react';\nconst anchor = document.querySelector<ComponentRef<'a'>>('a');`,
      errors: [{ messageId: 'preferComponentRef' }],
    },
    {
      code: `const circle = document.querySelector<SVGCircleElement>('circle');`,
      output: `import type { ComponentRef } from 'react';\n\nconst circle = document.querySelector<ComponentRef<'circle'>>('circle');`,
      errors: [{ messageId: 'preferComponentRef' }],
    },
    {
      code: `import type { HTMLAttributes } from 'react';\ntype Props = HTMLAttributes<HTMLHeadingElement>;`,
      errors: [{ messageId: 'preferComponentRefForTag' }],
    },
    {
      code: `function scrollTo(heading: HTMLHeadingElement) {}`,
      errors: [{ messageId: 'preferComponentRefForTag' }],
    },
  ],
});
