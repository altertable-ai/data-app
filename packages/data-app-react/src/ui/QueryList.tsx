import { Button } from '@altertable/data-app-visualization/internal';
import { classNames } from '@altertable/data-app-visualization/internal';
import { AppIcon } from '@altertable/data-app-visualization/internal';
import { Tooltip } from '@altertable/data-app-visualization/internal';
import { type DisclosedQuery } from '@altertable/data-app/contract';
import {
  useEffect,
  useState,
  type ReactNode,
  type ComponentProps,
} from 'react';

export type QueryListProps = {
  queries?: DisclosedQuery[];
  names?: string[];
  summary?: ReactNode;
  expanded?: boolean;
} & Omit<ComponentProps<'details'>, 'children'>;

const KEYWORD =
  /\b(WITH|SELECT|FROM|WHERE|AND|OR|NOT|IN|AS|ON|JOIN|LEFT|RIGHT|INNER|FULL|OUTER|CROSS|GROUP BY|ORDER BY|HAVING|LIMIT|UNION|ALL|DISTINCT|CASE|WHEN|THEN|ELSE|END|NULL|TRUE|FALSE|BETWEEN|LIKE|ILIKE|EXISTS|VALUES|CAST|COUNT|SUM|AVG|MIN|MAX|QUALIFY|WINDOW|OVER|PARTITION|BY)\b/gi;

function formatSql(statement: string): string {
  return statement.trim();
}

type SqlCodeProps = { statement: string };

function SqlCode({ statement }: SqlCodeProps) {
  const formatted = formatSql(statement);
  const parts = formatted.split(KEYWORD);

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

function queryText({ statement, params }: DisclosedQuery): string {
  const sql = formatSql(statement);
  return params && Object.keys(params).length
    ? `-- Parameters: ${JSON.stringify(params)}\n${sql}`
    : sql;
}

function QueryFigure(query: DisclosedQuery) {
  const { name, statement, params } = query;
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>(
    'idle'
  );

  useEffect(() => {
    if (copyState === 'idle') return;
    const timer = window.setTimeout(() => setCopyState('idle'), 1500);

    return () => window.clearTimeout(timer);
  }, [copyState]);

  async function copySql() {
    try {
      await navigator.clipboard.writeText(queryText(query));
      setCopyState('copied');
    } catch {
      setCopyState('error');
    }
  }

  return (
    <figure>
      <figcaption>
        <span className="altertable-query-filename">
          {name.endsWith('.sql') ? name : `${name}.sql`}
        </span>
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
              onClick={() => void copySql()}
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

type QueryNotebookProps = {
  queries: DisclosedQuery[];
  className?: string;
};

function QueryNotebook({ queries, className }: QueryNotebookProps) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>(
    'idle'
  );

  useEffect(() => {
    if (copyState === 'idle') return;
    const timer = window.setTimeout(() => setCopyState('idle'), 1500);

    return () => window.clearTimeout(timer);
  }, [copyState]);

  async function copyAll() {
    const sql = queries
      .map(query => {
        const { name } = query;
        const formatted = queryText(query);

        return `-- ${name.endsWith('.sql') ? name : `${name}.sql`}\n${formatted.endsWith(';') ? formatted : `${formatted};`}`;
      })
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(sql);
      setCopyState('copied');
    } catch {
      setCopyState('error');
    }
  }

  return (
    <section
      className={classNames(
        'altertable-query-list',
        'altertable-query-notebook',
        className
      )}
      aria-label="Query notebook"
    >
      <header className="altertable-query-notebook-header">
        <span>
          {queries.length} {queries.length === 1 ? 'SQL query' : 'SQL queries'}
        </span>
        <Button onClick={() => void copyAll()}>
          <AppIcon name={copyState === 'copied' ? 'check' : 'copy'} size={16} />
          {copyState === 'copied' ? 'Copied' : 'Copy all'}
        </Button>
      </header>
      {copyState === 'error' && (
        <output className="altertable-query-notebook-error">
          Could not copy SQL
        </output>
      )}
      {queries.map((query, index) => (
        <QueryFigure key={`${query.name}:${index}`} {...query} />
      ))}
    </section>
  );
}

/**
 * `names` selects supporting queries. Missing query evidence is shown explicitly; `expanded`
 * skips the disclosure in a dedicated Queries view.
 */
export function QueryList({
  queries,
  names,
  summary = 'Show SQL',
  expanded = false,
  className,
  ...props
}: QueryListProps) {
  const shown = names
    ? (queries ?? []).filter(query => names.includes(query.name))
    : (queries ?? []);
  if (!shown.length) {
    if (names?.length)
      return (
        <p className="altertable-query-unavailable">
          SQL was not included with this result.
        </p>
      );

    return expanded ? (
      <p className="altertable-query-unavailable">No queries in this view.</p>
    ) : null;
  }
  const figures = shown.map((query, index) => (
    <QueryFigure key={`${query.name}:${index}`} {...query} />
  ));
  if (expanded) return <QueryNotebook queries={shown} className={className} />;

  return (
    <details
      {...props}
      className={classNames('altertable-query-list', className)}
    >
      <summary data-atbl-focus="ring" data-atbl-control="action">
        {summary}
      </summary>
      {figures}
    </details>
  );
}
