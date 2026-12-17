import { Button } from '@altertable/data-app-visualization/internal';
import { AppIcon } from '@altertable/data-app-visualization/internal';
import { type ComponentRef, type Ref } from 'react';

import { Kbd } from '../ui/Kbd.tsx';
import { shortcuts, ariaKeyShortcuts } from '../ui/shortcuts.ts';
import { AnnotationTooltip } from './AnnotationTooltip.tsx';

type AnnotationTriggerProps = {
  buttonRef: Ref<ComponentRef<'button'>>;
  active: boolean;
  disabled: boolean;
  count: number;
  onToggle: () => void;
};

export function AnnotationTrigger({
  buttonRef,
  active,
  disabled,
  count,
  onToggle,
}: AnnotationTriggerProps) {
  return (
    <AnnotationTooltip
      content={
        <>
          Point at items to change the data app{' '}
          <Kbd shortcut={shortcuts.annotate} />
        </>
      }
    >
      <Button
        data-annotation-ui
        className="altertable-annotation-trigger"
        aria-keyshortcuts={ariaKeyShortcuts(shortcuts.annotate)}
        size="compact"
        variant="elevated"
        ref={buttonRef}
        aria-pressed={active}
        disabled={disabled}
        onClick={onToggle}
      >
        <AppIcon name="annotate" size={16} /> Annotate{' '}
        {count > 0 && (
          <span className="altertable-annotation-count">{count}</span>
        )}
      </Button>
    </AnnotationTooltip>
  );
}
