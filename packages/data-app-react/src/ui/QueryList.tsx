import { Button } from '@altertable/data-app-visualization/internal';
import { AppIcon } from '@altertable/data-app-visualization/internal';
import { Tooltip } from '@altertable/data-app-visualization/internal';
import { type DisclosedQuery } from '@altertable/data-app/contract';
import { useEffect, useState } from 'react';

const KEYWORD =
  /\b(WITH|SELECT|FROM|WHERE|AND|OR|NOT|IN|AS|ON|JOIN|LEFT|RIGHT|INNER|FULL|OUTER|CROSS|GROUP BY|ORDER BY|HAVING|LIMIT|UNION|ALL|DISTINCT|CASE|WHEN|THEN|ELSE|END|NULL|TRUE|FALSE|BETWEEN|LIKE|ILIKE|EXISTS|VALUES|CAST|COUNT|SUM|AVG|MIN|MAX|QUALIFY|WINDOW|OVER|PARTITION|BY)\b/gi;

type SqlCodeProps = { statement: string };

function SqlCode({ statement }: SqlCodeProps) {
  const parts = statement.trim().split(KEYWORD);

  return (
    <code>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <span key={index} className="altertable-sql-keyword">
            {part}
          </span>
        ) : (
          part
        )
      )}
    </code>
  );
}

/** The query with its parameters as a comment. */
function queryText({ statement, params }: DisclosedQuery): string {
  const sql = statement.trim();
  return params && Object.keys(params).length
    ? `-- Parameters: ${JSON.stringify(params)}\n${sql}`
    : sql;
}

function sqlFilename(name: string) {
  return name.endsWith('.sql') ? name : `${name}.sql`;
}

/** Copies text and reports the outcome for a moment. */
function useCopy() {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>(
    'idle'
  );

  useEffect(() => {
    if (copyState === 'idle') return;
    const timer = window.setTimeout(() => setCopyState('idle'), 1500);

    return () => window.clearTimeout(timer);
  }, [copyState]);

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopyState('copied');
    } catch {
      setCopyState('error');
    }
  }
  return [copyState, copy] as const;
}

function QueryFigure(query: DisclosedQuery) {
  const { name, statement, params } = query;
  const [copyState, copy] = useCopy();

  return (
    <figure>
      <figcaption>
        <span className="altertable-query-filename">{sqlFilename(name)}</span>
        <span className="altertable-query-actions">
          <Tooltip
            content={
              copyState === 'copied'
                ? 'Copied SQL'
                : copyState === 'error'
                  ? 'Could not copy SQL'
                  : 'Copy SQL'
            }
          >
            <Button
              variant="ghost"
              size="icon-compact"
              className="altertable-query-action"
              aria-label={
                copyState === 'copied' ? 'Copied SQL' : `Copy SQL for ${name}`
              }
              onClick={() => void copy(queryText(query))}
            >
              <AppIcon
                name={copyState === 'copied' ? 'check' : 'copy'}
                size={16}
              />
            </Button>
          </Tooltip>
          {copyState === 'error' && <output>Could not copy SQL</output>}
        </span>
      </figcaption>
      <pre>
        <SqlCode statement={statement} />
      </pre>
      {params && Object.keys(params).length > 0 && (
        <div className="altertable-query-parameters">
          <span>Parameters</span>
          <dl aria-label={`Parameters for ${name}`}>
            {Object.entries(params).map(([key, value]) => (
              <div key={key}>
                <dt>
                  <code>${key}</code>
                </dt>
                <dd>
                  <code>{JSON.stringify(value)}</code>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </figure>
  );
}

export type QueryListProps = { queries: readonly DisclosedQuery[] };

/** Queries with their parameters, to read and copy one at a time or together. */
export function QueryList({ queries }: QueryListProps) {
  const [copyState, copy] = useCopy();

  function copyAll() {
    return copy(
      queries
        .map(query => {
          const sql = queryText(query);
          return `-- ${sqlFilename(query.name)}\n${sql.endsWith(';') ? sql : `${sql};`}`;
        })
        .join('\n\n')
    );
  }

  return (
    <section className="altertable-query-list" aria-label="Query notebook">
      <header className="altertable-query-list-header">
        <span>
          {queries.length} {queries.length === 1 ? 'SQL query' : 'SQL queries'}
        </span>
        <Button onClick={() => void copyAll()}>
          <AppIcon name={copyState === 'copied' ? 'check' : 'copy'} size={16} />
          {copyState === 'copied' ? 'Copied' : 'Copy all'}
        </Button>
      </header>
      {copyState === 'error' && (
        <output className="altertable-query-list-error">
          Could not copy SQL
        </output>
      )}
      {queries.map((query, index) => (
        <QueryFigure key={`${query.name}:${index}`} {...query} />
      ))}
    </section>
  );
}
