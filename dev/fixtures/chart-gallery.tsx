import { Grid, GridItem } from '@altertable/data-app-react';
import { DataWidget, SectionHeading } from '@altertable/data-app-react/ui';
import { useEffect, useState, type ReactNode } from 'react';

/** The chart gallery's layout: a contents list beside sections of examples,
 * each named by the question its charts answer. */
type GalleryProps = { children: ReactNode };

export function Gallery({ children }: GalleryProps) {
  return (
    <div className="gallery">
      <style>{galleryStyles}</style>
      <GalleryContents />
      <div className="gallery-sections">{children}</div>
    </div>
  );
}

type Entry = { id: string; title: string; component: string };
type Contents = { id: string; title: string; entries: Entry[] }[];

/** Lists every section and example on the page, filtered as you type, and
 * marks the section in view. Read from the page, so it never drifts. */
function GalleryContents() {
  const [contents, setContents] = useState<Contents>([]);
  const [query, setQuery] = useState('');
  const [current, setCurrent] = useState<string>();
  useEffect(() => {
    const sections = [
      ...document.querySelectorAll<HTMLElement>('[data-gallery-section]'),
    ];
    // Read once the examples are on the page.
    const frame = requestAnimationFrame(() =>
      setContents(
        sections.map(section => ({
          id: section.id,
          title: section.dataset.gallerySection ?? '',
          entries: [
            ...section.querySelectorAll<HTMLElement>('[data-gallery-example]'),
          ].map(example => ({
            id: example.id,
            title: example.dataset.galleryExample ?? '',
            component: example.dataset.galleryComponent ?? '',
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
        '--gallery-bar',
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
    <nav className="gallery-contents" aria-label="Charts">
      <input
        type="search"
        className="gallery-search"
        placeholder="Find a chart or component"
        aria-label="Find a chart or component"
        value={query}
        onChange={event => setQuery(event.target.value)}
        onKeyDown={event => {
          const first = shown[0]?.entries[0];
          if (event.key === 'Enter' && first) jump(first.id);
        }}
      />
      <ol>
        {shown.map(section => (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              aria-current={current === section.id ? 'true' : undefined}
              className="gallery-contents-section"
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

type GallerySectionProps = {
  title: string;
  /** What the section's charts are for, in one sentence. */
  description: string;
  children: ReactNode;
};

/** A group of examples that answer one kind of question. */
export function GallerySection({
  title,
  description,
  children,
}: GallerySectionProps) {
  const id = slug(title);
  return (
    <section
      id={id}
      data-gallery-section={title}
      className="gallery-section"
      aria-labelledby={`${id}-heading`}
    >
      <SectionHeading id={`${id}-heading`}>{title}</SectionHeading>
      <p className="gallery-section-description">{description}</p>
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
            <code className="gallery-component">{component}</code>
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
      data-gallery-example={title}
      data-gallery-component={component}
      className="gallery-example"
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

const galleryStyles = `
.gallery {
  display: grid;
  gap: var(--atbl-space-xl);
}
@media (min-width: 1100px) {
  .gallery { grid-template-columns: 220px minmax(0, 1fr); }
  .gallery-contents {
    position: sticky;
    top: calc(var(--gallery-bar, 0px) + var(--atbl-space-md));
    max-height: calc(100vh - var(--gallery-bar, 0px) - var(--atbl-space-xl));
    overflow-y: auto;
    overscroll-behavior: contain;
  }
}
@media (max-width: 1099px) {
  .gallery-contents > ol { display: flex; flex-wrap: wrap; gap: var(--atbl-space-xs); }
  .gallery-contents > ol > li > ol { display: none; }
  .gallery-contents > ol > li > a {
    padding: 4px 10px;
    border: 1px solid var(--atbl-border);
    border-radius: 999px;
  }
}
.gallery-contents {
  align-self: start;
  display: grid;
  gap: var(--atbl-space-sm);
  font-size: var(--atbl-type-meta-size);
}
.gallery-contents ol { margin: 0; padding: 0; list-style: none; }
.gallery-contents a {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--atbl-space-xs);
  min-height: 24px;
  padding: 2px 6px;
  border-radius: var(--atbl-radius-sm, 4px);
  color: var(--atbl-muted);
  text-decoration: none;
}
.gallery-contents a:hover { background: var(--atbl-subtle); color: var(--atbl-text); }
.gallery-contents a.gallery-contents-section {
  margin-top: var(--atbl-space-sm);
  color: var(--atbl-text);
  font-weight: var(--atbl-type-label-weight);
}
.gallery-contents a[aria-current] { background: var(--atbl-subtle); }
.gallery-contents code {
  flex: none;
  line-height: 1;
  color: var(--atbl-muted);
  font-size: 11px;
  opacity: 0.8;
}
.gallery-contents p { margin: 0; color: var(--atbl-muted); }
.gallery-search {
  min-height: 32px;
  padding: 0 var(--atbl-space-sm);
  border: 1px solid var(--atbl-border);
  border-radius: var(--atbl-radius-md, 6px);
  background: var(--atbl-surface);
  color: var(--atbl-text);
  font: inherit;
}
.gallery-sections { display: grid; gap: var(--atbl-space-xl); min-width: 0; }
.gallery-section, .gallery-example {
  scroll-margin-top: calc(var(--gallery-bar, 0px) + var(--atbl-space-md));
}
.gallery-section { display: grid; gap: var(--atbl-space-sm); }
.gallery-section-description { margin: 0; color: var(--atbl-muted); }
.gallery-component {
  margin-right: var(--atbl-space-xs);
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--atbl-subtle);
  color: var(--atbl-text);
  font-size: 0.92em;
}
.gallery-command-menu {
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
.gallery-command-menu input {
  min-height: 32px;
  padding: 0 8px;
  border: 0;
  border-bottom: 1px solid var(--atbl-border);
  background: transparent;
  color: var(--atbl-text);
  font: inherit;
  outline: none;
}
.gallery-command-menu ul { margin: 0; padding: 0; list-style: none; }
.gallery-command-menu button {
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
.gallery-command-menu button:hover,
.gallery-command-menu button:focus-visible { background: var(--atbl-subtle); }
.gallery-command-menu button[data-destructive] { color: var(--atbl-danger); }
.gallery-command-menu kbd { color: var(--atbl-muted); font: inherit; }
`;
