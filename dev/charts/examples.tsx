import { Grid, GridItem } from '@altertable/data-app-react';
import {
  DataWidget,
  SearchField,
  SectionHeading,
} from '@altertable/data-app-react/ui';
import { useEffect, useState, type ReactNode } from 'react';

/** The Charts page's layout: a contents list beside sections of examples,
 * each named by the question its charts answer. */
type ExamplesProps = { children: ReactNode };

export function Examples({ children }: ExamplesProps) {
  return (
    <div className="examples">
      <style>{exampleStyles}</style>
      <ContentsList />
      <div className="example-sections">{children}</div>
    </div>
  );
}

type Entry = { id: string; title: string; component: string };
type Contents = { id: string; title: string; entries: Entry[] }[];

/** Lists every section and example on the page, filtered as you type, and
 * marks the section in view. Read from the page, so it never drifts. */
function ContentsList() {
  const [contents, setContents] = useState<Contents>([]);
  const [query, setQuery] = useState('');
  const [current, setCurrent] = useState<string>();
  useEffect(() => {
    const sections = [
      ...document.querySelectorAll<HTMLElement>('[data-example-section]'),
    ];
    // Read once the examples are on the page.
    const frame = requestAnimationFrame(() =>
      setContents(
        sections.map(section => ({
          id: section.id,
          title: section.dataset.exampleSection ?? '',
          entries: [
            ...section.querySelectorAll<HTMLElement>('[data-example]'),
          ].map(example => ({
            id: example.id,
            title: example.dataset.example ?? '',
            component: example.dataset.exampleComponent ?? '',
          })),
        }))
      )
    );
    const observer = new IntersectionObserver(
      entries => {
        const visible = entries.find(entry => entry.isIntersecting);
        if (visible) setCurrent(visible.target.id);
      },
      { rootMargin: '-20% 0px -70% 0px' }
    );
    for (const section of sections) observer.observe(section);
    // Keep the list under the sticky display bar, however many lines it wraps to.
    const bar = document.querySelector('[aria-label="Display variants"]');
    const resize = new ResizeObserver(() =>
      document.documentElement.style.setProperty(
        '--display-bar',
        `${bar?.getBoundingClientRect().height ?? 0}px`
      )
    );
    if (bar) resize.observe(bar);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
    };
  }, []);
  const words = query.trim().toLowerCase();
  const shown = contents
    .map(section => ({
      ...section,
      entries: section.entries.filter(entry =>
        `${section.title} ${entry.title} ${entry.component}`
          .toLowerCase()
          .includes(words)
      ),
    }))
    .filter(section => section.entries.length > 0);
  function jump(id: string) {
    document.getElementById(id)?.scrollIntoView({ block: 'start' });
    history.replaceState(null, '', `${location.search}#${id}`);
  }
  return (
    <nav className="example-contents" aria-label="Charts">
      <SearchField
        label="Find a chart or component"
        placeholder="Find a chart"
        size="compact"
        focusShortcut
        value={query}
        onChange={setQuery}
        onSubmit={() => {
          const first = shown[0]?.entries[0];
          if (first) jump(first.id);
        }}
      />
      <ol>
        {shown.map(section => (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              aria-current={current === section.id ? 'true' : undefined}
              className="example-contents-section"
            >
              {section.title}
            </a>
            <ol>
              {section.entries.map(entry => (
                <li key={entry.id}>
                  <a href={`#${entry.id}`}>
                    {entry.title}
                    {entry.component !== entry.title && (
                      <code>{entry.component}</code>
                    )}
                  </a>
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ol>
      {shown.length === 0 && <p>No chart matches “{query}”.</p>}
    </nav>
  );
}

type ExampleSectionProps = {
  title: string;
  /** What the section's charts are for, in one sentence. */
  description: string;
  children: ReactNode;
};

/** A group of examples that answer one kind of question. */
export function ExampleSection({
  title,
  description,
  children,
}: ExampleSectionProps) {
  const id = slug(title);
  return (
    <section
      id={id}
      data-example-section={title}
      className="example-section"
      aria-labelledby={`${id}-heading`}
    >
      <SectionHeading id={`${id}-heading`}>{title}</SectionHeading>
      <p className="example-section-description">{description}</p>
      <Grid columns={2} minItemWidth="wide">
        {children}
      </Grid>
    </section>
  );
}

type ExampleProps = {
  title: string;
  /** The component the example renders, shown so readers find its docs. */
  component: string;
  description: string;
  span?: 1 | 2;
  children: ReactNode;
};

/** One chart in a card, linkable by its title. */
export function Example({
  title,
  component,
  description,
  span = 1,
  children,
}: ExampleProps) {
  return (
    <ExampleSlot title={title} component={component} span={span}>
      <DataWidget
        title={title}
        headingLevel={3}
        description={
          <>
            <code className="example-component">{component}</code>
            {description}
          </>
        }
      >
        {children}
      </DataWidget>
    </ExampleSlot>
  );
}

type ExampleSlotProps = {
  title: string;
  component: string;
  span?: 1 | 2;
  children: ReactNode;
};

/** Lists a card that draws its own widget, such as an agent's chart. */
export function ExampleSlot({
  title,
  component,
  span = 1,
  children,
}: ExampleSlotProps) {
  return (
    <GridItem
      span={span}
      id={slug(title)}
      data-example={title}
      data-example-component={component}
      className="example"
    >
      {children}
    </GridItem>
  );
}

function slug(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const exampleStyles = `
.examples {
  display: grid;
  gap: var(--atbl-space-xl);
}
@media (min-width: 1100px) {
  .examples { grid-template-columns: 220px minmax(0, 1fr); }
  .example-contents {
    position: sticky;
    top: calc(var(--display-bar, 0px) + var(--atbl-space-md));
    max-height: calc(100vh - var(--display-bar, 0px) - var(--atbl-space-xl));
    overflow-y: auto;
    overscroll-behavior: contain;
  }
}
.example-contents {
  align-self: start;
  display: grid;
  /* One column as wide as the sidebar: the search field's natural width
     would otherwise widen it past its edge. */
  grid-template-columns: minmax(0, 1fr);
  gap: var(--atbl-space-md);
  font-size: var(--atbl-type-meta-size);
  line-height: 1.35;
}
.example-contents ol { margin: 0; padding: 0; list-style: none; }
.example-contents > ol {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--atbl-space-md);
}
.example-contents a {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--atbl-space-sm);
  min-height: 26px;
  padding: 3px 8px;
  border-radius: var(--atbl-radius-sm, 4px);
  color: var(--atbl-muted);
  text-decoration: none;
  text-wrap: pretty;
}
.example-contents a:hover { background: var(--atbl-subtle); color: var(--atbl-text); }
/* Section names lead their entries as quiet small caps, so the entries carry
   the weight a reader scans for. */
.example-contents a.example-contents-section {
  min-height: 0;
  padding-block: 0 2px;
  color: var(--atbl-text);
  font-size: 0.6875rem;
  font-weight: var(--atbl-type-label-weight);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  text-wrap: balance;
}
.example-contents a.example-contents-section:hover { background: none; }
.example-contents a[aria-current] { color: var(--atbl-text); }
.example-contents a.example-contents-section[aria-current] {
  color: var(--atbl-accent, var(--atbl-text));
}
.example-contents code {
  flex: none;
  margin-inline-start: auto;
  line-height: 1;
  color: var(--atbl-muted);
  font-size: 0.6875rem;
  opacity: 0.7;
}
.example-contents p { margin: 0; color: var(--atbl-muted); }
.example-sections { display: grid; gap: var(--atbl-space-xl); min-width: 0; }
.example-section, .example {
  scroll-margin-top: calc(var(--display-bar, 0px) + var(--atbl-space-md));
}
.example-section { display: grid; gap: var(--atbl-space-sm); }
.example-section-description { margin: 0; color: var(--atbl-muted); }
.example-component {
  margin-right: var(--atbl-space-xs);
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--atbl-subtle);
  color: var(--atbl-text);
  font-size: 0.92em;
}
.command-menu {
  position: fixed;
  z-index: 10;
  margin: 0;
  color: var(--atbl-text);
  display: grid;
  gap: 4px;
  width: 280px;
  padding: 6px;
  border: 1px solid var(--atbl-border);
  border-radius: 10px;
  background: var(--atbl-surface);
  box-shadow: 0 12px 32px rgb(0 0 0 / 0.18);
  font-size: var(--atbl-type-meta-size);
}
.command-menu input {
  min-height: 32px;
  padding: 0 8px;
  border: 0;
  border-bottom: 1px solid var(--atbl-border);
  background: transparent;
  color: var(--atbl-text);
  font: inherit;
  outline: none;
}
.command-menu ul { margin: 0; padding: 0; list-style: none; }
.command-menu button {
  display: flex;
  justify-content: space-between;
  width: 100%;
  min-height: 30px;
  padding: 0 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--atbl-text);
  font: inherit;
  text-align: left;
}
.command-menu button:hover,
.command-menu button:focus-visible { background: var(--atbl-subtle); }
.command-menu button[data-destructive] { color: var(--atbl-danger); }
.command-menu kbd { color: var(--atbl-muted); font: inherit; }
@media (max-width: 1099px) {
  .example-contents > ol { display: flex; flex-wrap: wrap; gap: var(--atbl-space-xs); }
  .example-contents > ol > li > ol { display: none; }
  .example-contents > ol > li > a.example-contents-section {
    padding: 4px 10px;
    border: 1px solid var(--atbl-border);
    border-radius: 999px;
    font-size: var(--atbl-type-meta-size);
    letter-spacing: 0;
    text-transform: none;
  }
}
`;
