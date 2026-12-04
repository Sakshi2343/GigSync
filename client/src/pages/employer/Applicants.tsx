import { useState } from 'react';
import { Link, useParams } from 'react-router';
import toast from 'react-hot-toast';
import { ChevronDown, ChevronUp, FileText, GraduationCap, Mail, MapPin, Star, ThumbsDown, Users } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Badge, Card, PageHeader, SkillChip } from '../../components/ui/Card';
import { EmptyState, ErrorState, Notice, PageLoader } from '../../components/ui/Feedback';
import { Input, Select, Textarea } from '../../components/ui/Form';
import { Modal } from '../../components/ui/Modal';
import { MatchBreakdown } from '../../components/jobs/MatchBreakdown';
import { MatchScore } from '../../components/jobs/MatchScore';
import { useAsync } from '../../hooks/useAsync';
import { useDebounce } from '../../hooks/useDebounce';
import { errorMessage } from '../../services/api';
import { jobService } from '../../services/jobService';
import type { Applicant, ApplicationStatus } from '../../types';
import { STATUS_META, educationLabel } from '../../utils/constants';
import { describeBlock, experienceLabel, relativeTime } from '../../utils/format';

type Action = { app: Applicant; status: 'shortlisted' | 'offered' | 'rejected' };

export default function ApplicantsPage() {
  const { jobId = '' } = useParams();
  const [status, setStatus] = useState('');
  const [skill, setSkill] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [sort, setSort] = useState('match');
  const debouncedSkill = useDebounce(skill, 400);
  const { data, error, loading, reload } = useAsync(
    () => jobService.applicants(jobId, { status: status || undefined, skill: debouncedSkill.trim() || undefined, shiftId: shiftId || undefined, sort }),
    [jobId, status, debouncedSkill, shiftId, sort]
  );
  const [expanded, setExpanded] = useState<string | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [note, setNote] = useState('');
  const [offerShifts, setOfferShifts] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  if (loading && !data) return <PageLoader />;
  if (error || !data) return <ErrorState message={error || 'Could not load applicants'} onRetry={reload} />;

  const shiftTitle = (id: string) => data.shifts.find((s) => s.id === id)?.title || 'Shift';

  const openAction = (app: Applicant, next: Action['status']) => {
    setNote('');
    const preferred = app.requestedShiftIds.filter((id) => app.compatibleShiftIds.includes(id));
    setOfferShifts(preferred.length ? preferred : app.compatibleShiftIds.slice(0, 1));
    setAction({ app, status: next });
  };

  const submitAction = async () => {
    if (!action) return;
    setBusy(true);
    try {
      await jobService.setStatus(action.app.id, { status: action.status, note: note || undefined, shiftIds: action.status === 'offered' ? offerShifts : undefined });
      toast.success(action.status === 'offered' ? 'Offer sent' : action.status === 'shortlisted' ? 'Applicant shortlisted' : 'Applicant rejected');
      setAction(null);
      reload();
    } catch (err) {
      toast.error(errorMessage(err), { duration: 6000 });
    } finally {
      setBusy(false);
    }
  };

  const canShortlist = (s: ApplicationStatus) => s === 'applied';
  const canOffer = (s: ApplicationStatus) => s === 'applied' || s === 'shortlisted';
  const canReject = (s: ApplicationStatus) => ['applied', 'shortlisted', 'offered', 'hired'].includes(s);

  return (
    <>
      <PageHeader
        eyebrow="Applicants"
        title={data.job.title}
        subtitle="Ranked by match score. Shift compatibility is checked live against each student's current timetable."
        actions={
          <>
            <Button to={`/jobs/${jobId}`} variant="outline">
              View job
            </Button>
            <Button to={`/employer/jobs/${jobId}/candidates`} variant="accent">
              AI candidates
            </Button>
          </>
        }
      />
      {data.aiUnavailable && (
        <div className="mb-4">
          <Notice tone="warning">The AI service is not reachable, so scores shown are the snapshots taken when each student applied.</Notice>
        </div>
      )}

      <div className="mb-5 grid gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-4">
        <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All statuses" options={Object.entries(STATUS_META).map(([value, m]) => ({ value, label: m.label }))} />
        <Input label="Has skill" value={skill} onChange={(e) => setSkill(e.target.value)} placeholder="e.g. excel" />
        <Select label="Can work shift" value={shiftId} onChange={(e) => setShiftId(e.target.value)} placeholder="Any shift" options={data.shifts.map((s) => ({ value: s.id, label: `${s.title} (${s.filled}/${s.capacity})` }))} />
        <Select
          label="Sort"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          options={[
            { value: 'match', label: 'Best match first' },
            { value: 'newest', label: 'Newest first' },
          ]}
        />
      </div>

      {data.applications.length === 0 ? (
        <EmptyState icon={<Users className="size-6" />} title="No applicants match" description="Try clearing the filters, or look at AI candidates to see who fits." />
      ) : (
        <div className={`grid gap-4 ${loading ? 'opacity-60' : ''}`}>
          {data.applications.map((app) => {
            const meta = STATUS_META[app.status];
            const open = expanded === app.id;
            const st = app.student;
            const topEdu = st.education[0];
            return (
              <Card key={app.id} className="p-5">
                <div className="flex flex-wrap items-start gap-4">
                  {app.matchScore !== null ? <MatchScore score={app.matchScore} size={56} /> : <span className="grid size-14 place-items-center rounded-full bg-slate-100 text-xs text-slate-400">n/a</span>}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-lg font-semibold text-brand-900">{st.name}</p>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                      {app.scoreSource === 'snapshot' && app.matchScore !== null && <Badge tone="muted">score at apply time</Badge>}
                    </div>
                    {st.headline && <p className="text-sm text-slate-600">{st.headline}</p>}
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                      <a href={`mailto:${st.email}`} className="inline-flex items-center gap-1 hover:text-brand-600">
                        <Mail className="size-3.5" /> {st.email}
                      </a>
                      {st.city && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3.5" /> {st.city}
                        </span>
                      )}
                      {topEdu && (
                        <span className="inline-flex items-center gap-1">
                          <GraduationCap className="size-3.5" /> {topEdu.degree}
                          {topEdu.institution ? `, ${topEdu.institution}` : ''} ({educationLabel(topEdu.level)})
                        </span>
                      )}
                      <span>{experienceLabel(st.experienceMonths)} experience</span>
                      <span>Applied {relativeTime(app.createdAt)}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {st.hasResume && (
                      <Button size="sm" variant="outline" icon={<FileText className="size-4" />} onClick={() => jobService.openApplicantResume(app.id).catch((err) => toast.error(errorMessage(err)))}>
                        Résumé
                      </Button>
                    )}
                    {canShortlist(app.status) && (
                      <Button size="sm" variant="secondary" icon={<Star className="size-4" />} onClick={() => openAction(app, 'shortlisted')}>
                        Shortlist
                      </Button>
                    )}
                    {canOffer(app.status) && (
                      <Button size="sm" onClick={() => openAction(app, 'offered')} disabled={data.shifts.length > 0 && app.compatibleShiftIds.length === 0} title={app.compatibleShiftIds.length === 0 && data.shifts.length ? 'No shift currently fits this student' : undefined}>
                        Make offer
                      </Button>
                    )}
                    {canReject(app.status) && (
                      <Button size="sm" variant="ghost" className="text-rose-600" icon={<ThumbsDown className="size-4" />} onClick={() => openAction(app, 'rejected')}>
                        Reject
                      </Button>
                    )}
                  </div>
                </div>

                {st.skills.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {st.skills.slice(0, 12).map((s) => (
                      <SkillChip key={s} skill={s} tone={data.job.requiredSkills.includes(s) ? 'match' : 'neutral'} />
                    ))}
                  </div>
                )}

                <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                  <div className="rounded-xl bg-surface p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Requested shifts</p>
                    {app.requestedShiftIds.length ? (
                      <ul className="mt-1 space-y-0.5">
                        {app.requestedShiftIds.map((id) => (
                          <li key={id} className="flex items-center gap-2">
                            {shiftTitle(id)}
                            {app.compatibleShiftIds.includes(id) ? <Badge tone="success">fits</Badge> : <Badge tone="danger">clashes now</Badge>}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-slate-500">None selected</p>
                    )}
                  </div>
                  <div className="rounded-xl bg-surface p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Can work</p>
                    <p className="mt-1 text-slate-700">{data.shifts.length ? (app.compatibleShiftIds.length ? app.compatibleShiftIds.map(shiftTitle).join(', ') : 'No shift fits their current timetable') : 'This job has no shifts'}</p>
                    {app.offeredShiftIds.length > 0 && <p className="mt-1 text-xs text-slate-500">Offered: {app.offeredShiftIds.map(shiftTitle).join(', ')}</p>}
                  </div>
                </div>

                {app.coverLetter && <p className="mt-3 rounded-xl border border-slate-100 p-3 text-sm italic text-slate-600">“{app.coverLetter}”</p>}

                {app.breakdown && (
                  <div className="mt-3">
                    <button type="button" onClick={() => setExpanded(open ? null : app.id)} className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline" aria-expanded={open}>
                      {open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />} Score breakdown
                    </button>
                    {open && (
                      <div className="mt-3">
                        <MatchBreakdown breakdown={app.breakdown} explanation={app.explanation} matchedSkills={app.matchedSkills} missingSkills={app.missingSkills} />
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(action)}
        onClose={() => setAction(null)}
        title={action?.status === 'offered' ? `Offer ${action.app.student.name} a place` : action?.status === 'shortlisted' ? 'Shortlist applicant' : 'Reject applicant'}
        size={action?.status === 'offered' ? 'lg' : 'md'}
        footer={
          <>
            <Button variant="outline" onClick={() => setAction(null)}>
              Cancel
            </Button>
            <Button variant={action?.status === 'rejected' ? 'danger' : 'primary'} loading={busy} onClick={submitAction} disabled={action?.status === 'offered' && data.shifts.length > 0 && offerShifts.length === 0}>
              {action?.status === 'offered' ? 'Send offer' : action?.status === 'shortlisted' ? 'Shortlist' : 'Reject'}
            </Button>
          </>
        }
      >
        {action && (
          <div className="space-y-4">
            {action.status === 'offered' && data.shifts.length > 0 && (
              <fieldset>
                <legend className="mb-2 text-sm font-medium text-slate-700">Shifts to offer</legend>
                <div className="space-y-2">
                  {data.shifts.map((s) => {
                    const fits = action.app.compatibleShiftIds.includes(s.id);
                    const full = s.filled >= s.capacity;
                    const checked = offerShifts.includes(s.id);
                    return (
                      <label key={s.id} className={`flex gap-3 rounded-xl border p-3 text-sm ${!fits || full ? 'cursor-not-allowed bg-slate-50 opacity-70' : checked ? 'border-brand-400 bg-brand-50/50' : 'cursor-pointer border-slate-200'}`}>
                        <input type="checkbox" className="mt-0.5 size-4 accent-brand-700" disabled={!fits || full} checked={checked} onChange={() => setOfferShifts((x) => (x.includes(s.id) ? x.filter((y) => y !== s.id) : [...x, s.id]))} />
                        <span>
                          <span className="font-medium text-slate-800">{s.title}</span> — {describeBlock(s)}
                          <span className="block text-xs text-slate-500">
                            {s.filled}/{s.capacity} filled{!fits ? ' · clashes with this student’s timetable' : ''}
                            {full ? ' · full' : ''}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}
            <Textarea label={action.status === 'rejected' ? 'Reason (optional, shared with the student)' : 'Message (optional, shared with the student)'} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
            {action.status === 'rejected' && action.app.status === 'hired' && <Notice tone="warning">This student is hired. Rejecting removes them from their shifts.</Notice>}
          </div>
        )}
      </Modal>

      <p className="mt-6 text-xs text-slate-500">
        Applicant contact details are visible only because these students applied to your job. <Link to="/employer/jobs" className="text-brand-600 hover:underline">Back to my jobs</Link>
      </p>
    </>
  );
}
