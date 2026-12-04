import { useEffect, useRef, useState } from 'react';
import { Table2, BarChart3 } from 'lucide-react';
import { dateLabel, hoursLabel, money } from '../../utils/format';

interface Week {
  weekStart: string;
  hours: number;
  earnings: number;
}

/**
 * Single-series column chart of estimated weekly earnings.
 * One series -> no legend (the title names it). Thin columns with a rounded
 * data end, square baseline, hairline grid, hover/focus tooltip per column and
 * a table view for exact numbers.
 */
export function EarningsChart({ weeks, currency, currentWeek }: { weeks: Week[]; currency: string; currentWeek?: string }) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const [active, setActive] = useState<number | null>(null);
  // Draw at the container's real pixel width so axis text keeps its size.
  const wrapRef = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setW(Math.max(280, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [view]);

  const max = Math.max(...weeks.map((w) => w.earnings), 0);
  const niceMax = max <= 0 ? 1000 : niceCeil(max);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(niceMax * f));

  const H = 240;
  const pad = { top: 16, right: 12, bottom: 34, left: 64 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const slot = innerW / Math.max(weeks.length, 1);
  const barW = Math.min(24, slot * 0.5);
  const y = (v: number) => pad.top + innerH - (v / niceMax) * innerH;
  const maxIndex = weeks.findIndex((w) => w.earnings === max && max > 0);

  return (
    <div>
      <div className="mb-3 flex justify-end">
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
          <button type="button" aria-pressed={view === 'chart'} onClick={() => setView('chart')} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${view === 'chart' ? 'bg-white shadow-sm' : 'text-slate-600'}`}>
            <BarChart3 className="size-3.5" /> Chart
          </button>
          <button type="button" aria-pressed={view === 'table'} onClick={() => setView('table')} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${view === 'table' ? 'bg-white shadow-sm' : 'text-slate-600'}`}>
            <Table2 className="size-3.5" /> Table
          </button>
        </div>
      </div>

      {view === 'table' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 font-medium">Week starting</th>
                <th className="py-2 text-right font-medium">Hours</th>
                <th className="py-2 text-right font-medium">Estimated earnings</th>
              </tr>
            </thead>
            <tbody>
              {weeks.map((w) => (
                <tr key={w.weekStart} className="border-b border-slate-50">
                  <td className="py-2">
                    {dateLabel(w.weekStart, { day: 'numeric', month: 'short', year: 'numeric' })}
                    {w.weekStart === currentWeek && <span className="ml-2 text-xs text-slate-500">(this week)</span>}
                  </td>
                  <td className="py-2 text-right tabular-nums">{hoursLabel(w.hours)}</td>
                  <td className="py-2 text-right font-medium tabular-nums">{money(w.earnings, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative" ref={wrapRef}>
          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label="Estimated weekly earnings for the next weeks">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.left} x2={W - pad.right} y1={y(t)} y2={y(t)} className="stroke-slate-200" strokeWidth={t === 0 ? 1 : 0.75} />
                <text x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-slate-500 text-[11px] tabular-nums">
                  {money(t, currency)}
                </text>
              </g>
            ))}
            {weeks.map((w, i) => {
              const cx = pad.left + slot * i + slot / 2;
              const h = Math.max(0, (w.earnings / niceMax) * innerH);
              const top = pad.top + innerH - h;
              const r = Math.min(4, h);
              const x0 = cx - barW / 2;
              const isCurrent = w.weekStart === currentWeek;
              return (
                <g key={w.weekStart}>
                  {h > 0 && (
                    <path
                      d={`M${x0},${pad.top + innerH} L${x0},${top + r} Q${x0},${top} ${x0 + r},${top} L${x0 + barW - r},${top} Q${x0 + barW},${top} ${x0 + barW},${top + r} L${x0 + barW},${pad.top + innerH} Z`}
                      className={active === i ? 'fill-brand-800' : 'fill-brand-600'}
                    />
                  )}
                  {(i === maxIndex || isCurrent) && h > 0 && (
                    <text x={cx} y={top - 6} textAnchor="middle" className="fill-slate-700 text-[11px] font-medium tabular-nums">
                      {money(w.earnings, currency)}
                    </text>
                  )}
                  {/* On narrow screens only every other week is labelled, so labels never collide. */}
                  {(slot >= 52 || i % 2 === 0 || isCurrent) && (
                    <text x={cx} y={H - pad.bottom + 16} textAnchor="middle" className={`text-[11px] ${isCurrent ? 'fill-slate-900 font-semibold' : 'fill-slate-500'}`}>
                      {isCurrent ? 'This week' : dateLabel(w.weekStart)}
                    </text>
                  )}
                  {/* Hit target larger than the mark */}
                  <rect
                    x={pad.left + slot * i}
                    y={pad.top}
                    width={slot}
                    height={innerH}
                    fill="transparent"
                    tabIndex={0}
                    role="img"
                    aria-label={`Week of ${dateLabel(w.weekStart)}: ${hoursLabel(w.hours)}, ${money(w.earnings, currency)}`}
                    onMouseEnter={() => setActive(i)}
                    onMouseLeave={() => setActive(null)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    className="outline-none"
                  />
                </g>
              );
            })}
          </svg>
          {active !== null && weeks[active] && (
            <div
              className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-slate-100 bg-white px-3 py-2 text-xs shadow-pop"
              style={{ left: `${((pad.left + slot * active + slot / 2) / W) * 100}%` }}
              role="status"
            >
              <p className="font-medium text-slate-800">Week of {dateLabel(weeks[active].weekStart, { day: 'numeric', month: 'short' })}</p>
              <p className="text-slate-600">
                {hoursLabel(weeks[active].hours)} · <span className="font-semibold text-slate-900">{money(weeks[active].earnings, currency)}</span>
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function niceCeil(v: number): number {
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}
