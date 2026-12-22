export type AxisTitlesProps = {
  side: 'top' | 'bottom';
  start: string | undefined;
  end?: string;
};

/** What the axes on one side of the plot measure. */
export function AxisTitles({ side, start, end }: AxisTitlesProps) {
  if (start === undefined && end === undefined) return null;
  return (
    <div className="altertable-chart-axis-titles" data-side={side}>
      <span>{start}</span>
      {end !== undefined && <span>{end}</span>}
    </div>
  );
}
