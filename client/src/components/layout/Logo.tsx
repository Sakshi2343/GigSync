import { Link } from 'react-router';

export function Logo({ to = '/', light = false }: { to?: string; light?: boolean }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2" aria-label="GigSync home">
      <span className="grid size-9 place-items-center rounded-xl bg-brand-900 shadow-sm">
        <svg viewBox="0 0 32 32" className="size-6" aria-hidden>
          <rect x="6" y="9" width="20" height="17" rx="4" fill="none" stroke="#F9B17A" strokeWidth="2.4" />
          <path d="M11 6v5M21 6v5" stroke="#F9B17A" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M11.5 18.5l3 3 6-6.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className={`font-display text-xl font-bold tracking-tight ${light ? 'text-white' : 'text-brand-900'}`}>
        Gig<span className="text-accent-500">Sync</span>
      </span>
    </Link>
  );
}
