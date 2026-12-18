import {
  choiceFilter,
  dateTimeRangeFilter,
  displayChoice,
} from '@altertable/data-app/contract';
import { formatDateRange } from '@altertable/data-app/format';

// Replace this fictional finding period with the period supported by its evidence.
const findingPeriod = {
  from: new Date('2026-03-09T00:00:00Z'),
  to: new Date('2026-03-16T00:00:00Z'),
};
// The period ends at midnight, so its last day is the day before.
export const findingPeriodLabel = formatDateRange({
  start: findingPeriod.from.toISOString().slice(0, 10),
  end: new Date(findingPeriod.to.getTime() - 1).toISOString().slice(0, 10),
});
export const periodFilter = dateTimeRangeFilter({
  key: 'period',
  defaultValue: findingPeriod,
  comparison: 'on',
  // These bounds match the seeded demo history. Use the real source coverage.
  minDate: '2026-01-05',
  maxDate: '2026-03-29',
  maxRangeDays: 28,
  presets: [{ label: 'Finding period', range: findingPeriod }],
});
export const groupName = choiceFilter({
  key: 'group',
  label: 'Group',
  defaultValue: 'Alpha',
  options: [
    { id: 'all', label: 'All groups' },
    { id: 'Alpha', label: 'Alpha' },
    { id: 'Beta', label: 'Beta' },
  ],
});
export const grain = displayChoice({
  key: 'grain',
  label: 'Grain',
  defaultValue: 'day',
  options: [
    { id: 'day', label: 'Day' },
    { id: 'week', label: 'Week' },
  ],
  presentation: { control: 'widget' },
});
export const breakdown = displayChoice({
  key: 'breakdown',
  label: 'Breakdown',
  defaultValue: 'segment',
  options: [
    { id: 'segment', label: 'Segment' },
    { id: 'group', label: 'Group' },
  ],
  presentation: { control: 'widget' },
});
