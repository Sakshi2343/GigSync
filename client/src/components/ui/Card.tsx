import type { ReactNode } from 'react';

export function Card({ children, className = '', as: Tag = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'section' | 'article' }) {
  return <Tag className={`rounded-2xl border border-slate-100 bg-white shadow-card ${className}`}>{children}</Tag>;
}

export function CardHeader({ title, subtitle, action, icon }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
      <div className="flex items-start gap-3">
        {icon && <span className="mt-0.5 text-brand-500">{icon}</span>}
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

export type Tone = 'neutral' | 'brand' | 'accent' | 'success' | 'danger' | 'warning' | 'muted';

const TONES: Record<Tone, string> = {
  neutral: 'bg-slate-100 text-slate-700',
  brand: 'bg-brand-50 text-brand-700 ring-1 ring-brand-100',
  accent: 'bg-accent-100 text-accent-700',
  success: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100',
  danger: 'bg-rose-50 text-rose-700 ring-1 ring-rose-100',
  warning: 'bg-amber-50 text-amber-800 ring-1 ring-amber-100',
  muted: 'bg-slate-50 text-slate-500',
};

export function Badge({ children, tone = 'neutral', icon, className = '' }: { children: ReactNode; tone?: Tone; icon?: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[tone]} ${className}`}>
      {icon}
      {children}
    </span>
  );
}

/** Stat tile: label · value · optional hint. */
export function StatCard({ label, value, icon, hint, className = '' }: { label: string; value: ReactNode; icon?: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <Card className={`p-5 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        {icon && <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-600">{icon}</span>}
      </div>
      <p className="mt-2 font-display text-2xl font-semibold text-brand-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </Card>
  );
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-accent-600">{eyebrow}</p>}
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-slate-500 sm:text-base">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function SkillChip({ skill, tone = 'neutral' }: { skill: string; tone?: 'neutral' | 'match' | 'missing' | 'related' }) {
  const styles = {
    neutral: 'bg-slate-100 text-slate-700',
    match: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-100',
    missing: 'bg-white text-slate-600 ring-1 ring-slate-200 ring-inset',
    related: 'bg-amber-50 text-amber-800 ring-1 ring-amber-100',
  }[tone];
  return <span className={`inline-flex rounded-lg px-2 py-0.5 text-xs font-medium capitalize ${styles}`}>{skill}</span>;
}
