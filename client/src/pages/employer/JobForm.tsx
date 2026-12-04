import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import toast from 'react-hot-toast';
import { CalendarPlus, Pencil, Save, Sparkles, Trash2, Wand2 } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Badge, Card, CardHeader, PageHeader } from '../../components/ui/Card';
import { ErrorState, Notice, PageLoader } from '../../components/ui/Feedback';
import { Checkbox, Input, Select, Textarea } from '../../components/ui/Form';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';
import { TagInput } from '../../components/ui/TagInput';
import { LocationPicker } from '../../components/location/LocationPicker';
import { TimeBlockFields, cleanBlock, emptyBlock } from '../../components/schedule/TimeBlockForm';
import { errorMessage, fieldErrors } from '../../services/api';
import { employerService } from '../../services/employerService';
import { jobService, type ExtractedRequirements, type ShiftInput } from '../../services/jobService';
import type { LocationInput, Shift } from '../../types';
import { EDUCATION_LEVELS, JOB_CATEGORIES, categoryLabel, educationLabel } from '../../utils/constants';
import { describeBlock } from '../../utils/format';

interface JobFormState {
  title: string;
  description: string;
  category: string;
  requiredSkills: string[];
  preferredQualifications: string[];
  minEducationLevel: string;
  minExperienceMonths: string;
  payType: 'hourly' | 'monthly';
  hourlyWage: string;
  monthlySalary: string;
  vacancies: string;
  isRemote: boolean;
  applicationDeadline: string;
  status: 'open' | 'closed';
}

const EMPTY: JobFormState = {
  title: '',
  description: '',
  category: 'retail',
  requiredSkills: [],
  preferredQualifications: [],
  minEducationLevel: 'none',
  minExperienceMonths: '0',
  payType: 'hourly',
  hourlyWage: '',
  monthlySalary: '',
  vacancies: '1',
  isRemote: false,
  applicationDeadline: '',
  status: 'open',
};

type DraftShift = ShiftInput & { key: string; id?: string };
const newShift = (): DraftShift => ({ ...emptyBlock(), key: crypto.randomUUID(), title: '', capacity: 1, startTime: '10:00', endTime: '14:00' });
const num = (v: string) => (v.trim() === '' ? undefined : Number(v));

export default function JobFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const [form, setForm] = useState<JobFormState>(EMPTY);
  const [loc, setLoc] = useState<LocationInput>({});
  const [shifts, setShifts] = useState<DraftShift[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [suggestion, setSuggestion] = useState<ExtractedRequirements | null>(null);
  const [shiftModal, setShiftModal] = useState<DraftShift | null>(null);
  const [shiftErrors, setShiftErrors] = useState<Record<string, string>>({});
  const [shiftSaving, setShiftSaving] = useState(false);
  const [deletingShift, setDeletingShift] = useState<DraftShift | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (id) {
          const { job, shifts: s } = await jobService.get(id);
          if (cancelled) return;
          if (!job.isOwner) throw new Error('You can only edit your own jobs.');
          setForm({
            title: job.title,
            description: job.description,
            category: job.category,
            requiredSkills: job.requiredSkills,
            preferredQualifications: job.preferredQualifications,
            minEducationLevel: job.minEducationLevel || 'none',
            minExperienceMonths: String(job.minExperienceMonths ?? 0),
            payType: job.payType,
            hourlyWage: job.hourlyWage?.toString() || '',
            monthlySalary: job.monthlySalary?.toString() || '',
            vacancies: String(job.vacancies),
            isRemote: job.isRemote,
            applicationDeadline: job.applicationDeadline || '',
            status: job.status,
          });
          setLoc({ address: job.address, city: job.city, lat: job.coordinates?.lat, lng: job.coordinates?.lng });
          setShifts(s.map((x: Shift) => ({ ...x, key: x.id, id: x.id })));
        } else {
          // Default the job location to the company location.
          const { profile } = await employerService.getProfile();
          if (cancelled) return;
          setLoc({ address: profile.location?.address, city: profile.location?.city, lat: profile.coordinates?.lat, lng: profile.coordinates?.lng });
          setShifts([newShift()]);
        }
      } catch (err) {
        if (!cancelled) setLoadError(errorMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) return <PageLoader />;
  if (loadError) return <ErrorState message={loadError} />;

  const set = <K extends keyof JobFormState>(k: K, v: JobFormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  const extract = async () => {
    if (form.description.trim().length < 20) return toast.error('Write at least a short description (20+ characters) first.');
    setExtracting(true);
    try {
      setSuggestion(await jobService.extract(form.title, form.description));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setExtracting(false);
    }
  };

  const applySuggestion = () => {
    if (!suggestion) return;
    setForm((f) => ({
      ...f,
      requiredSkills: Array.from(new Set([...f.requiredSkills, ...suggestion.requiredSkills])),
      category: suggestion.category || f.category,
      minExperienceMonths: suggestion.minExperienceMonths != null ? String(suggestion.minExperienceMonths) : f.minExperienceMonths,
      minEducationLevel: suggestion.minEducationLevel || f.minEducationLevel,
      payType: suggestion.payType || f.payType,
      hourlyWage: suggestion.hourlyWage ? String(suggestion.hourlyWage) : f.hourlyWage,
      monthlySalary: suggestion.monthlySalary ? String(suggestion.monthlySalary) : f.monthlySalary,
    }));
    if (!editing && suggestion.suggestedShifts.length) {
      setShifts((s) => [...s.filter((x) => x.daysOfWeek?.length || x.date), ...suggestion.suggestedShifts.map((x) => ({ ...emptyBlock(), ...x, key: crypto.randomUUID(), capacity: x.capacity || 1 }))]);
    }
    setSuggestion(null);
    toast.success('Suggestions applied — please double-check them');
  };

  const jobBody = () => ({
    title: form.title,
    description: form.description,
    category: form.category,
    requiredSkills: form.requiredSkills,
    preferredQualifications: form.preferredQualifications,
    minEducationLevel: form.minEducationLevel,
    minExperienceMonths: num(form.minExperienceMonths),
    payType: form.payType,
    hourlyWage: form.payType === 'hourly' ? num(form.hourlyWage) : undefined,
    monthlySalary: form.payType === 'monthly' ? num(form.monthlySalary) : undefined,
    vacancies: num(form.vacancies),
    isRemote: form.isRemote,
    applicationDeadline: form.applicationDeadline || undefined,
    status: form.status,
    location: loc,
  });

  const shiftBody = (s: DraftShift): ShiftInput => {
    const { key: _key, id: _id, ...rest } = s;
    const clean = cleanBlock(rest);
    return {
      title: clean.title || undefined,
      capacity: clean.capacity,
      recurrence: clean.recurrence,
      daysOfWeek: clean.daysOfWeek,
      date: clean.date,
      endDate: clean.endDate,
      validFrom: clean.validFrom,
      validUntil: clean.validUntil,
      startTime: clean.startTime,
      endTime: clean.endTime,
    };
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      if (editing && id) {
        const res = await jobService.update(id, jobBody());
        toast.success('Job updated');
        res.warnings?.forEach((w) => toast(w, { icon: '⚠️' }));
        navigate(`/jobs/${id}`);
      } else {
        const res = await jobService.create({ ...jobBody(), shifts: shifts.map(shiftBody) });
        toast.success('Job posted!');
        res.warnings?.forEach((w) => toast(w, { icon: '⚠️' }));
        navigate(`/employer/jobs/${res.job.id}/candidates`);
      }
    } catch (err) {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // ----- shift editing -----
  const saveShift = async () => {
    if (!shiftModal) return;
    setShiftErrors({});
    if (!editing || !id) {
      setShifts((list) => (list.some((s) => s.key === shiftModal.key) ? list.map((s) => (s.key === shiftModal.key ? shiftModal : s)) : [...list, shiftModal]));
      setShiftModal(null);
      return;
    }
    setShiftSaving(true);
    try {
      if (shiftModal.id) {
        const { shift } = await jobService.updateShift(shiftModal.id, shiftBody(shiftModal));
        setShifts((list) => list.map((s) => (s.id === shift.id ? { ...shift, key: shift.id, id: shift.id } : s)));
      } else {
        const { shift } = await jobService.addShift(id, shiftBody(shiftModal));
        setShifts((list) => [...list, { ...shift, key: shift.id, id: shift.id }]);
      }
      toast.success('Shift saved');
      setShiftModal(null);
    } catch (err) {
      setShiftErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    } finally {
      setShiftSaving(false);
    }
  };

  const removeShift = async () => {
    if (!deletingShift) return;
    if (deletingShift.id) {
      try {
        await jobService.removeShift(deletingShift.id);
        toast.success('Shift deleted');
      } catch (err) {
        toast.error(errorMessage(err));
        return;
      }
    }
    setShifts((list) => list.filter((s) => s.key !== deletingShift.key));
    setDeletingShift(null);
  };

  const shiftError = (i: number) => Object.entries(errors).filter(([k]) => k.startsWith(`shifts.${i}.`)).map(([, v]) => v);

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader
        title={editing ? 'Edit job' : 'Post a job'}
        subtitle={editing ? 'Changes to required skills or shifts update students’ match scores.' : 'Describe the role, add one or more shifts, and GigSync will rank suitable students.'}
        actions={
          <Button type="submit" loading={saving} icon={<Save className="size-4" />}>
            {editing ? 'Save changes' : 'Publish job'}
          </Button>
        }
      />

      {Object.keys(errors).length > 0 && (
        <div className="mb-4">
          <Notice tone="danger">
            <ul className="list-disc pl-4">
              {Object.entries(errors).map(([k, v]) => (
                <li key={k}>
                  {k}: {v}
                </li>
              ))}
            </ul>
          </Notice>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Job details" />
            <div className="space-y-4 p-5">
              <Input label="Job title" required value={form.title} onChange={(e) => set('title', e.target.value)} error={errors.title} placeholder="e.g. Weekend Barista" />
              <Textarea label="Description" required rows={7} value={form.description} onChange={(e) => set('description', e.target.value)} error={errors.description} placeholder="What will the student do? What skills help? When are the shifts?" />
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="secondary" size="sm" icon={<Wand2 className="size-4" />} loading={extracting} onClick={extract}>
                  Suggest requirements from description
                </Button>
                <span className="text-xs text-slate-500">Uses the AI service's keyword and pattern extraction. You review before anything changes.</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="Category" value={form.category} options={JOB_CATEGORIES} onChange={(e) => set('category', e.target.value)} error={errors.category} />
                <Input label="Vacancies" type="number" min={1} value={form.vacancies} onChange={(e) => set('vacancies', e.target.value)} error={errors.vacancies} />
              </div>
              <TagInput label="Required skills" value={form.requiredSkills} onChange={(v) => set('requiredSkills', v)} hint="These carry the most weight in matching." />
              <TagInput label="Preferred qualifications (optional)" value={form.preferredQualifications} onChange={(v) => set('preferredQualifications', v)} lowercase={false} placeholder="e.g. Food safety certificate" />
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="Minimum education" value={form.minEducationLevel} options={EDUCATION_LEVELS} onChange={(e) => set('minEducationLevel', e.target.value)} />
                <Input label="Minimum experience (months)" type="number" min={0} value={form.minExperienceMonths} onChange={(e) => set('minExperienceMonths', e.target.value)} error={errors.minExperienceMonths} />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Shifts"
              subtitle={editing ? 'Shift changes are saved immediately and hired students are notified.' : 'Students only see shifts that fit their timetable.'}
              action={
                <Button size="sm" variant="outline" icon={<CalendarPlus className="size-4" />} onClick={() => setShiftModal(newShift())}>
                  Add shift
                </Button>
              }
            />
            <div className="space-y-3 p-5">
              {shifts.length === 0 && <p className="text-sm text-slate-500">No shifts yet. Jobs without shifts are matched on skills, location and pay only.</p>}
              {shifts.map((s, i) => {
                const errs = shiftError(i);
                const incomplete = s.recurrence === 'weekly' ? !s.daysOfWeek?.length : !s.date;
                return (
                  <div key={s.key} className={`flex flex-wrap items-start gap-3 rounded-xl border p-4 ${errs.length || incomplete ? 'border-rose-200 bg-rose-50/40' : 'border-slate-100 bg-surface/60'}`}>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-800">{s.title || `Shift ${i + 1}`}</p>
                      <p className="text-sm text-slate-600">{incomplete ? 'Choose days or a date' : describeBlock(s)}</p>
                      <p className="text-xs text-slate-500">
                        {s.capacity || 1} spot{(s.capacity || 1) === 1 ? '' : 's'}
                        {'filled' in s && typeof (s as unknown as Shift).filled === 'number' ? ` · ${(s as unknown as Shift).filled} filled` : ''}
                      </p>
                      {errs.map((m, k) => (
                        <p key={k} className="text-xs font-medium text-rose-600">
                          {m}
                        </p>
                      ))}
                    </div>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" aria-label="Edit shift" icon={<Pencil className="size-4" />} onClick={() => setShiftModal({ ...s })} />
                      <Button variant="ghost" size="sm" aria-label="Delete shift" icon={<Trash2 className="size-4 text-rose-500" />} onClick={() => setDeletingShift(s)} />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Pay" />
            <div className="space-y-4 p-5">
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                {(['hourly', 'monthly'] as const).map((p) => (
                  <button key={p} type="button" aria-pressed={form.payType === p} onClick={() => set('payType', p)} className={`rounded-lg px-4 py-1.5 text-sm font-medium ${form.payType === p ? 'bg-white text-brand-900 shadow-sm' : 'text-slate-600'}`}>
                    {p === 'hourly' ? 'Per hour' : 'Per month'}
                  </button>
                ))}
              </div>
              {form.payType === 'hourly' ? (
                <Input label="Hourly wage (₹)" type="number" min={1} required value={form.hourlyWage} onChange={(e) => set('hourlyWage', e.target.value)} error={errors.hourlyWage} />
              ) : (
                <Input label="Monthly salary (₹)" type="number" min={1} required value={form.monthlySalary} onChange={(e) => set('monthlySalary', e.target.value)} error={errors.monthlySalary} />
              )}
              <p className="text-xs text-slate-500">GigSync shows pay to students but does not process payments.</p>
            </div>
          </Card>
          <Card>
            <CardHeader title="Location" />
            <div className="space-y-4 p-5">
              <Checkbox label="This is a remote job" checked={form.isRemote} onChange={(e) => set('isRemote', e.target.checked)} />
              {!form.isRemote && <LocationPicker label="Where is the work?" value={loc} onChange={setLoc} />}
            </div>
          </Card>
          <Card>
            <CardHeader title="Publishing" />
            <div className="space-y-4 p-5">
              <Input label="Application deadline (optional)" type="date" value={form.applicationDeadline} onChange={(e) => set('applicationDeadline', e.target.value)} error={errors.applicationDeadline} />
              <Select
                label="Status"
                value={form.status}
                onChange={(e) => set('status', e.target.value as 'open' | 'closed')}
                options={[
                  { value: 'open', label: 'Open — accepting applications' },
                  { value: 'closed', label: 'Closed — hidden from search' },
                ]}
              />
            </div>
          </Card>
        </div>
      </div>

      <Modal
        open={Boolean(suggestion)}
        onClose={() => setSuggestion(null)}
        title="Suggested requirements"
        description="Extracted from your description with keyword matching and simple patterns. Review before applying."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setSuggestion(null)}>
              Discard
            </Button>
            <Button onClick={applySuggestion} icon={<Sparkles className="size-4" />}>
              Apply suggestions
            </Button>
          </>
        }
      >
        {suggestion && (
          <dl className="space-y-4 text-sm">
            <div>
              <dt className="font-medium text-slate-700">Skills found</dt>
              <dd className="mt-1 flex flex-wrap gap-1.5">{suggestion.requiredSkills.length ? suggestion.requiredSkills.map((s) => <Badge key={s} tone="brand">{s}</Badge>) : <span className="text-slate-500">None detected</span>}</dd>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <dt className="font-medium text-slate-700">Category</dt>
                <dd className="text-slate-600">{categoryLabel(suggestion.category)}</dd>
              </div>
              <div>
                <dt className="font-medium text-slate-700">Experience</dt>
                <dd className="text-slate-600">{suggestion.minExperienceMonths != null ? `${suggestion.minExperienceMonths} months` : 'Not mentioned'}</dd>
              </div>
              <div>
                <dt className="font-medium text-slate-700">Education</dt>
                <dd className="text-slate-600">{suggestion.minEducationLevel ? educationLabel(suggestion.minEducationLevel) : 'Not mentioned'}</dd>
              </div>
            </div>
            {(suggestion.hourlyWage || suggestion.monthlySalary) && (
              <div>
                <dt className="font-medium text-slate-700">Pay</dt>
                <dd className="text-slate-600">{suggestion.hourlyWage ? `₹${suggestion.hourlyWage}/hour` : `₹${suggestion.monthlySalary}/month`}</dd>
              </div>
            )}
            {suggestion.suggestedShifts.length > 0 && (
              <div>
                <dt className="font-medium text-slate-700">Shifts mentioned {editing && <span className="font-normal text-slate-500">(add them with “Add shift” when editing)</span>}</dt>
                <dd>
                  <ul className="mt-1 list-disc pl-5 text-slate-600">
                    {suggestion.suggestedShifts.map((s, i) => (
                      <li key={i}>{describeBlock({ ...emptyBlock(), ...s })}</li>
                    ))}
                  </ul>
                </dd>
              </div>
            )}
            {suggestion.notes.length > 0 && (
              <Notice tone="info">
                <ul className="list-disc pl-4">
                  {suggestion.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </Notice>
            )}
          </dl>
        )}
      </Modal>

      <Modal
        open={Boolean(shiftModal)}
        onClose={() => setShiftModal(null)}
        title={shiftModal?.id ? 'Edit shift' : 'Add shift'}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setShiftModal(null)}>
              Cancel
            </Button>
            <Button onClick={saveShift} loading={shiftSaving}>
              {editing ? 'Save shift' : 'Done'}
            </Button>
          </>
        }
      >
        {shiftModal && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Shift name" value={shiftModal.title || ''} onChange={(e) => setShiftModal({ ...shiftModal, title: e.target.value })} placeholder="e.g. Saturday morning" error={shiftErrors.title} />
              <Input label="Students needed" type="number" min={1} value={shiftModal.capacity ?? 1} onChange={(e) => setShiftModal({ ...shiftModal, capacity: Number(e.target.value) || 1 })} error={shiftErrors.capacity} />
            </div>
            <TimeBlockFields value={shiftModal} onChange={(b) => setShiftModal({ ...shiftModal, ...b })} errors={shiftErrors} allowRange={false} />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingShift)}
        onClose={() => setDeletingShift(null)}
        onConfirm={removeShift}
        danger
        title="Delete shift?"
        confirmLabel="Delete"
        message={editing ? 'Students assigned to this shift will be notified and removed from it.' : 'Remove this shift from the job?'}
      />
    </form>
  );
}
