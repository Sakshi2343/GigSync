import type { TimeBlock } from '../../types';
import { Input } from '../ui/Form';
import { DaysPicker } from '../ui/DaysPicker';

/** Shared editor for any weekly / one-off time block (shifts, classes, availability). */
export function TimeBlockFields({
  value,
  onChange,
  errors = {},
  showValidity = true,
  allowRange = true,
}: {
  value: TimeBlock;
  onChange: (next: TimeBlock) => void;
  errors?: Record<string, string>;
  showValidity?: boolean;
  allowRange?: boolean;
}) {
  const set = (patch: Partial<TimeBlock>) => onChange({ ...value, ...patch });
  const overnight = value.startTime && value.endTime && value.endTime <= value.startTime;
  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-slate-700">Repeats</legend>
        <div className="inline-flex rounded-xl bg-slate-100 p-1">
          {(['weekly', 'once'] as const).map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={value.recurrence === r}
              onClick={() => set({ recurrence: r })}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium ${value.recurrence === r ? 'bg-white text-brand-900 shadow-sm' : 'text-slate-600'}`}
            >
              {r === 'weekly' ? 'Every week' : 'One-off'}
            </button>
          ))}
        </div>
      </fieldset>

      {value.recurrence === 'weekly' ? (
        <DaysPicker value={value.daysOfWeek || []} onChange={(daysOfWeek) => set({ daysOfWeek })} error={errors.daysOfWeek} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Date" type="date" required value={value.date || ''} onChange={(e) => set({ date: e.target.value })} error={errors.date} />
          {allowRange && (
            <Input label="Until (optional)" type="date" value={value.endDate || ''} min={value.date} onChange={(e) => set({ endDate: e.target.value })} error={errors.endDate} hint="For multi-day events like an exam week" />
          )}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Start time" type="time" required value={value.startTime} onChange={(e) => set({ startTime: e.target.value })} error={errors.startTime} />
        <Input
          label="End time"
          type="time"
          required
          value={value.endTime}
          onChange={(e) => set({ endTime: e.target.value })}
          error={errors.endTime}
          hint={overnight ? 'Ends the next day (overnight)' : undefined}
        />
      </div>

      {showValidity && value.recurrence === 'weekly' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="From (optional)" type="date" value={value.validFrom || ''} onChange={(e) => set({ validFrom: e.target.value })} error={errors.validFrom} hint="e.g. semester start" />
          <Input label="Until (optional)" type="date" value={value.validUntil || ''} min={value.validFrom} onChange={(e) => set({ validUntil: e.target.value })} error={errors.validUntil} hint="e.g. semester end" />
        </div>
      )}
    </div>
  );
}

export const emptyBlock = (): TimeBlock => ({ recurrence: 'weekly', daysOfWeek: [], startTime: '09:00', endTime: '12:00' });

/** Strip empty optional fields before sending to the API. */
export function cleanBlock<T extends TimeBlock>(b: T): T {
  const out = { ...b };
  if (out.recurrence === 'weekly') {
    delete out.date;
    delete out.endDate;
  } else {
    delete out.daysOfWeek;
    delete out.validFrom;
    delete out.validUntil;
  }
  (['date', 'endDate', 'validFrom', 'validUntil'] as const).forEach((k) => {
    if (!out[k]) delete out[k];
  });
  return out;
}
