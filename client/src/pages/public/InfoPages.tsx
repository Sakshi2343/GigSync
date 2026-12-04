import { BrainCircuit, CalendarX2, FileText, MapPin, Scale, ShieldCheck } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { EMPLOYER_FEATURES, FEATURES, FeatureGrid, SectionHeading, Steps, WEIGHTS } from '../../components/landing/Sections';

function PageHero({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return (
    <section className="bg-gradient-to-b from-white to-surface py-16 sm:py-20">
      <div className="container-page">
        <SectionHeading eyebrow={eyebrow} title={title} text={text} />
      </div>
    </section>
  );
}

export function About() {
  return (
    <>
      <PageHero eyebrow="About GigSync" title="Helping students earn without missing class" text="Students juggle lectures, labs and exams. Most job boards ignore that. GigSync starts from the timetable." />
      <section className="container-page grid gap-10 pb-20 lg:grid-cols-3">
        {[
          { icon: CalendarX2, title: 'The problem', text: 'Part-time listings rarely say when the work actually happens. Students apply, get an offer, and then discover the shift clashes with a compulsory lab.' },
          { icon: BrainCircuit, title: 'Our approach', text: 'GigSync checks every shift against your mandatory classes and exams, then ranks what is left using skills, availability, distance, pay and experience.' },
          { icon: ShieldCheck, title: 'Our principles', text: 'Explain every score. Never invent résumé details. Keep student contact details private until they apply. Handle no payments or payroll.' },
        ].map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-2xl bg-white p-7 shadow-card">
            <Icon className="size-7 text-accent-600" aria-hidden />
            <h2 className="mt-4 text-xl font-semibold">{title}</h2>
            <p className="mt-2 text-slate-600">{text}</p>
          </div>
        ))}
      </section>
    </>
  );
}

export function HowItWorks() {
  return (
    <>
      <PageHero eyebrow="How it works" title="What happens behind a recommendation" text="A short, honest walkthrough of the matching engine." />
      <section className="container-page pb-12">
        <Steps />
      </section>
      <section className="container-page grid gap-6 pb-20 lg:grid-cols-2">
        {[
          { icon: FileText, title: '1. Résumé parsing', text: 'Text is extracted from your PDF with pypdf (scanned image-only PDFs are not supported). Sections such as Skills, Education and Experience are detected with rules, and skills are matched against a curated skills dictionary. You review and confirm everything before it is saved.' },
          { icon: CalendarX2, title: '2. Shift conflict check', text: 'Each shift is compared minute-by-minute with your mandatory classes, labs and exams (including overnight shifts and one-off exam dates). Clashing shifts are excluded. Optional classes only produce a warning.' },
          { icon: MapPin, title: '3. Distance', text: 'With a Google Maps key on the server, travel time comes from the Google Routes API. Without one, GigSync uses straight-line distance and an average city speed, and labels it as an estimate.' },
          { icon: Scale, title: '4. Weighted score', text: 'Five factor scores (0–1) are multiplied by their weights and added up to a 0–100 score. Skill similarity also uses TF-IDF cosine similarity between your profile and the job description.' },
        ].map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-2xl bg-white p-7 shadow-card">
            <Icon className="size-6 text-brand-600" aria-hidden />
            <h2 className="mt-3 text-lg font-semibold">{title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{text}</p>
          </div>
        ))}
        <div className="rounded-2xl bg-brand-900 p-7 text-white lg:col-span-2">
          <h2 className="text-lg font-semibold text-white">Default weights</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            {WEIGHTS.map((w) => (
              <span key={w.label} className="rounded-xl bg-white/10 px-4 py-2 text-sm">
                {w.label} <span className="font-semibold text-accent-300">{w.value}%</span>
              </span>
            ))}
          </div>
          <p className="mt-4 text-sm text-brand-200">These are hand-chosen starting values, not learned from data. They can be changed in the AI service configuration.</p>
        </div>
      </section>
    </>
  );
}

export function Features() {
  return (
    <>
      <PageHero eyebrow="Features" title="Everything in one place" text="Tools for students who need flexible work and for the employers who hire them." />
      <section className="container-page pb-16">
        <h2 className="mb-6 text-2xl font-bold">For students</h2>
        <FeatureGrid items={FEATURES} />
      </section>
      <section className="container-page pb-20">
        <h2 className="mb-6 text-2xl font-bold">For employers</h2>
        <FeatureGrid items={EMPLOYER_FEATURES} />
        <div className="mt-12 flex flex-wrap gap-3">
          <Button to="/register?role=student" size="lg">
            Join as a student
          </Button>
          <Button to="/register?role=employer" variant="outline" size="lg">
            Join as an employer
          </Button>
        </div>
      </section>
    </>
  );
}

export function NotFound() {
  return (
    <section className="container-page grid min-h-[60vh] place-items-center py-20 text-center">
      <div>
        <p className="font-display text-7xl font-extrabold text-brand-200">404</p>
        <h1 className="mt-4 text-2xl font-bold">Page not found</h1>
        <p className="mt-2 text-slate-600">The page you are looking for doesn't exist or has moved.</p>
        <Button to="/" className="mt-6">
          Back to home
        </Button>
      </div>
    </section>
  );
}
