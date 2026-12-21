import { Button } from '@altertable/data-app-react';
import { ChoicePicker, FilterBar, Sheet } from '@altertable/data-app-react/ui';
import {
  applyAppearance,
  type AppearanceOptions,
} from '@altertable/data-app/appearance';
import {
  createContext,
  use,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

/** Every display setting the gallery can switch, kept in the URL so a combination
 * can be shared, reloaded, or opened by an agent. */
const controls = {
  theme: ['light', 'dark', 'system'],
  baseColor: ['neutral', 'slate', 'warm'],
  cornerRadius: ['none', 'small', 'medium', 'large'],
  density: ['compact', 'comfortable', 'spacious'],
  elevation: ['flat', 'subtle', 'raised'],
  palette: ['default', 'colorblind', 'single'],
  // Data apps choose the cursor actions show through one token.
  cursor: ['pointer', 'default'],
  data: ['loading', 'empty', 'one', 'few', 'full'],
  width: ['360', '640', '1024', 'full'],
} as const;

type Control = keyof typeof controls;
type Variants = { [Name in Control]: (typeof controls)[Name][number] };

/** What a data app gets without setting anything; left out of the URL. */
const defaults: Variants = {
  theme: 'light',
  baseColor: 'neutral',
  cornerRadius: 'medium',
  density: 'comfortable',
  elevation: 'subtle',
  palette: 'default',
  cursor: 'pointer',
  data: 'full',
  width: 'full',
};

const labels: Record<Control, string> = {
  theme: 'Theme',
  baseColor: 'Base color',
  cornerRadius: 'Radius',
  density: 'Density',
  elevation: 'Elevation',
  palette: 'Palette',
  cursor: 'Action cursor',
  data: 'Data',
  width: 'Width',
};

const palettes: Record<Variants['palette'], AppearanceOptions['chartColors']> =
  {
    default: undefined,
    // Okabe–Ito, with gray for black so it reads on dark backgrounds.
    colorblind: [
      '#0072b2',
      '#e69f00',
      '#009e73',
      '#cc79a7',
      '#56b4e9',
      '#d55e00',
      '#f0e442',
      '#999999',
    ],
    single: ['#4f46e5'],
  };

function optionLabel(name: Control, option: string) {
  if (name === 'width') return option === 'full' ? 'Full' : `${option}px`;
  if (option === 'colorblind') return 'Colorblind-safe';
  if (name === 'data')
    return (
      {
        loading: 'Loading',
        empty: 'No rows',
        one: 'One row',
        few: 'Three rows',
      }[option] ?? 'All rows'
    );
  return option[0]!.toUpperCase() + option.slice(1);
}

function readVariants(): Variants {
  const params = new URLSearchParams(location.search);
  return Object.fromEntries(
    Object.entries(controls).map(([name, options]) => {
      const value = params.get(name);
      return [
        name,
        options.includes(value as never) ? value : defaults[name as Control],
      ];
    })
  ) as Variants;
}

const VariantsContext = createContext<Variants>(readVariants());

/** Rows as the Data control asks: all of them, a few, one, or none. */
export function useRows<Row>(rows: readonly Row[]): readonly Row[] {
  const { data } = use(VariantsContext);
  if (data === 'few') return rows.slice(0, 3);
  if (data === 'one') return rows.slice(0, 1);
  if (data === 'empty' || data === 'loading') return [];
  return rows;
}

type WithVariantsProps = { children: ReactNode };

/** Whether the Data control asks visualizations to show they are loading. */
export function useLoading() {
  return use(VariantsContext).data === 'loading';
}

/** The gallery with its controls above it. */
export function WithVariants({ children }: WithVariantsProps) {
  const [variants, setVariants] = useState(readVariants);
  useEffect(() => {
    const {
      palette,
      cursor,
      data: _data,
      width: _width,
      ...appearance
    } = variants;
    const root = document.documentElement.style;
    root.setProperty('--atbl-cursor-action', cursor);
    const clear = applyAppearance({
      ...appearance,
      chartColors: palettes[palette],
    });
    return () => {
      root.removeProperty('--atbl-cursor-action');
      clear();
    };
  }, [variants]);
  const narrow = useSyncExternalStore(
    onNarrowChange,
    () => narrowQuery.matches,
    () => false
  );
  const [sheetOpen, setSheetOpen] = useState(false);
  const changed = (Object.keys(controls) as Control[]).filter(
    name => variants[name] !== defaults[name]
  ).length;
  const pickers = (Object.keys(controls) as Control[]).map(name => (
    <ChoicePicker
      key={name}
      selectionMode="single"
      label={labels[name]}
      options={controls[name].map(option => ({
        id: option,
        label: optionLabel(name, option),
      }))}
      value={variants[name]}
      onChange={value => change(name, value)}
    />
  ));
  function change(name: Control, value: string) {
    const next = { ...variants, [name]: value };
    const params = new URLSearchParams(location.search);
    for (const [key, option] of Object.entries(next))
      if (option === defaults[key as Control]) params.delete(key);
      else params.set(key, option);
    const query = params.toString();
    history.replaceState(null, '', query ? `?${query}` : location.pathname);
    setVariants(next);
  }
  return (
    <VariantsContext value={variants}>
      {/* The SDK's own filter controls, so the gallery dogfoods them too. On a
          phone they move into the SDK's sheet, behind one button. */}
      {narrow ? (
        <div style={stickyBar}>
          <Button onClick={() => setSheetOpen(true)}>
            Display{changed ? ` · ${changed} changed` : ''}
          </Button>
          <Sheet
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            title="Display variants"
            description="Theme, density, palette, data, and width for every chart."
          >
            <FilterBar aria-label="Display variants">{pickers}</FilterBar>
          </Sheet>
        </div>
      ) : (
        <FilterBar aria-label="Display variants" style={stickyBar}>
          {pickers}
        </FilterBar>
      )}
      <div
        style={{
          maxWidth:
            variants.width === 'full' ? undefined : `${variants.width}px`,
        }}
      >
        {children}
      </div>
    </VariantsContext>
  );
}

const narrowQuery = matchMedia('(max-width: 640px)');
function onNarrowChange(notify: () => void) {
  narrowQuery.addEventListener('change', notify);
  return () => narrowQuery.removeEventListener('change', notify);
}

const stickyBar = {
  position: 'sticky',
  top: 0,
  zIndex: 1,
  marginBottom: 'var(--atbl-space-lg)',
  paddingBlock: 'var(--atbl-space-sm)',
  background: 'var(--atbl-background)',
} as const;
