import { useMemo } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { CalendarEvent } from '../../types';
import { DAYS_SHORT } from '../../utils/constants';
import { addDaysStr, dateLabel, time12, todayStr } from '../../utils/format';

/**
 * Weekly calendar. Identity colours (validated for colour-blind separation):
 * classes/labs blue, work shifts orange, exams green. Every block also prints
 * its type in text, so colour is never the only cue.
 */
const KIND_STYLE: Record<string, { label: string; className: string; swatch: string }> = {
  class: { label: 'Class', className: 'bg-event-class/12 border-event-class text-slate-800', swatch: 'bg-event-class' },
  lab: { label: 'Lab', className: 'bg-event-class/12 border-event-class text-slate-800', swatch: 'bg-event-class' },
  exam: { label: 'Exam', className: 'bg-event-exam/15 border-event-exam text-slate-800', swatch: 'bg-event-exam' },
  other: { label: 'Academic', className: 'bg-slate-100 border-slate-400 text-slate-800', swatch: 'bg-slate-400' },
  shift: { label: 'Work shift', className: 'bg-event-shift/15 border-event-shift text-slate-800', swatch: 'bg-event-shift' },
  available: { label: 'Available', className: 'border-dashed border-emerald-400 bg-emerald-50/60 text-emerald-900', swatch: 'border border-dashed border-emerald-500 bg-emerald-50' },
  unavailable: { label: 'Unavailable', className: 'hatch border-slate-300 text-slate-600', swatch: 'hatch border border-slate-300' },
};

const styleFor = (e: CalendarEvent) => KIND_STYLE[e.kind] || KIND_STYLE.other;
const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

interface Props {
  weekStart: string;
  events: CalendarEvent[];
  onSelect?: (e: CalendarEvent) => void;
}

export function CalendarLegend() {
  const keys = ['class', 'exam', 'shift', 'available', 'unavailable'];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600" aria-label="Calendar legend">
      {keys.map((k) => (
        <li key={k} className="inline-flex items-center gap-1.5">
          <span className={`inline-block size-3 rounded ${KIND_STYLE[k].swatch}`} aria-hidden />
          {KIND_STYLE[k].label}
        </li>
      ))}
      <li className="inline-flex items-center gap-1.5">
        <AlertTriangle className="size-3.5 text-rose-600" aria-hidden /> Conflict
      </li>
    </ul>
  );
}

export function WeekCalendar({ weekStart, events, onSelect }: Props) {
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDaysStr(weekStart, i)), [weekStart]);
  const today = todayStr();

  // Visible hour range adapts to the events (at least 8:00–20:00).
  const [startHour, endHour] = useMemo(() => {
    let lo = 8 * 60;
    let hi = 20 * 60;
    events.forEach((e) => {
      const s = toMin(e.startTime);
      const en = e.endTime === '00:00' ? 24 * 60 : toMin(e.endTime);
      lo = Math.min(lo, s);
      hi = Math.max(hi, en > s ? en : 24 * 60);
    });
    return [Math.floor(lo / 60), Math.min(24, Math.ceil(hi / 60))];
  }, [events]);

  const hourHeight = 44;
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
  const totalHeight = hours.length * hourHeight;

  const position = (e: CalendarEvent) => {
    const s = toMin(e.startTime);
    let en = e.endTime === '00:00' ? 24 * 60 : toMin(e.endTime);
    if (en <= s) en = 24 * 60;
    const top = ((s - startHour * 60) / 60) * hourHeight;
    const height = Math.max(((en - s) / 60) * hourHeight, 22);
    return { top, height };
  };

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white">
      <div className="min-w-[760px]">
        <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-slate-100">
          <div />
          {days.map((d) => {
            const [y, m, day] = d.split('-').map(Number);
            const dow = new Date(y, m - 1, day).getDay();
            const isToday = d === today;
            return (
              <div key={d} className={`px-2 py-2.5 text-center ${isToday ? 'bg-brand-50' : ''}`}>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{DAYS_SHORT[dow]}</p>
                <p className={`text-sm font-semibold ${isToday ? 'text-brand-700' : 'text-slate-800'}`}>{dateLabel(d)}</p>
              </div>
            );
          })}
        </div>
        <div className="relative grid grid-cols-[56px_repeat(7,1fr)]" style={{ height: totalHeight }}>
          <div className="relative">
            {hours.map((h, i) => (
              <span key={h} className="absolute right-2 -translate-y-1/2 text-[11px] text-slate-400" style={{ top: i * hourHeight }}>
                {i === 0 ? '' : time12(`${String(h).padStart(2, '0')}:00`)}
              </span>
            ))}
          </div>
          {days.map((d) => {
            const dayEvents = events.filter((e) => e.date === d);
            // Availability renders as a background band, commitments on top.
            const background = dayEvents.filter((e) => e.source === 'availability');
            const foreground = dayEvents.filter((e) => e.source !== 'availability');
            return (
              <div key={d} className={`relative border-l border-slate-100 ${d === today ? 'bg-brand-50/40' : ''}`}>
                {hours.map((h, i) => (
                  <div key={h} className="absolute inset-x-0 border-t border-slate-100" style={{ top: i * hourHeight }} />
                ))}
                {background.map((e) => {
                  const { top, height } = position(e);
                  return (
                    <div key={e.id + e.date} className={`absolute inset-x-0.5 rounded-md border ${styleFor(e).className}`} style={{ top, height }} title={`${styleFor(e).label} ${time12(e.startTime)}–${time12(e.endTime)}`}>
                      <span className="block truncate px-1.5 pt-0.5 text-[10px] font-medium">{styleFor(e).label}</span>
                    </div>
                  );
                })}
                {foreground.map((e, idx) => {
                  const { top, height } = position(e);
                  const st = styleFor(e);
                  const key = `${e.id}-${e.date}-${idx}`;
                  // Overlapping blocks (a conflict) are offset so both remain visible.
                  const overlaps = foreground.filter((o) => o !== e && toMin(o.startTime) < toMin(e.endTime) && toMin(e.startTime) < toMin(o.endTime));
                  const offset = overlaps.length && foreground.indexOf(e) > foreground.indexOf(overlaps[0]) ? 'left-[38%]' : 'left-1';
                  return (
                    <button
                      type="button"
                      key={key}
                      onClick={() => onSelect?.(e)}
                      title={`${e.conflict ? 'Conflict: ' : ''}${st.label}: ${e.title}, ${time12(e.startTime)}–${time12(e.endTime)}${e.location ? ` · ${e.location}` : ''}${e.companyName ? ` · ${e.companyName}` : ''}`}
                      className={`absolute right-1 ${offset} overflow-hidden rounded-md border-l-4 px-1.5 py-1 text-left shadow-sm ring-2 ring-white transition hover:z-20 focus:z-20 ${st.className} ${e.conflict ? 'outline outline-2 outline-rose-500' : ''}`}
                      style={{ top, height }}
                    >
                      <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                        {e.conflict && <AlertTriangle className="size-3 text-rose-600" aria-label="Conflict" />}
                        {e.conflict ? 'Conflict' : st.label}
                      </span>
                      <span className="block truncate text-xs font-semibold">{e.title}</span>
                      {height > 40 && (
                        <span className="block truncate text-[11px] text-slate-600">
                          {time12(e.startTime)}–{time12(e.endTime)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
