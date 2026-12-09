import { type ReactNode } from 'react';

import { type GlossaryEntry } from './data-context.ts';
import { HelpPopover } from './HelpPopover.tsx';

export type GlossaryDefinitionProps = {
  entry: GlossaryEntry;
  children?: ReactNode;
};

export function GlossaryDefinition({
  entry,
  children,
}: GlossaryDefinitionProps) {
  return (
    <HelpPopover
      trigger={
        <>
          <span className="altertable-sr-only">Explain </span>
          {children ?? entry.term}
          {children !== undefined && (
            <span className="altertable-sr-only"> ({entry.term})</span>
          )}
        </>
      }
      label={entry.term}
      triggerProps={{
        className: 'altertable-glossary-definition-trigger',
        'data-atbl-control': 'help',
      }}
      panelProps={{ className: 'altertable-glossary-definition-popover' }}
    >
      <strong>{entry.term}</strong>
      <div>{entry.definition}</div>
    </HelpPopover>
  );
}
