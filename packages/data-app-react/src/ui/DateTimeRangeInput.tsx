import {
  Fragment,
  useLayoutEffect,
  useRef,
  type ComponentProps,
  type ComponentRef,
  type RefObject,
} from 'react';

import {
  getDateTimeRangeEndpoints,
  type DateTimeInputFormat,
} from './date-time-range-input.ts';

type DateTimeRangeInputProps = Omit<
  ComponentProps<'input'>,
  'ref' | 'value'
> & {
  inputRef: RefObject<ComponentRef<'input'> | null>;
  value: string;
  /** How the text writes dates; omit while it is not editable. */
  format?: DateTimeInputFormat;
  /** A press selected one part of a date, such as its day. */
  onSelectPart: (part: { value: string; start: number; end: number }) => void;
};

/** A native input over a soft box for each date. The layer below repeats the text, so
 * typing, the caret, and accessibility stay the input's. */
export function DateTimeRangeInput({
  inputRef,
  value,
  format,
  onSelectPart,
  ...props
}: DateTimeRangeInputProps) {
  const layer = useRef<ComponentRef<'span'>>(null);
  // The text and the width both decide what is hidden.
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const observer = new ResizeObserver(() => alignLayer(input, layer.current));
    alignLayer(input, layer.current);
    observer.observe(input);
    return () => observer.disconnect();
  }, [inputRef, value]);

  const dates = format ? getDateTimeRangeEndpoints(value, format) : [];
  return (
    <div
      className="altertable-gradient-scroll altertable-datetime-text"
      data-axis="horizontal"
    >
      <span ref={layer} data-atbl-control="text" aria-hidden="true">
        {dates.map((date, index) => (
          <Fragment key={index}>
            {value.slice(dates[index - 1]?.end ?? 0, date.start)}
            <span>
              {date.segments.map(({ start, end }, part) => (
                <Fragment key={start}>
                  {value.slice(
                    date.segments[part - 1]?.end ?? date.start,
                    start
                  )}
                  <span data-start={start} data-end={end}>
                    {value.slice(start, end)}
                  </span>
                </Fragment>
              ))}
              {value.slice(date.segments.at(-1)?.end ?? date.end, date.end)}
            </span>
          </Fragment>
        ))}
      </span>
      <input
        {...props}
        ref={inputRef}
        value={value}
        onScroll={event => alignLayer(event.currentTarget, layer.current)}
        onSelect={event => revealSelection(event.currentTarget, layer.current)}
        onMouseDown={event => {
          const input = event.currentTarget;
          // The first press selects everything, to type a new range. Later ones
          // select the part of a date under the pointer.
          if (
            document.activeElement !== input ||
            event.button !== 0 ||
            event.shiftKey
          )
            return;
          const element = findPart(layer.current, element => {
            const { left, right } = element.getBoundingClientRect();
            return event.clientX >= left && event.clientX <= right;
          });
          if (!element) return;
          const part = {
            start: Number(element.dataset.start),
            end: Number(element.dataset.end),
          };
          event.preventDefault();
          input.setSelectionRange(part.start, part.end);
          onSelectPart({ value, ...part });
        }}
      />
    </div>
  );
}

type TextLayer = ComponentRef<'span'> | null;

/** Scroll the boxes with the text, and fade an edge only while text hides past it. */
function alignLayer(input: ComponentRef<'input'>, layer: TextLayer) {
  if (!layer) return;
  layer.style.translate = `${-input.scrollLeft}px`;
  // Right-to-left text counts left from zero.
  const position = Math.abs(input.scrollLeft);
  const text = layer.parentElement;
  text?.toggleAttribute('data-fade-start', position > 0);
  text?.toggleAttribute(
    'data-fade-end',
    position + input.clientWidth < input.scrollWidth - 1
  );
}

/** Clears the fade at an edge, which is 1.5rem wide. */
const FADE_WIDTH = 24;

/** The browser stops at the edge, where the text fades out. */
function revealSelection(input: ComponentRef<'input'>, layer: TextLayer) {
  const part = findPart(
    layer,
    ({ dataset }) =>
      Number(dataset.start) === input.selectionStart &&
      Number(dataset.end) === input.selectionEnd
  );
  if (!part) return;
  const box = part.getBoundingClientRect();
  const view = input.getBoundingClientRect();
  const hiddenLeft = view.left + FADE_WIDTH - box.left;
  const hiddenRight = box.right + FADE_WIDTH - view.right;
  if (hiddenRight > 0) input.scrollLeft += hiddenRight;
  else if (hiddenLeft > 0) input.scrollLeft -= hiddenLeft;
}

function findPart(
  layer: TextLayer,
  matches: (element: HTMLElement) => boolean
) {
  return [...(layer?.querySelectorAll<HTMLElement>('[data-start]') ?? [])].find(
    matches
  );
}
