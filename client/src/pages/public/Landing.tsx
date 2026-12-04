import { ArrowRight, CheckCircle2, CircleSlash, GraduationCap, Store } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { MatchScore } from '../../components/jobs/MatchScore';
import { EMPLOYER_FEATURES, FEATURES, FeatureGrid, SectionHeading, Steps, WEIGHTS } from '../../components/landing/Sections';
import { ContactForm } from './Contact';

function HeroIllustration() {
  // Purely illustrative UI preview (not real data).
  return (
    <div className="relative mx-auto mb-20 mt-12 w-full max-w-md" aria-hidden>
      <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-accent-200/60 via-brand-100 to-transparent blur-2xl" />
      <div className="rounded-3xl border border-white/60 bg-white p-5 shadow-pop">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Example match</p>
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">Fits your schedule</span>
        </div>
        <div className="mt-4 flex items-center gap-4">
          <MatchScore score={86} size={76} />
          <div>
            <p className="font-display text-lg font-semibold text-brand-900">Weekend Barista</p>
            <p className="text-sm text-slate-500">Café · 2.4 km away</p>
          </div>
        </div>
        <div className="mt-5 space-y-2.5">
          {[
            ['Skills', 90],
            ['Availability', 100],
            ['Location', 84],
            ['Pay', 70],
          ].map(([l, v]) => (
            <div key={l} className="text-xs">
              <div className="mb-1 flex justify-between text-slate-600">
                <span>{l}</span>
                <span>{v}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-brand-100">
                <div className="h-full rounded-full bg-brand-600" style={{ width: `${v}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="absolute -bottom-20 -left-8 hidden w-60 rounded-2xl border border-slate-100 bg-white p-4 shadow-pop sm:block">
        <p className="text-xs font-semibold text-slate-500">Saturday</p>
        <div className="mt-2 space-y-1.5 text-xs">
          <div className="rounded-md border-l-4 border-event-class bg-event-class/10 px-2 py-1">Class · Data Structures 9–11</div>
          <div className="rounded-md border-l-4 border-event-shift bg-event-shift/15 px-2 py-1">Shift · Café 12–5 PM</div>
        </div>
      </div>
      <div className="absolute -right-6 -top-14 hidden rounded-2xl bg-brand-900 px-4 py-3 text-xs text-white shadow-pop sm:block">
        <p className="flex items-center gap-1.5">
          <CircleSlash className="size-3.5 text-accent-400" /> 3 shifts hidden
        </p>
        <p className="text-brand-300">They clash with your lab</p>
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-b from-white to-surface">
        <div className="container-page grid items-center gap-16 py-16 lg:grid-cols-2 lg:py-24">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-accent-100 px-3 py-1 text-xs font-semibold text-accent-700">AI-assisted part-time job matching</p>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight sm:text-5xl lg:text-6xl">
              Part-time work that <span className="text-brand-600">fits around</span> your classes.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-slate-600">
              GigSync reads your résumé and timetable, then recommends jobs and shifts you can actually work — with a clear score explaining every match.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button to="/register?role=student" variant="primary" size="lg" icon={<GraduationCap className="size-5" />}>
                I'm a student
              </Button>
              <Button to="/register?role=employer" variant="outline" size="lg" icon={<Store className="size-5" />}>
                I'm hiring
              </Button>
            </div>
            <ul className="mt-8 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
              {['No clashes with mandatory classes', 'Explainable 0–100 match score', 'Works without paid map services', 'Free for students'].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-600" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <HeroIllustration />
        </div>
      </section>

      <section className="container-page py-20">
        <SectionHeading eyebrow="How it works" title="From timetable to first shift in four steps" />
        <div className="mt-12">
          <Steps />
        </div>
      </section>

      <section className="bg-white py-20">
        <div className="container-page">
          <SectionHeading eyebrow="For students" title="Built around a student's week" text="Everything you need to find, compare and keep track of part-time work while you study." />
          <div className="mt-12">
            <FeatureGrid items={FEATURES} />
          </div>
        </div>
      </section>

      <section className="container-page py-20">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <SectionHeading center={false} eyebrow="Transparent scoring" title="Every score comes with its reasons" text="The match score is a weighted sum of five factors. Weights are configurable by the platform and shown on every recommendation." />
            <p className="mt-4 text-sm text-slate-500">
              The engine is rule-based with TF-IDF text similarity — it is not a trained machine-learning model, and we say so.
            </p>
          </div>
          <div className="rounded-3xl bg-white p-6 shadow-card">
            <p className="text-sm font-semibold text-slate-700">Default factor weights</p>
            <ul className="mt-4 space-y-3">
              {WEIGHTS.map((w) => (
                <li key={w.label}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="text-slate-700">{w.label}</span>
                    <span className="font-medium tabular-nums text-slate-800">{w.value}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-brand-100">
                    <div className="h-full rounded-full bg-brand-600" style={{ width: `${(w.value / 35) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="bg-brand-900 py-20 text-white">
        <div className="container-page">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-wider text-accent-400">For employers</p>
            <h2 className="mt-2 text-3xl font-bold text-white sm:text-4xl">Fill shifts with students who can actually make them</h2>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {EMPLOYER_FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl bg-white/5 p-6 ring-1 ring-white/10">
                <Icon className="size-6 text-accent-400" aria-hidden />
                <h3 className="mt-4 text-lg font-semibold text-white">{title}</h3>
                <p className="mt-2 text-sm text-brand-200">{text}</p>
              </div>
            ))}
          </div>
          <Button to="/register?role=employer" variant="accent" size="lg" className="mt-10" icon={<ArrowRight className="size-5" />}>
            Post your first job
          </Button>
        </div>
      </section>

      <section className="container-page py-20" id="contact">
        <div className="grid gap-12 lg:grid-cols-2">
          <SectionHeading center={false} eyebrow="Contact" title="Questions? Talk to us." text="Tell us about your college or business and we'll get back to you." />
          <ContactForm />
        </div>
      </section>
    </>
  );
}
