import { classNames } from '@altertable/data-app-visualization/internal';
import { type ElementType, type ReactNode, type ComponentProps } from 'react';

export type SectionHeadingProps = {
  children: ReactNode;
  /** Document outline level. Defaults to the section level below the page title. */
  level?: 2 | 3 | 4 | 5 | 6;
} & Omit<ComponentProps<'h2'>, 'children'>;

/** A section title with the shared section-heading appearance. */
export function SectionHeading({
  children,
  level = 2,
  className,
  ...props
}: SectionHeadingProps) {
  const Heading = `h${level}` as ElementType;
  return (
    <Heading
      {...props}
      className={classNames('altertable-section-heading', className)}
    >
      {children}
    </Heading>
  );
}
