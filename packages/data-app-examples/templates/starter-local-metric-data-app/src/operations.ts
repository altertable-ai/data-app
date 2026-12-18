import { groupName } from '#app/filters.ts';
import { dataApp } from '#config';

export const operations = dataApp.defineOperations({
  sampleCountsByGroup: dataApp.defineOperation({
    filters: { groupName },
    policy: { maxQueryRows: 10 },
    async run({ query }, input) {
      const queryResult = await query('sampleCountsByGroup', {
        groupName: input.groupName,
      });
      // Narrow each group to the filter's options, so the drill action can
      // select it. Groups that come from the source belong in a dimension.
      return queryResult.rows.map(row => {
        if (!groupName.valid(row.group_name))
          throw new Error(`Group ${row.group_name} is not a filter option.`);
        return { groupName: row.group_name, sampleCount: row.sample_count };
      });
    },
  }),
  sampleCountsBySegment: dataApp.defineOperation({
    filters: { groupName },
    policy: { maxQueryRows: 10 },
    async run({ query }, { groupName }) {
      const queryResult = await query('sampleCountsBySegment', { groupName });
      return queryResult.rows.map(row => ({
        segmentName: row.segment_name,
        sampleCount: row.sample_count,
      }));
    },
  }),
});
