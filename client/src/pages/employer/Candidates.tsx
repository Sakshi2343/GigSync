import { useState } from 'react';
import { useParams } from 'react-router';
import { ChevronDown, ChevronUp, GraduationCap, Lock, MapPin, Sparkles } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Badge, Card, PageHeader, SkillChip } from '../../components/ui/Card';
import { EmptyState, ErrorState, Notice, PageLoader } from '../../components/ui/Feedback';
import { MatchBreakdown } from '../../components/jobs/MatchBreakdown';
import { MatchScore } from '../../components/jobs/MatchScore';
import { useAsync } from '../../hooks/useAsync';
import { jobService } from '../../services/jobService';
import { STATUS_META } from '../../utils/constants';
import { experienceLabel } from '../../utils/format';

export default function CandidatesPage() {
  const { jobId = '' } = useParams();
  const { data, error, loading, reload } = useAsync(() => jobService.candidates(jobId), [jobId]);
  const [open, setOpen] = useState<string | null>(null);
  const [onlyCompatible, setOnlyCompatible] = useState(true);

  if (loading && !data) return <PageLoader label="Ranking students for this job…" />;
  if (error || !data) return <ErrorState title="Could not rank candidates" message={error || ''} onRetry={reload} />;

  const list = onlyCompatible ? data.candidates.filter((c) => c.compatible) : data.candidates;

  return (
    <>
      <PageHeader
        eyebrow="AI candidates"
        title={data.job.title}
        subtitle="Students who made their profile visible, ranked by the same explainable score students see."
        actions={
          <>
            <Button to={`/employer/jobs/${jobId}/applicants`} variant="outline">
              Applicants
            </Button>
            <Button to={`/employer/jobs/${jobId}/edit`} variant="ghost">
              Edit job
            </Button>
          </>
        }
      />
      <div className="mb-4 space-y-3">
        <Notice tone="info" icon={<Lock className="size-4" />}>
          For privacy, only first names, skills and education are shown here. Contact details are shared only when a student applies to your job.
        </Notice>
        <label className="inline-flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" className="size-4 accent-brand-700" checked={onlyCompatible} onChange={(e) => setOnlyCompatible(e.target.checked)} />
          Only show students who can work at least one shift
        </label>
      </div>

      {list.length === 0 ? (
        <EmptyState icon={<Sparkles className="size-6" />} title="No matching students yet" description={data.candidates.length ? 'Some students match on skills but none can work your current shifts. Try adding a different shift time.' : 'No visible student profiles yet. Check back as more students join.'} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((c, i) => {
            const isOpen = open === c.studentId;
            return (
              <Card key={c.studentId} className="p-5">
                <div className="flex items-start gap-4">
                  <MatchScore score={c.score} size={56} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-slate-400">#{i + 1}</span>
                      <p className="font-semibold text-brand-900">{c.displayName}</p>
                      {c.applicationStatus && <Badge tone={STATUS_META[c.applicationStatus].tone}>{STATUS_META[c.applicationStatus].label}</Badge>}
                    </div>
                    {c.headline && <p className="truncate text-sm text-slate-600">{c.headline}</p>}
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                      {c.city && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3.5" /> {c.city}
                        </span>
                      )}
                      {c.education && (
                        <span className="inline-flex items-center gap-1">
                          <GraduationCap className="size-3.5" /> {c.education.degree}
                        </span>
                      )}
                      <span>{experienceLabel(c.experienceMonths)}</span>
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-sm">
                  {c.totalShiftCount ? (
                    c.compatibleShiftCount ? (
                      <Badge tone="success">Can work {c.compatibleShiftCount} of {c.totalShiftCount} shifts</Badge>
                    ) : (
                      <Badge tone="danger">No shift fits their timetable</Badge>
                    )
                  ) : null}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {c.matchedSkills.map((s) => (
                    <SkillChip key={s} skill={s} tone="match" />
                  ))}
                  {c.missingSkills.slice(0, 4).map((s) => (
                    <SkillChip key={s} skill={s} tone="missing" />
                  ))}
                </div>
                <button type="button" onClick={() => setOpen(isOpen ? null : c.studentId)} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline" aria-expanded={isOpen}>
                  {isOpen ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />} Why this rank?
                </button>
                {isOpen && (
                  <div className="mt-3">
                    <MatchBreakdown breakdown={c.breakdown} explanation={c.explanation} compact />
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
