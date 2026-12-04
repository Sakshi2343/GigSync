import { useEffect, useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { Plus, Save, Trash2 } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card, PageHeader } from '../../components/ui/Card';
import { ErrorState, Notice, PageLoader } from '../../components/ui/Feedback';
import { Checkbox, Input, Select, Textarea } from '../../components/ui/Form';
import { TagInput } from '../../components/ui/TagInput';
import { Tabs } from '../../components/ui/Tabs';
import { LocationPicker } from '../../components/location/LocationPicker';
import { useAuth } from '../../context/AuthContext';
import { useAsync } from '../../hooks/useAsync';
import { errorMessage, fieldErrors } from '../../services/api';
import { studentService } from '../../services/studentService';
import type { Education, Experience, LocationInput, Project, StudentProfileResponse } from '../../types';
import { EDUCATION_LEVELS, JOB_CATEGORIES } from '../../utils/constants';

type Tab = 'basics' | 'skills' | 'education' | 'experience' | 'preferences';

interface FormState {
  name: string;
  headline: string;
  bio: string;
  phone: string;
  college: string;
  skills: string[];
  certifications: string[];
  education: Education[];
  experience: Experience[];
  projects: Project[];
  preferredCategories: string[];
  preferredLocations: string[];
  location: LocationInput;
  maxTravelDistanceKm: string;
  expectedHourlyRate: string;
  expectedMonthlyEarnings: string;
  maxHoursPerWeek: string;
  visibleToEmployers: boolean;
}

const COMMON_SKILLS = ['communication', 'customer service', 'teamwork', 'ms excel', 'english', 'hindi', 'python', 'tutoring', 'sales', 'data entry'];

function toForm(r: StudentProfileResponse): FormState {
  const p = r.profile;
  const strip = <T extends { _id?: string }>(items: T[]) => items.map(({ _id, ...rest }) => rest as T);
  return {
    name: r.user.name,
    headline: p.headline || '',
    bio: p.bio || '',
    phone: p.phone || '',
    college: p.college || '',
    skills: p.skills || [],
    certifications: p.certifications || [],
    education: strip(p.education || []),
    experience: strip(p.experience || []),
    projects: strip(p.projects || []),
    preferredCategories: p.preferredCategories || [],
    preferredLocations: p.preferredLocations || [],
    location: { address: p.location?.address, city: p.location?.city, lat: p.coordinates?.lat, lng: p.coordinates?.lng },
    maxTravelDistanceKm: p.maxTravelDistanceKm?.toString() || '',
    expectedHourlyRate: p.expectedHourlyRate?.toString() || '',
    expectedMonthlyEarnings: p.expectedMonthlyEarnings?.toString() || '',
    maxHoursPerWeek: p.maxHoursPerWeek?.toString() || '',
    visibleToEmployers: p.visibleToEmployers,
  };
}

const num = (v: string) => (v.trim() === '' ? undefined : Number(v));

export default function StudentProfilePage() {
  const { data, error, loading, reload, setData } = useAsync(() => studentService.getProfile(), []);
  const { user, setUser } = useAuth();
  const [form, setForm] = useState<FormState | null>(null);
  const [tab, setTab] = useState<Tab>('basics');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (data) setForm(toForm(data));
  }, [data]);

  if (loading && !data) return <PageLoader />;
  if (error || !data || !form) return <ErrorState message={error || 'Could not load profile'} onRetry={reload} />;

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm({ ...form, [k]: v });

  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const body = {
        name: form.name,
        headline: form.headline,
        bio: form.bio,
        phone: form.phone,
        college: form.college,
        skills: form.skills,
        certifications: form.certifications,
        education: form.education.map((ed) => ({ ...ed, startYear: ed.startYear || undefined, endYear: ed.endYear || undefined })),
        experience: form.experience.map((ex) => ({ ...ex, endDate: ex.current ? undefined : ex.endDate || undefined, startDate: ex.startDate || undefined })),
        projects: form.projects,
        preferredCategories: form.preferredCategories,
        preferredLocations: form.preferredLocations,
        location: form.location,
        maxTravelDistanceKm: num(form.maxTravelDistanceKm),
        expectedHourlyRate: num(form.expectedHourlyRate),
        expectedMonthlyEarnings: num(form.expectedMonthlyEarnings),
        maxHoursPerWeek: num(form.maxHoursPerWeek),
        visibleToEmployers: form.visibleToEmployers,
      };
      const res = await studentService.updateProfile(body);
      setData(res);
      if (user && res.user.name !== user.name) setUser({ ...user, name: res.user.name });
      toast.success('Profile saved');
      res.warnings?.forEach((w) => toast(w, { icon: '⚠️' }));
    } catch (err) {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const updateItem = <T,>(list: T[], i: number, patch: Partial<T>) => list.map((x, idx) => (idx === i ? { ...x, ...patch } : x));
  const errorList = Object.entries(errors);

  return (
    <form onSubmit={save}>
      <PageHeader
        eyebrow={`${data.completion.percent}% complete`}
        title="Your profile"
        subtitle="This is what the matching engine uses. Employers only see it when you apply or when your profile is visible."
        actions={
          <Button type="submit" loading={saving} icon={<Save className="size-4" />}>
            Save changes
          </Button>
        }
      />

      {errorList.length > 0 && (
        <div className="mb-4">
          <Notice tone="danger">
            <p className="font-medium">Please fix these fields:</p>
            <ul className="mt-1 list-disc pl-5">
              {errorList.map(([k, v]) => (
                <li key={k}>
                  {k}: {v}
                </li>
              ))}
            </ul>
          </Notice>
        </div>
      )}

      <div className="mb-5">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'basics', label: 'Basics' },
            { value: 'skills', label: 'Skills', count: form.skills.length },
            { value: 'education', label: 'Education', count: form.education.length },
            { value: 'experience', label: 'Experience & projects' },
            { value: 'preferences', label: 'Preferences & location' },
          ]}
        />
      </div>

      <Card className="p-5 sm:p-6">
        {tab === 'basics' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Full name" required value={form.name} onChange={(e) => set('name', e.target.value)} error={errors.name} />
            <Input label="Phone" value={form.phone} onChange={(e) => set('phone', e.target.value)} error={errors.phone} hint="Shared with an employer only after you apply." />
            <Input label="Headline" wrapperClassName="sm:col-span-2" value={form.headline} onChange={(e) => set('headline', e.target.value)} placeholder="e.g. 2nd-year B.Com student, friendly and punctual" error={errors.headline} />
            <Input label="College / university" wrapperClassName="sm:col-span-2" value={form.college} onChange={(e) => set('college', e.target.value)} error={errors.college} />
            <Textarea label="About you" wrapperClassName="sm:col-span-2" value={form.bio} onChange={(e) => set('bio', e.target.value)} hint="A few lines about you. This text is also used for similarity matching." error={errors.bio} />
            <Checkbox
              className="sm:col-span-2"
              label="Let employers discover my profile"
              description="When on, employers can see your first name, skills and education in their AI candidate list (never your email or phone)."
              checked={form.visibleToEmployers}
              onChange={(e) => set('visibleToEmployers', e.target.checked)}
            />
          </div>
        )}

        {tab === 'skills' && (
          <div className="space-y-6">
            <TagInput label="Skills" value={form.skills} onChange={(v) => set('skills', v)} suggestions={COMMON_SKILLS} hint="Press Enter after each skill. Upload your résumé to extract skills automatically." />
            <TagInput label="Certifications" value={form.certifications} onChange={(v) => set('certifications', v)} lowercase={false} placeholder="e.g. Google Data Analytics Certificate" />
          </div>
        )}

        {tab === 'education' && (
          <div className="space-y-4">
            {form.education.map((ed, i) => (
              <div key={i} className="rounded-xl border border-slate-100 bg-surface/60 p-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input label="Degree / qualification" required value={ed.degree} onChange={(e) => set('education', updateItem(form.education, i, { degree: e.target.value }))} error={errors[`education.${i}.degree`]} />
                  <Select label="Level" value={ed.level} options={EDUCATION_LEVELS.filter((l) => l.value !== 'none')} onChange={(e) => set('education', updateItem(form.education, i, { level: e.target.value }))} />
                  <Input label="Field of study" value={ed.field || ''} onChange={(e) => set('education', updateItem(form.education, i, { field: e.target.value }))} />
                  <Input label="Institution" value={ed.institution || ''} onChange={(e) => set('education', updateItem(form.education, i, { institution: e.target.value }))} />
                  <Input label="Start year" type="number" value={ed.startYear ?? ''} onChange={(e) => set('education', updateItem(form.education, i, { startYear: e.target.value ? Number(e.target.value) : undefined }))} />
                  <Input label="End year (expected)" type="number" value={ed.endYear ?? ''} onChange={(e) => set('education', updateItem(form.education, i, { endYear: e.target.value ? Number(e.target.value) : undefined }))} />
                </div>
                <Button variant="ghost" size="sm" className="mt-3 text-rose-600" icon={<Trash2 className="size-4" />} onClick={() => set('education', form.education.filter((_, idx) => idx !== i))}>
                  Remove
                </Button>
              </div>
            ))}
            <Button variant="outline" icon={<Plus className="size-4" />} onClick={() => set('education', [...form.education, { degree: '', level: 'bachelor' }])}>
              Add education
            </Button>
          </div>
        )}

        {tab === 'experience' && (
          <div className="space-y-8">
            <section className="space-y-4">
              <h2 className="text-base font-semibold">Work experience</h2>
              {form.experience.map((ex, i) => (
                <div key={i} className="rounded-xl border border-slate-100 bg-surface/60 p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input label="Job title" required value={ex.title} onChange={(e) => set('experience', updateItem(form.experience, i, { title: e.target.value }))} error={errors[`experience.${i}.title`]} />
                    <Input label="Organisation" value={ex.organization || ''} onChange={(e) => set('experience', updateItem(form.experience, i, { organization: e.target.value }))} />
                    <Input label="Start month" type="month" value={ex.startDate || ''} onChange={(e) => set('experience', updateItem(form.experience, i, { startDate: e.target.value }))} error={errors[`experience.${i}.startDate`]} />
                    <Input label="End month" type="month" disabled={ex.current} value={ex.current ? '' : ex.endDate || ''} onChange={(e) => set('experience', updateItem(form.experience, i, { endDate: e.target.value }))} error={errors[`experience.${i}.endDate`]} />
                    <Checkbox label="I currently work here" checked={Boolean(ex.current)} onChange={(e) => set('experience', updateItem(form.experience, i, { current: e.target.checked }))} />
                    <Textarea label="What did you do?" wrapperClassName="sm:col-span-2" rows={3} value={ex.description || ''} onChange={(e) => set('experience', updateItem(form.experience, i, { description: e.target.value }))} />
                  </div>
                  <Button variant="ghost" size="sm" className="mt-3 text-rose-600" icon={<Trash2 className="size-4" />} onClick={() => set('experience', form.experience.filter((_, idx) => idx !== i))}>
                    Remove
                  </Button>
                </div>
              ))}
              <Button variant="outline" icon={<Plus className="size-4" />} onClick={() => set('experience', [...form.experience, { title: '' }])}>
                Add experience
              </Button>
            </section>
            <section className="space-y-4">
              <h2 className="text-base font-semibold">Projects</h2>
              {form.projects.map((pr, i) => (
                <div key={i} className="rounded-xl border border-slate-100 bg-surface/60 p-4">
                  <Input label="Project name" value={pr.name} onChange={(e) => set('projects', updateItem(form.projects, i, { name: e.target.value }))} error={errors[`projects.${i}.name`]} />
                  <Textarea label="Description" wrapperClassName="mt-3" rows={2} value={pr.description || ''} onChange={(e) => set('projects', updateItem(form.projects, i, { description: e.target.value }))} />
                  <Button variant="ghost" size="sm" className="mt-3 text-rose-600" icon={<Trash2 className="size-4" />} onClick={() => set('projects', form.projects.filter((_, idx) => idx !== i))}>
                    Remove
                  </Button>
                </div>
              ))}
              <Button variant="outline" icon={<Plus className="size-4" />} onClick={() => set('projects', [...form.projects, { name: '' }])}>
                Add project
              </Button>
            </section>
          </div>
        )}

        {tab === 'preferences' && (
          <div className="space-y-6">
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-slate-700">Job categories you're interested in</legend>
              <div className="flex flex-wrap gap-2">
                {JOB_CATEGORIES.map((c) => {
                  const active = form.preferredCategories.includes(c.value);
                  return (
                    <button
                      key={c.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => set('preferredCategories', active ? form.preferredCategories.filter((x) => x !== c.value) : [...form.preferredCategories, c.value])}
                      className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${active ? 'bg-brand-700 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:border-brand-300'}`}
                    >
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input label="Expected pay (per hour)" type="number" min={0} value={form.expectedHourlyRate} onChange={(e) => set('expectedHourlyRate', e.target.value)} error={errors.expectedHourlyRate} />
              <Input label="Monthly earnings goal" type="number" min={0} value={form.expectedMonthlyEarnings} onChange={(e) => set('expectedMonthlyEarnings', e.target.value)} error={errors.expectedMonthlyEarnings} />
              <Input label="Max hours per week" type="number" min={1} max={60} value={form.maxHoursPerWeek} onChange={(e) => set('maxHoursPerWeek', e.target.value)} error={errors.maxHoursPerWeek} hint="Check your college / visa rules" />
              <Input label="Max travel distance (km)" type="number" min={1} max={200} value={form.maxTravelDistanceKm} onChange={(e) => set('maxTravelDistanceKm', e.target.value)} error={errors.maxTravelDistanceKm} />
            </div>
            <LocationPicker label="Where are you based?" value={form.location} onChange={(v) => set('location', v)} />
            <TagInput label="Other preferred cities / areas" value={form.preferredLocations} onChange={(v) => set('preferredLocations', v)} lowercase={false} placeholder="e.g. Pune" />
          </div>
        )}
      </Card>

      <div className="mt-5 flex justify-end">
        <Button type="submit" loading={saving} icon={<Save className="size-4" />}>
          Save changes
        </Button>
      </div>
    </form>
  );
}
