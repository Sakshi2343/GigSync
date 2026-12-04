import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, CheckCircle2, ExternalLink, FileText, UploadCloud } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Badge, Card, CardHeader, PageHeader } from '../../components/ui/Card';
import { ErrorState, Notice, PageLoader } from '../../components/ui/Feedback';
import { useAsync } from '../../hooks/useAsync';
import { errorMessage } from '../../services/api';
import { studentService } from '../../services/studentService';
import type { ParsedResume, ResumeInfo, StudentProfile } from '../../types';
import { educationLabel } from '../../utils/constants';
import { dateTimeLabel } from '../../utils/format';

const MAX_MB = Number(import.meta.env.VITE_MAX_RESUME_MB || 5);

function Review({ resume, profile, onSaved }: { resume: ResumeInfo; profile: StudentProfile; onSaved: () => void }) {
  const parsed = resume.parsed as ParsedResume;
  const [skills, setSkills] = useState<string[]>(parsed.skills.map((s) => s.name));
  const [edu, setEdu] = useState<number[]>(parsed.education.map((_, i) => i));
  const [exp, setExp] = useState<number[]>(parsed.experience.map((_, i) => i));
  const [proj, setProj] = useState<number[]>(parsed.projects.map((_, i) => i));
  const [certs, setCerts] = useState<string[]>(parsed.certifications);
  const [saving, setSaving] = useState(false);

  const toggle = <T,>(list: T[], v: T, setter: (x: T[]) => void) => setter(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const apply = async () => {
    setSaving(true);
    try {
      const key = (e: { degree?: string; institution?: string }) => `${(e.degree || '').toLowerCase()}|${(e.institution || '').toLowerCase()}`;
      const existingEdu = new Set(profile.education.map(key));
      const existingExp = new Set(profile.experience.map((e) => `${e.title.toLowerCase()}|${(e.organization || '').toLowerCase()}`));
      const existingProj = new Set(profile.projects.map((p) => p.name.toLowerCase()));
      const strip = <T extends { _id?: string }>(items: T[]) => items.map(({ _id, ...rest }) => rest);

      const newEdu = parsed.education
        .filter((_, i) => edu.includes(i))
        .filter((e) => !existingEdu.has(key(e)))
        .map((e) => ({ degree: e.degree, field: e.field || undefined, institution: e.institution || undefined, level: e.level || 'bachelor', startYear: e.startYear || undefined, endYear: e.endYear || undefined }));
      const newExp = parsed.experience
        .filter((_, i) => exp.includes(i))
        .filter((e) => !existingExp.has(`${e.title.toLowerCase()}|${(e.organization || '').toLowerCase()}`))
        .map((e) => ({ title: e.title, organization: e.organization || undefined, startDate: e.startDate || undefined, endDate: e.current ? undefined : e.endDate || undefined, current: Boolean(e.current), description: e.description || undefined }));
      const newProj = parsed.projects
        .filter((_, i) => proj.includes(i))
        .filter((p) => !existingProj.has(p.name.toLowerCase()))
        .map((p) => ({ name: p.name, description: p.description || undefined }));

      await studentService.updateProfile({
        skills: Array.from(new Set([...profile.skills, ...skills.map((s) => s.toLowerCase())])),
        education: [...strip(profile.education), ...newEdu],
        experience: [...strip(profile.experience), ...newExp],
        projects: [...strip(profile.projects), ...newProj],
        certifications: Array.from(new Set([...profile.certifications, ...certs])),
        resumeId: resume.id,
      });
      toast.success('Résumé details added to your profile');
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const Check = ({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: ReactNode }) => (
    <label className={`flex cursor-pointer gap-3 rounded-xl border p-3 text-sm transition ${checked ? 'border-brand-300 bg-brand-50/50' : 'border-slate-200 bg-white opacity-70'}`}>
      <input type="checkbox" className="mt-0.5 size-4 accent-brand-700" checked={checked} onChange={onChange} />
      <div className="min-w-0">{children}</div>
    </label>
  );

  return (
    <Card>
      <CardHeader title="Review what we found" subtitle="Untick anything that is wrong. Only what you keep is added to your profile — you can edit it later." />
      <div className="space-y-6 p-5">
        {parsed.warnings.length > 0 && (
          <Notice tone="warning" icon={<AlertTriangle className="size-4" />}>
            <ul className="list-disc pl-4">
              {parsed.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </Notice>
        )}

        <section>
          <h3 className="mb-2 text-sm font-semibold text-slate-700">Skills ({skills.length} selected)</h3>
          {parsed.skills.length ? (
            <div className="flex flex-wrap gap-2">
              {parsed.skills.map((s) => {
                const on = skills.includes(s.name);
                return (
                  <button
                    key={s.name}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(skills, s.name, setSkills)}
                    title={s.known ? 'Recognised skill' : 'Not in our skills dictionary — check it'}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition ${on ? 'bg-brand-700 text-white' : 'border border-slate-200 bg-white text-slate-500 line-through'}`}
                  >
                    {s.name}
                    {!s.known && ' *'}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No skills were detected. Add them manually on your profile.</p>
          )}
          {parsed.skills.some((s) => !s.known) && <p className="mt-2 text-xs text-slate-500">* Listed in your skills section but not in our dictionary.</p>}
        </section>

        {parsed.education.length > 0 && (
          <section>
            <h3 className="mb-2 text-sm font-semibold text-slate-700">Education</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {parsed.education.map((e, i) => (
                <Check key={i} checked={edu.includes(i)} onChange={() => toggle(edu, i, setEdu)}>
                  <p className="font-medium text-slate-800">{e.degree}</p>
                  <p className="text-slate-500">
                    {[e.institution, educationLabel(e.level), [e.startYear, e.endYear].filter(Boolean).join('–'), e.score].filter(Boolean).join(' · ')}
                  </p>
                </Check>
              ))}
            </div>
          </section>
        )}

        {parsed.experience.length > 0 && (
          <section>
            <h3 className="mb-2 text-sm font-semibold text-slate-700">Experience</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {parsed.experience.map((e, i) => (
                <Check key={i} checked={exp.includes(i)} onChange={() => toggle(exp, i, setExp)}>
                  <p className="font-medium text-slate-800">{e.title}</p>
                  <p className="text-slate-500">
                    {[e.organization, e.startDate && `${e.startDate} – ${e.current ? 'present' : e.endDate || '?'}`, e.months ? `${e.months} months` : null].filter(Boolean).join(' · ')}
                  </p>
                </Check>
              ))}
            </div>
          </section>
        )}

        {parsed.projects.length > 0 && (
          <section>
            <h3 className="mb-2 text-sm font-semibold text-slate-700">Projects</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {parsed.projects.map((p, i) => (
                <Check key={i} checked={proj.includes(i)} onChange={() => toggle(proj, i, setProj)}>
                  <p className="font-medium text-slate-800">{p.name}</p>
                  {p.description && <p className="line-clamp-2 text-slate-500">{p.description}</p>}
                </Check>
              ))}
            </div>
          </section>
        )}

        {parsed.certifications.length > 0 && (
          <section>
            <h3 className="mb-2 text-sm font-semibold text-slate-700">Certifications</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {parsed.certifications.map((c) => (
                <Check key={c} checked={certs.includes(c)} onChange={() => toggle(certs, c, setCerts)}>
                  {c}
                </Check>
              ))}
            </div>
          </section>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
          <Button onClick={apply} loading={saving} icon={<CheckCircle2 className="size-4" />}>
            Add selected to my profile
          </Button>
          <p className="text-xs text-slate-500">Contact details from the résumé are not copied — your account email stays private.</p>
        </div>
      </div>
    </Card>
  );
}

export default function ResumePage() {
  const resumeQ = useAsync(() => studentService.getResume(), []);
  const profileQ = useAsync(() => studentService.getProfile(), []);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const upload = async (file?: File | null) => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) return toast.error('Please choose a PDF file.');
    if (file.size > MAX_MB * 1024 * 1024) return toast.error(`The file is larger than ${MAX_MB} MB.`);
    setUploading(true);
    setProgress(0);
    try {
      const { resume } = await studentService.uploadResume(file, setProgress);
      resumeQ.setData({ resume });
      if (resume.status === 'parsed') toast.success('Résumé uploaded and analysed');
      else toast.error(resume.parseError || 'We saved your file but could not read it.');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    upload(e.dataTransfer.files?.[0]);
  };

  if ((resumeQ.loading && !resumeQ.data) || (profileQ.loading && !profileQ.data)) return <PageLoader />;
  if (resumeQ.error) return <ErrorState message={resumeQ.error} onRetry={resumeQ.reload} />;
  if (profileQ.error || !profileQ.data) return <ErrorState message={profileQ.error || 'Could not load profile'} onRetry={profileQ.reload} />;

  const resume = resumeQ.data?.resume;
  const confirmed = resume && profileQ.data.profile.resume?._id === resume.id && profileQ.data.profile.resume?.confirmedAt;

  return (
    <>
      <PageHeader title="Résumé" subtitle="Upload a PDF résumé. GigSync extracts skills, education and experience — you review everything before it is saved." />

      <Card className="mb-6 p-5">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${drag ? 'border-brand-500 bg-brand-50' : 'border-slate-200 bg-surface/60'}`}
        >
          <UploadCloud className="size-10 text-brand-400" aria-hidden />
          <p className="mt-3 font-medium text-slate-800">Drag and drop your résumé here</p>
          <p className="mt-1 text-sm text-slate-500">PDF only, up to {MAX_MB} MB. Text-based PDFs work best (scanned images can't be read).</p>
          <input ref={inputRef} type="file" accept="application/pdf,.pdf" className="sr-only" id="resume-input" onChange={(e) => upload(e.target.files?.[0])} />
          <Button className="mt-5" loading={uploading} onClick={() => inputRef.current?.click()}>
            {uploading ? `Uploading ${progress}%…` : resume ? 'Upload a new version' : 'Choose PDF'}
          </Button>
          {uploading && progress === 100 && <p className="mt-2 text-xs text-slate-500">Analysing your résumé…</p>}
        </div>
      </Card>

      {resume && (
        <Card className="mb-6 p-5">
          <div className="flex flex-wrap items-center gap-4">
            <span className="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand-600">
              <FileText className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-slate-800">{resume.originalName}</p>
              <p className="text-sm text-slate-500">
                Uploaded {dateTimeLabel(resume.createdAt)} · {(resume.sizeBytes / 1024).toFixed(0)} KB
              </p>
            </div>
            {resume.status === 'parsed' && (confirmed ? <Badge tone="success" icon={<CheckCircle2 className="size-3.5" />}>Added to profile</Badge> : <Badge tone="accent">Needs review</Badge>)}
            {resume.status === 'failed' && <Badge tone="danger" icon={<AlertTriangle className="size-3.5" />}>Could not read</Badge>}
            <Button variant="outline" size="sm" icon={<ExternalLink className="size-4" />} onClick={() => studentService.openResumeFile().catch((err) => toast.error(errorMessage(err)))}>
              View PDF
            </Button>
          </div>
          {resume.status === 'failed' && (
            <div className="mt-4">
              <Notice tone="danger">
                {resume.parseError || 'The résumé could not be analysed.'} You can still fill in your profile manually.
              </Notice>
            </div>
          )}
        </Card>
      )}

      {resume?.status === 'parsed' && resume.parsed && (
        <Review
          key={resume.id + (confirmed ? '-c' : '')}
          resume={resume}
          profile={profileQ.data.profile}
          onSaved={() => {
            profileQ.reload();
            resumeQ.reload();
          }}
        />
      )}
    </>
  );
}
