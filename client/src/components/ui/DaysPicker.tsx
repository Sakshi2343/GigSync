import { DAYS_SHORT, WEEK_ORDER } from '../../utils/constants';

export function DaysPicker({ value, onChange, error, label = 'Days' }: { value: number[]; onChange: (days: number[]) => void; error?: string; label?: string }) {
  const toggle = (d: number) => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d].sort());
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-slate-700">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {WEEK_ORDER.map((d) => {
          const active = value.includes(d);
          return (
            <button
              key={d}
              type="button"
              aria-pressed={active}
              onClick={() => toggle(d)}
              className={`h-9 w-12 rounded-lg text-xs font-semibold transition ${active ? 'bg-brand-700 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:border-brand-300'}`}
            >
              {DAYS_SHORT[d]}
            </button>
          );
        })}
      </div>
      {error && <p className="mt-1.5 text-xs font-medium text-rose-600">{error}</p>}
    </fieldset>
  );
}
