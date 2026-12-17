import assert from 'assert';

import { it } from 'vitest';

import {
  timeMillisecond,
  utcMillisecond,
} from '@/packages/data-app-visualization/src/time-interval.ts';

it('utcMillisecond is an alias for timeMillisecond', () => {
  assert.strictEqual(utcMillisecond, timeMillisecond);
});
