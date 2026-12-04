import type { JobSummary, TimeBlock } from '../types';
import { DAYS_SHORT } from './constants';

const CURRENCY = import.meta.env.VITE_CURRENCY || 'INR';
const LOCALE = import.meta.env.VITE_LOCALE || 'en-IN';

export function money(value: number | null | undefined, currency = CURRENCY): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '–';
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency,
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

export function compactNumber(value: number): string {
  return new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

export function pay(job: Pick<JobSummary, 'payType' | 'hourlyWage' | 'monthlySalary' | 'currency'>): string {
  if (job.payType === 'monthly') return `${money(job.monthlySalary, job.currency)}/month`;
  return `${money(job.hourlyWage, job.currency)}/hour`;
}

/** "18:30" -> "6:30 PM" */
export function time12(hhmm?: string): string {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 || 12;
  return m === 0 ? `${hour} ${suffix}` : `${hour}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function timeRange(start: string, end: string): string {
  return `${time12(start)} – ${time12(end)}${end <= start ? ' (+1 day)' : ''}`;
}

export function dateLabel(date?: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }): string {
  if (!date) return '';
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(LOCALE, opts);
}

export function dateTimeLabel(iso?: string): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString(LOCALE, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export function relativeTime(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} d ago`;
  return dateLabel(iso.slice(0, 10));
}

/** Human description of a weekly / one-off time block. */
export function describeBlock(b: TimeBlock): string {
  if (b.recurrence === 'weekly') {
    const days = [...(b.daysOfWeek || [])].sort((a, c) => ((a + 6) % 7) - ((c + 6) % 7));
    const dayText =
      days.length === 7
        ? 'Every day'
        : days.join(',') === '1,2,3,4,5'
          ? 'Mon–Fri'
          : days.join(',') === '6,0'
            ? 'Weekends'
            : days.map((d) => DAYS_SHORT[d]).join(', ');
    return `${dayText} · ${timeRange(b.startTime, b.endTime)}`;
  }
  const range = b.endDate && b.endDate !== b.date ? `${dateLabel(b.date)} – ${dateLabel(b.endDate)}` : dateLabel(b.date, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${range} · ${timeRange(b.startTime, b.endTime)}`;
}

export function hoursLabel(h: number): string {
  const rounded = Math.round(h * 10) / 10;
  return `${rounded} h`;
}

export function travelLabel(minutes?: number | null, km?: number | null): string {
  if (km === null || km === undefined) return '';
  const t = minutes ? ` · ~${minutes} min` : '';
  return `${km.toFixed(1)} km${t}`;
}

export function experienceLabel(months: number): string {
  if (!months) return 'No experience yet';
  if (months < 12) return `${months} month${months === 1 ? '' : 's'}`;
  const y = Math.floor(months / 12);
  const m = months % 12;
  return `${y} yr${y === 1 ? '' : 's'}${m ? ` ${m} mo` : ''}`;
}

/** Local "YYYY-MM-DD" for today (avoids UTC shifting). */
export function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDaysStr(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function mondayOf(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  return addDaysStr(date, dow === 0 ? -6 : 1 - dow);
}

export function initials(name?: string): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function titleCase(s: string): string {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}
