import { defineMessageRoute } from './messages.ts';
import {
  isQueryParameters,
  REGISTERED_QUERY_ID_PATTERN,
  type QueryParameters,
} from './queries.ts';
import { isRecord } from './record.ts';

export type OpenQuery = {
  queryId: string;
  params?: QueryParameters;
};

/** Opt-in host route that opens a widget's query in the host's query editor. It names
 * a registered query, never SQL: the host looks up the statement and can write the
 * values into it with `inlineQueryParameters`. Set `presentation.openQuery` to offer it. */
export const openQueryRoute = /* @__PURE__ */ defineMessageRoute({
  input(value: unknown): OpenQuery {
    if (
      !isRecord(value) ||
      typeof value.queryId !== 'string' ||
      !REGISTERED_QUERY_ID_PATTERN.test(value.queryId) ||
      (value.params !== undefined && !isQueryParameters(value.params))
    )
      throw new Error('Invalid query to open.');
    return {
      queryId: value.queryId,
      ...(value.params === undefined ? {} : { params: value.params }),
    };
  },
  output(value: unknown): null {
    if (value !== null) throw new Error('Invalid open query response.');
    return null;
  },
});
