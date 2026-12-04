import type { ReactNode } from 'react';
import { CalendarCheck2, CheckCircle2 } from 'lucide-react';
import { Logo } from '../../components/layout/Logo';

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-brand-900 p-12 text-white lg:flex">
        <Logo light />
        <div className="relative z-10 max-w-md">
          <CalendarCheck2 className="size-10 text-accent-400" aria-hidden />
          <p className="mt-6 font-display text-3xl font-bold leading-snug text-white">Find shifts that never clash with your classes.</p>
          <ul className="mt-6 space-y-3 text-brand-200">
            {['Timetable-aware recommendations', 'Explainable match scores', 'Applications, offers and shifts in one place'].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <CheckCircle2 className="size-5 text-accent-400" /> {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="absolute -bottom-24 -right-24 size-96 rounded-full bg-brand-700/40 blur-3xl" aria-hidden />
        <p className="relative z-10 text-sm text-brand-400">GigSync — part-time work for students</p>
      </div>
      <div className="flex flex-col justify-center px-4 py-10 sm:px-8">
        <div className="mx-auto w-full max-w-md">
          <div className="lg:hidden">
            <Logo />
          </div>
          <h1 className="mt-8 text-3xl font-bold lg:mt-0">{title}</h1>
          <p className="mt-2 text-slate-600">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </div>
  );
}
