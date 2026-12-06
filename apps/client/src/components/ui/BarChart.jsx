import { cn } from '../../lib/cn.js';
import { useElementWidth } from '../../lib/useElementWidth.js';

/** Drawn at the container's real width, so text stays at its CSS size; this until measured. */
const FALLBACK_WIDTH = 600;
const HEIGHT = 240;
const LABEL_SPACE = 28;
const VALUE_SPACE = 24;
const GAP_RATIO = 0.3;
/** Bars never get wider than this many px, so a few months do not look like slabs. */
const MAX_BAR_WIDTH = 96;
/** Narrower slots would make value labels collide; values stay in the tooltips and table. */
const MIN_LABEL_SLOT = 96;

/**
 * Small hand-built SVG bar chart (DESIGN_SYSTEM 7): the highlighted bar (current
 * period) in accent text colour, the rest in the previous-period colour. A hidden
 * table carries the same numbers for screen readers.
 * @param {{ title: string, data: Array<{ key: string, label: string, value: number }>,
 *   highlightKey?: string, formatValue?: (value: number) => string,
 *   testId: string, className?: string }} props
 */
export function BarChart({ title, data, highlightKey, formatValue = String, testId, className }) {
  const [ref, width] = useElementWidth(FALLBACK_WIDTH);
  const max = Math.max(1, ...data.map((d) => d.value));
  const slot = width / Math.max(1, data.length);
  const barWidth = Math.min(MAX_BAR_WIDTH, slot * (1 - GAP_RATIO));
  const plotHeight = HEIGHT - LABEL_SPACE - VALUE_SPACE;
  const showValues = slot >= MIN_LABEL_SLOT;

  return (
    <figure ref={ref} className={cn('flex flex-col gap-2', className)} data-testid={testId}>
      <svg
        viewBox={`0 0 ${width} ${HEIGHT}`}
        width={width}
        height={HEIGHT}
        className="block max-w-full"
        aria-hidden="true"
        focusable="false"
      >
        <line
          x1="0"
          x2={width}
          y1={HEIGHT - LABEL_SPACE}
          y2={HEIGHT - LABEL_SPACE}
          className="stroke-hairline"
        />
        {data.map((d, i) => {
          const height = (d.value / max) * plotHeight;
          const x = i * slot + (slot - barWidth) / 2;
          const y = HEIGHT - LABEL_SPACE - height;
          const current = d.key === highlightKey;
          return (
            <g key={d.key} data-testid={`${testId}-bar-${d.key}`}>
              <title>{`${d.label}: ${formatValue(d.value)}`}</title>
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={height}
                className={current ? 'fill-accent-fg' : 'fill-chart-previous'}
              />
              {showValues && d.value > 0 && (
                <text
                  x={x + barWidth / 2}
                  y={y - 8}
                  textAnchor="middle"
                  className="fill-fg-muted text-xs tabular"
                >
                  {formatValue(d.value)}
                </text>
              )}
              <text
                x={i * slot + slot / 2}
                y={HEIGHT - 8}
                textAnchor="middle"
                className={cn('text-xs', current ? 'fill-fg font-semibold' : 'fill-fg-muted')}
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="sr-only">
        <table>
          <caption>{title}</caption>
          <tbody>
            {data.map((d) => (
              <tr key={d.key}>
                <th scope="row">{d.label}</th>
                <td>{formatValue(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}
