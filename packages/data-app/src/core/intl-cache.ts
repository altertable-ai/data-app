// Creating an Intl formatter costs far more than formatting with it, and charts
// and tables format thousands of values with a handful of option sets.
const MAX_FORMATTERS = 100;

function cached<Format>(
  cache: Map<string, Format>,
  create: (locale: string | undefined, options: object) => Format
) {
  return (locale: string | undefined, options: object = {}): Format => {
    const key = `${locale} ${JSON.stringify(options)}`;
    let format = cache.get(key);
    if (!format) {
      if (cache.size >= MAX_FORMATTERS) cache.clear();
      format = create(locale, options);
      cache.set(key, format);
    }
    return format;
  };
}

/** A shared `Intl.NumberFormat`; throws like the constructor for invalid options. */
export const numberFormat: (
  locale: string | undefined,
  options?: Intl.NumberFormatOptions
) => Intl.NumberFormat = cached(
  new Map(),
  (locale, options) => new Intl.NumberFormat(locale, options)
);

/** A shared `Intl.RelativeTimeFormat`; throws like the constructor for invalid options. */
export const relativeTimeFormat: (
  locale: string | undefined,
  options?: Intl.RelativeTimeFormatOptions
) => Intl.RelativeTimeFormat = cached(
  new Map(),
  (locale, options) => new Intl.RelativeTimeFormat(locale, options)
);

/** A shared `Intl.DateTimeFormat`; throws like the constructor for invalid options. */
export const dateTimeFormat: (
  locale: string | undefined,
  options?: Intl.DateTimeFormatOptions
) => Intl.DateTimeFormat = cached(
  new Map(),
  (locale, options) => new Intl.DateTimeFormat(locale, options)
);
