import { AlertTriangle, CalendarClock, CheckCircle2, CircleSlash, Users } from 'lucide-react';
import type { Shift, ShiftCompatibility } from '../../types';
import { describeBlock, hoursLabel } from '../../utils/format';
import { Badge } from '../ui/Card';

const STATUS = {
  compatible: { label: 'Fits your schedule', tone: 'success' as const, icon: <CheckCircle2 className="size-3.5" /> },
  partial: { label: 'Fits, with exceptions', tone: 'warning' as const, icon: <AlertTriangle className="size-3.5" /> },
  conflict: { label: 'Clashes with your schedule', tone: 'danger' as const, icon: <CircleSlash className="size-3.5" /> },
  full: { label: 'Full', tone: 'muted' as const, icon: <Users className="size-3.5" /> },
};

interface Props {
  shifts: Shift[];
  compatibility?: ShiftCompatibility[];
  selectable?: boolean;
  selected?: string[];
  onToggle?: (id: string) => void;
  showAssigned?: boolean;
}

export function ShiftList({ shifts, compatibility = [], selectable, selected = [], onToggle, showAssigned }: Props) {
  if (!shifts.length) return <p className="text-sm text-slate-500">No shifts listed — the employer will agree times with you directly.</p>;
  const byId = new Map(compatibility.map((c) => [c.shiftId, c]));
  return (
    <ul className="space-y-2.5">
      {shifts.map((s) => {
        const compat = byId.get(s.id);
        const meta = compat ? STATUS[compat.status] : null;
        const disabled = selectable && (s.spotsLeft <= 0 || compat?.status === 'conflict');
        const isSelected = selected.includes(s.id);
        const body = (
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-slate-800">{s.title}</span>
              {meta && (
                <Badge tone={meta.tone} icon={meta.icon}>
                  {meta.label}
                </Badge>
              )}
              {!s.isActive && <Badge tone="muted">Paused</Badge>}
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
              <CalendarClock className="size-4 text-slate-400" aria-hidden />
              {describeBlock(s)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {hoursLabel(s.hoursPerOccurrence)} per shift · {hoursLabel(s.weeklyHours)} per week ·{' '}
              <span className={s.spotsLeft ? '' : 'font-medium text-rose-600'}>
                {s.spotsLeft} of {s.capacity} spot{s.capacity === 1 ? '' : 's'} left
              </span>
            </p>
            {compat && compat.reasons.length > 0 && compat.status !== 'compatible' && (
              <ul className="mt-1.5 space-y-0.5 text-xs text-slate-600">
                {compat.reasons.slice(0, 3).map((r, i) => (
                  <li key={i}>• {r}</li>
                ))}
              </ul>
            )}
            {compat && compat.warnings.length > 0 && (
              <ul className="mt-1 space-y-0.5 text-xs text-amber-700">
                {compat.warnings.slice(0, 2).map((w, i) => (
                  <li key={i}>• {w}</li>
                ))}
              </ul>
            )}
            {showAssigned && s.assignedStudents && s.assignedStudents.length > 0 && (
              <p className="mt-1.5 text-xs text-slate-600">
                <span className="font-medium">Assigned:</span> {s.assignedStudents.map((a) => a.name || 'Student').join(', ')}
              </p>
            )}
          </div>
        );
        if (!selectable) {
          return (
            <li key={s.id} className="flex gap-3 rounded-xl border border-slate-100 bg-white p-3.5">
              {body}
            </li>
          );
        }
        return (
          <li key={s.id}>
            <label
              className={`flex gap-3 rounded-xl border p-3.5 transition ${disabled ? 'cursor-not-allowed border-slate-100 bg-slate-50 opacity-70' : isSelected ? 'cursor-pointer border-brand-400 bg-brand-50/50 ring-1 ring-brand-200' : 'cursor-pointer border-slate-200 bg-white hover:border-brand-300'}`}
            >
              <input type="checkbox" className="mt-1 size-4 accent-brand-700" checked={isSelected} disabled={disabled} onChange={() => onToggle?.(s.id)} />
              {body}
            </label>
          </li>
        );
      })}
    </ul>
  );
}
