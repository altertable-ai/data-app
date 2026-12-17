import { classNames } from '@altertable/data-app-visualization/internal';
import { AppIcon } from '@altertable/data-app-visualization/internal';
import { PopoverSurface } from '@altertable/data-app-visualization/internal';
import { type ComponentProps } from 'react';
import {
  Button as AriaButton,
  ListBox,
  ListBoxItem,
  Select,
  SelectValue,
} from 'react-aria-components';

import { IconButton } from './IconButton.tsx';

export type LiveIntervalSeconds = 30 | 60 | 300;

const intervals = [
  { seconds: 30, label: 'Every 30 seconds', description: 'every 30 seconds' },
  { seconds: 60, label: 'Every minute', description: 'every minute' },
  { seconds: 300, label: 'Every 5 minutes', description: 'every 5 minutes' },
] as const;
const frequencies = Object.fromEntries(
  intervals.map(interval => [interval.seconds, interval.description])
) as Record<LiveIntervalSeconds, string>;

export type LiveControlProps = {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
  intervalSeconds: LiveIntervalSeconds;
  onIntervalChange: (seconds: LiveIntervalSeconds) => void;
} & Omit<ComponentProps<'button'>, 'children' | 'onClick' | 'onChange'>;

/** Toggle an app-owned recurring refresh. The app supplies the timer and its cadence. */
export function LiveControl({
  enabled,
  onChange,
  intervalSeconds,
  onIntervalChange,
  className,
  ...props
}: LiveControlProps) {
  const frequency = frequencies[intervalSeconds];

  return (
    <div
      className={classNames('altertable-live-control', className)}
      data-active={enabled}
    >
      <IconButton
        data-atbl-focus="inset"
        {...props}
        icon="live"
        variant="ghost"
        label={
          props['aria-label'] ??
          (enabled ? 'Pause live updates' : 'Start live updates')
        }
        aria-pressed={enabled}
        onClick={() => onChange(!enabled)}
      />
      <Select
        aria-label={`Live update frequency: ${frequency}`}
        selectedKey={String(intervalSeconds)}
        onSelectionChange={key => {
          const interval = intervals.find(
            option => option.seconds === Number(key)
          );
          if (interval) onIntervalChange(interval.seconds);
        }}
        className="altertable-live-frequency"
      >
        <AriaButton
          data-atbl-internal-surface="control"
          data-atbl-focus="inset"
          data-atbl-control="action"
          aria-label={`Live update frequency: ${frequency}`}
        >
          <SelectValue className="altertable-visually-hidden" />
          <AppIcon name="disclosure" size={14} />
        </AriaButton>
        <PopoverSurface
          placement="bottom end"
          className="altertable-live-frequency-popover"
        >
          <ListBox aria-label="Live update frequency">
            {intervals.map(interval => (
              <ListBoxItem
                data-atbl-internal-surface="option"
                data-atbl-focus="inset"
                data-atbl-control="action"
                key={interval.seconds}
                id={String(interval.seconds)}
                textValue={interval.label}
              >
                {interval.label}
                <AppIcon name="check" />
              </ListBoxItem>
            ))}
          </ListBox>
        </PopoverSurface>
      </Select>
    </div>
  );
}
