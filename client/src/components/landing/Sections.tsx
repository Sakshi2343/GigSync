import type { ReactNode } from 'react';
import { BrainCircuit, CalendarCheck2, FileSearch, MapPinned, ShieldCheck, Users, Wallet, BellRing, Scale } from 'lucide-react';

export const FEATURES = [
  { icon: CalendarCheck2, title: 'Class-aware shift matching', text: 'Add your timetable once. Shifts that clash with mandatory classes or exams are filtered out before you ever see them.' },
  { icon: FileSearch, title: 'Resume parsing', text: 'Upload a PDF résumé. GigSync pulls out skills, education and experience for you to review — nothing is invented.' },
  { icon: BrainCircuit, title: 'Explainable match scores', text: 'Every recommendation shows a 0–100 score broken down into skills, availability, location, pay and experience.' },
  { icon: MapPinned, title: 'Distance & travel time', text: 'See how far each job is. Uses Google Maps when configured, otherwise a clearly labelled estimate.' },
  { icon: Wallet, title: 'Earnings estimates', text: 'See expected weekly and monthly earnings from the shifts you have accepted, and stay within your weekly hour limit.' },
  { icon: BellRing, title: 'Status updates', text: 'Get notified when you are shortlisted, receive an offer or when an employer changes a shift.' },
];

export const EMPLOYER_FEATURES = [
  { icon: Users, title: 'Ranked candidates', text: 'See students whose skills and availability fit your shifts, ranked by the same transparent score.' },
  { icon: CalendarCheck2, title: 'Multiple shifts per job', text: 'Post weekday, weekend or one-off event shifts, each with its own capacity.' },
  { icon: Scale, title: 'Fair, explainable ranking', text: 'Weights are public and the reasons for each score are shown — no black box.' },
  { icon: ShieldCheck, title: 'Privacy by default', text: 'Students control whether their profile is visible. Contact details are only shared after they apply.' },
];

export function SectionHeading({ eyebrow, title, text, center = true }: { eyebrow?: string; title: ReactNode; text?: ReactNode; center?: boolean }) {
  return (
    <div className={`max-w-2xl ${center ? 'mx-auto text-center' : ''}`}>
      {eyebrow && <p className="text-sm font-semibold uppercase tracking-wider text-accent-600">{eyebrow}</p>}
      <h2 className="mt-2 text-3xl font-bold sm:text-4xl">{title}</h2>
      {text && <p className="mt-4 text-base text-slate-600 sm:text-lg">{text}</p>}
    </div>
  );
}

export function FeatureGrid({ items }: { items: typeof FEATURES }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ icon: Icon, title, text }) => (
        <div key={title} className="rounded-2xl border border-slate-100 bg-white p-6 shadow-card">
          <span className="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand-700">
            <Icon className="size-5" aria-hidden />
          </span>
          <h3 className="mt-4 text-lg font-semibold">{title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{text}</p>
        </div>
      ))}
    </div>
  );
}

export const STEPS = [
  { title: 'Create your profile', text: 'Sign up as a student, upload your résumé and confirm the skills GigSync finds.' },
  { title: 'Add your timetable', text: 'Enter classes, labs and exams, plus the hours you are free to work each week.' },
  { title: 'Get matched', text: 'GigSync ranks open jobs by fit and hides shifts that clash with mandatory classes.' },
  { title: 'Apply & work', text: 'Pick the shifts you want, track your application and accept offers in one place.' },
];

export function Steps() {
  return (
    <ol className="grid gap-5 md:grid-cols-4">
      {STEPS.map((s, i) => (
        <li key={s.title} className="relative rounded-2xl bg-white p-6 shadow-card">
          <span className="font-display text-sm font-bold text-accent-600">Step {i + 1}</span>
          <h3 className="mt-2 text-lg font-semibold">{s.title}</h3>
          <p className="mt-2 text-sm text-slate-600">{s.text}</p>
        </li>
      ))}
    </ol>
  );
}

export const WEIGHTS = [
  { label: 'Skills', value: 35 },
  { label: 'Availability', value: 25 },
  { label: 'Location', value: 15 },
  { label: 'Pay', value: 15 },
  { label: 'Experience', value: 10 },
];
