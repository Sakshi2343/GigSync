import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import toast from 'react-hot-toast';
import { ArrowLeft, Bookmark, BookmarkCheck, Briefcase, Building2, CalendarClock, GraduationCap, Globe, MapPin, Pencil, Send, Sparkles, Users, Wifi } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Badge, Card, CardHeader, SkillChip } from '../../components/ui/Card';
import { ErrorState, Notice, PageLoader } from '../../components/ui/Feedback';
import { Textarea } from '../../components/ui/Form';
import { Modal } from '../../components/ui/Modal';
import { MatchBreakdown } from '../../components/jobs/MatchBreakdown';
import { MatchScore } from '../../components/jobs/MatchScore';
import { ShiftList } from '../../components/jobs/ShiftList';
import { useAuth } from '../../context/AuthContext';
import { useAsync } from '../../hooks/useAsync';
import { errorDetails, errorMessage } from '../../services/api';
import { jobService } from '../../services/jobService';
import { savedJobService } from '../../services/miscService';
import type { MatchResult } from '../../types';
import { STATUS_META, categoryLabel, educationLabel } from '../../utils/constants';
import { dateLabel, experienceLabel, pay, relativeTime, travelLabel } from '../../utils/format';

function MatchPanel({ jobId, onMatch }: { jobId: string; onMatch: (m: MatchResult) => void }) {
  const { data, error, loading, reload } = useAsync(() => jobService.match(jobId), [jobId]);
  useEffect(() => {
    if (data) onMatch(data.match);
  }, [data, onMatch]);
  if (loading && !data) return <p className="p-5 text-sm text-slate-500">Calculating your match…</p>;
  if (error || !data) return <div className="p-5"><ErrorState title="Match score unavailable" message={error || ''} onRetry={reload} /></div>;
  const m = data.match;
  return (
    <div className="p-5">
      <div className="flex items-center gap-4">
        <MatchScore score={m.score} size={84} />
        <div>
          <p className="font-semibold text-slate-800">{m.score >= 75 ? 'Strong match' : m.score >= 50 ? 'Good match' : 'Partial match'}</p>
          <p className="text-sm text-slate-500">{m.compatible ? 'At least one shift fits your timetable.' : 'No shift currently fits your timetable.'}</p>
          {m.distanceKm !== undefined && m.distanceKm !== null && <p className="text-xs text-slate-500">{travelLabel(m.travelMinutes, m.distanceKm)}{m.travelSource === 'estimate' ? ' (estimate)' : ''}</p>}
        </div>
      </div>
      <div className="mt-5">
        <MatchBreakdown breakdown={m.breakdown} explanation={m.explanation} matchedSkills={m.matchedSkills} missingSkills={m.missingSkills} relatedSkills={m.relatedSkills} />
      </div>
    </div>
  );
}

export default function JobDetailsPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, error, loading, reload, setData } = useAsync(() => jobService.get(id), [id]);
  const [match, setMatch] = useState<MatchResult | null>(null);
  const [applyOpen, setApplyOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [cover, setCover] = useState('');
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState<{ message: string; details?: string[] } | null>(null);

  if (loading && !data) return <PageLoader />;
  if (error || !data) return <ErrorState message={error || 'Job not found'} onRetry={reload} />;
  const { job, shifts } = data;
  const isStudent = user?.role === 'student';

  const openApply = () => {
    const ok = (match?.shifts || []).filter((s) => s.compatible).map((s) => s.shiftId);
    setSelected(match?.bestShiftId ? [match.bestShiftId] : ok.slice(0, 1));
    setApplyError(null);
    setApplyOpen(true);
  };

  const apply = async () => {
    setApplying(true);
    setApplyError(null);
    try {
      const res = await jobService.apply(job.id, selected, cover || undefined);
      toast.success('Application sent!');
      setData({ ...data, application: { id: res.application.id, status: res.application.status } });
      setApplyOpen(false);
    } catch (err) {
      // 409 details: [{ shiftTitle, conflicts: [{ withTitle, withType, when }] }]
      const details = errorDetails<{ shiftTitle?: string; message?: string; conflicts?: { withTitle: string; withType: string; when?: string }[] }[]>(err);
      const lines: string[] = [];
      if (Array.isArray(details)) {
        details.forEach((d) => {
          if (d.conflicts?.length) lines.push(`${d.shiftTitle || 'Shift'} clashes with ${d.conflicts.map((c) => `${c.withTitle}${c.when ? ` (${c.when})` : ''}`).join(', ')}`);
          else if (d.message) lines.push(d.message);
        });
      }
      setApplyError({ message: errorMessage(err), details: lines });
    } finally {
      setApplying(false);
    }
  };

  const toggleSave = async () => {
    try {
      if (data.saved) await savedJobService.unsave(job.id);
      else await savedJobService.save(job.id);
      setData({ ...data, saved: !data.saved });
      toast.success(data.saved ? 'Removed from saved jobs' : 'Job saved');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <button type="button" onClick={() => navigate(-1)} className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-brand-700">
        <ArrowLeft className="size-4" /> Back
      </button>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="brand">{categoryLabel(job.category)}</Badge>
              {job.status === 'closed' && <Badge tone="muted">Closed</Badge>}
              {data.application && <Badge tone={STATUS_META[data.application.status].tone}>{STATUS_META[data.application.status].label}</Badge>}
            </div>
            <h1 className="mt-3 text-2xl font-bold sm:text-3xl">{job.title}</h1>
            <p className="mt-1 flex items-center gap-1.5 text-slate-600">
              <Building2 className="size-4" /> {job.company?.name || job.companyName}
            </p>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
              <span className="font-semibold text-brand-800">{pay(job)}</span>
              <span className="inline-flex items-center gap-1">
                {job.isRemote ? <Wifi className="size-4 text-slate-400" /> : <MapPin className="size-4 text-slate-400" />}
                {job.isRemote ? 'Remote' : [job.address, job.city].filter(Boolean).join(', ') || 'Location not set'}
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="size-4 text-slate-400" /> {job.vacancies} vacanc{job.vacancies === 1 ? 'y' : 'ies'}
              </span>
              <span className="text-slate-400">Posted {relativeTime(job.createdAt)}</span>
              {job.applicationDeadline && <span>Apply by {dateLabel(job.applicationDeadline, { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              {isStudent && !data.application && job.status === 'open' && (
                <Button onClick={openApply} icon={<Send className="size-4" />} disabled={!match && shifts.length > 0}>
                  {match || shifts.length === 0 ? 'Apply now' : 'Checking your schedule…'}
                </Button>
              )}
              {isStudent && data.application && (
                <Button to="/student/applications" variant="secondary">
                  View my application
                </Button>
              )}
              {isStudent && (
                <Button variant="outline" onClick={toggleSave} icon={data.saved ? <BookmarkCheck className="size-4 text-accent-600" /> : <Bookmark className="size-4" />}>
                  {data.saved ? 'Saved' : 'Save'}
                </Button>
              )}
              {job.isOwner && (
                <>
                  <Button to={`/employer/jobs/${job.id}/edit`} variant="outline" icon={<Pencil className="size-4" />}>
                    Edit job
                  </Button>
                  <Button to={`/employer/jobs/${job.id}/applicants`} icon={<Users className="size-4" />}>
                    Applicants
                  </Button>
                  <Button to={`/employer/jobs/${job.id}/candidates`} variant="accent" icon={<Sparkles className="size-4" />}>
                    AI candidates
                  </Button>
                </>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="About the job" icon={<Briefcase className="size-5" />} />
            <div className="space-y-5 p-5">
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{job.description}</p>
              {job.requiredSkills.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-700">Required skills</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {job.requiredSkills.map((s) => (
                      <SkillChip key={s} skill={s} tone={match ? (match.matchedSkills.includes(s) ? 'match' : 'missing') : 'neutral'} />
                    ))}
                  </div>
                </div>
              )}
              {job.preferredQualifications.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-700">Nice to have</h3>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
                    {job.preferredQualifications.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex flex-wrap gap-6 text-sm text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <GraduationCap className="size-4 text-slate-400" /> {job.minEducationLevel && job.minEducationLevel !== 'none' ? `${educationLabel(job.minEducationLevel)} or higher` : 'No minimum education'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Briefcase className="size-4 text-slate-400" /> {job.minExperienceMonths ? `${experienceLabel(job.minExperienceMonths)} experience` : 'No experience needed'}
                </span>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Shifts" subtitle={isStudent ? 'Checked against your timetable' : undefined} icon={<CalendarClock className="size-5" />} />
            <div className="p-5">
              <ShiftList shifts={shifts} compatibility={match?.shifts} showAssigned={job.isOwner} />
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          {isStudent && (
            <Card className="lg:sticky lg:top-24">
              <CardHeader title="Your match" icon={<Sparkles className="size-5" />} />
              <MatchPanel jobId={job.id} onMatch={setMatch} />
            </Card>
          )}
          {job.company && (
            <Card className="p-5">
              <h2 className="text-base font-semibold">About {job.company.name}</h2>
              <p className="mt-1 text-sm text-slate-500">{[job.company.industry, job.company.companySize && `${job.company.companySize} people`, job.company.city].filter(Boolean).join(' · ')}</p>
              {job.company.description && <p className="mt-3 text-sm text-slate-600">{job.company.description}</p>}
              {job.company.website && (
                <a href={job.company.website} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline">
                  <Globe className="size-4" /> Website
                </a>
              )}
            </Card>
          )}
        </div>
      </div>

      <Modal
        open={applyOpen}
        onClose={() => setApplyOpen(false)}
        title={`Apply: ${job.title}`}
        description="Choose the shifts you want to work. Shifts that clash with your mandatory classes can't be selected."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setApplyOpen(false)}>
              Cancel
            </Button>
            <Button onClick={apply} loading={applying} disabled={shifts.length > 0 && selected.length === 0} icon={<Send className="size-4" />}>
              Send application
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {applyError && (
            <Notice tone="danger">
              <p>{applyError.message}</p>
              {applyError.details && applyError.details.length > 0 && (
                <ul className="mt-1 list-disc pl-4">
                  {applyError.details.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              )}
            </Notice>
          )}
          {shifts.length > 0 && <ShiftList shifts={shifts} compatibility={match?.shifts} selectable selected={selected} onToggle={(sid) => setSelected((s) => (s.includes(sid) ? s.filter((x) => x !== sid) : [...s, sid]))} />}
          <Textarea label="Message to the employer (optional)" rows={4} value={cover} onChange={(e) => setCover(e.target.value)} placeholder="A short note about why you're a good fit." />
          <p className="text-xs text-slate-500">
            The employer will see your name, email, phone, education, skills and résumé for this application. <Link to="/student/profile" className="text-brand-600 hover:underline">Review your profile</Link>
          </p>
        </div>
      </Modal>
    </>
  );
}
