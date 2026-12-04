/** Circular 0–100 match score. Track is a lighter step of the same ramp as the fill. */
export function MatchScore({ score, size = 56, label = 'match' }: { score: number; size?: number; label?: string }) {
  const value = Math.max(0, Math.min(100, Math.round(score)));
  const stroke = size >= 72 ? 7 : 5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const tone = value >= 75 ? 'text-emerald-600' : value >= 50 ? 'text-brand-600' : 'text-accent-600';
  const track = value >= 75 ? 'text-emerald-100' : value >= 50 ? 'text-brand-100' : 'text-accent-100';
  return (
    <div className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }} role="img" aria-label={`${value} percent ${label}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className={`stroke-current ${track}`} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - value / 100)}
          className={`stroke-current ${tone} transition-[stroke-dashoffset] duration-700`}
        />
      </svg>
      <span className="absolute text-center leading-none">
        <span className={`block font-display font-bold text-brand-900 ${size >= 72 ? 'text-xl' : 'text-sm'}`}>{value}</span>
        {size >= 72 && <span className="text-[10px] font-medium uppercase tracking-wide text-slate-500">{label}</span>}
      </span>
    </div>
  );
}
