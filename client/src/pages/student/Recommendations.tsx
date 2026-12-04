import { useState } from 'react';
import { Link } from 'react-router';
import toast from 'react-hot-toast';
import { ChevronDown, ChevronUp, EyeOff, RefreshCw, Sparkles } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Badge, Card, PageHeader } from '../../components/ui/Card';
import { EmptyState, ErrorState, Notice, PageLoader } from '../../components/ui/Feedback';
import { JobCard } from '../../components/jobs/JobCard';
import { MatchBreakdown } from '../../components/jobs/MatchBreakdown';
import { useAsync } from '../../hooks/useAsync';
import { errorMessage } from '../../services/api';
import { jobService } from '../../services/jobService';
import { FACTOR_META, FACTOR_ORDER } from '../../utils/constants';
import { relativeTime } from '../../utils/format';
import { useSaveToggle } from './useSaveToggle';

export default function RecommendationsPage() {
  const { data, error, loading, reload, setData } = useAsync(() => jobService.recommendations(), []);
  const [open, setOpen] = useState<string | null>(null);
  const [showExcluded, setShowExcluded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const toggleSave = useSaveToggle();

  const refresh = async () => {
    setRefreshing(true);
    try {
      setData(await jobService.recommendations(true));
      toast.success('Recommendations updated');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setRefreshing(false);
    }
  };

  if (loading && !data) return <PageLoader label="Matching jobs to your profile and timetable…" />;
  if (error || !data) return <ErrorState title="Could not load recommendations" message={error || 'Unknown error'} onRetry={reload} />;

  return (
    <>
      <PageHeader
        eyebrow="Recommended for you"
        title="Jobs that fit your week"
        subtitle="Ranked by a weighted match score. Shifts that clash with mandatory classes or exams are left out."
        actions={
          <Button variant="outline" icon={<RefreshCw className="size-4" />} loading={refreshing} onClick={refresh}>
            Refresh
          </Button>
        }
      />

      <Card className="mb-6 p-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
          <span className="font-medium text-slate-700">Weights:</span>
          {FACTOR_ORDER.map((k) => (
            <span key={k}>
              {FACTOR_META[k].label} <span className="font-semibold text-slate-800">{Math.round((data.weights[k] || 0) * 100)}%</span>
            </span>
          ))}
          <span className="text-xs text-slate-400 sm:ml-auto">
            Updated {relativeTime(data.generatedAt)} · {data.travelSource === 'google' ? 'Google travel times' : 'estimated distances'}
          </span>
        </div>
        <p className="mt-2 text-xs text-slate-500">Engine: {data.engine}. Rule-based scoring with text similarity — not a trained ML model.</p>
      </Card>

      {data.results.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="size-6" />}
          title="No matching jobs right now"
          description={data.excluded.length ? `${data.excluded.length} job(s) were left out because none of their shifts fit your timetable.` : 'Add skills, preferences and your timetable, or check back when new jobs are posted.'}
          action={<Button to="/student/profile">Improve my profile</Button>}
        />
      ) : (
        <div className="grid gap-4">
          {data.results.map((r) => {
            const isOpen = open === r.job.id;
            const shiftSummary = r.shifts.length ? `${r.shifts.filter((s) => s.compatible).length} of ${r.shifts.length} shifts fit` : undefined;
            return (
              <JobCard
                key={r.job.id}
                job={r.job}
                score={r.score}
                distanceKm={r.distanceKm}
                travelMinutes={r.travelMinutes}
                travelSource={r.travelSource}
                saved={r.saved}
                applicationStatus={r.applicationStatus}
                matchedSkills={r.matchedSkills}
                highlight={shiftSummary}
                onToggleSave={async () => {
                  const saved = await toggleSave(r.job.id, r.saved);
                  setData({ ...data, results: data.results.map((x) => (x.job.id === r.job.id ? { ...x, saved } : x)) });
                }}
                footer={
                  <div>
                    <button type="button" onClick={() => setOpen(isOpen ? null : r.job.id)} className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline" aria-expanded={isOpen}>
                      {isOpen ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />} Why this match?
                    </button>
                    {isOpen && (
                      <div className="mt-4">
                        <MatchBreakdown breakdown={r.breakdown} explanation={r.explanation} matchedSkills={r.matchedSkills} missingSkills={r.missingSkills} relatedSkills={r.relatedSkills} />
                      </div>
                    )}
                  </div>
                }
              />
            );
          })}
        </div>
      )}

      {data.excluded.length > 0 && (
        <div className="mt-8">
          <button type="button" onClick={() => setShowExcluded((s) => !s)} className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-700" aria-expanded={showExcluded}>
            <EyeOff className="size-4" /> {showExcluded ? 'Hide' : 'Show'} {data.excluded.length} job{data.excluded.length === 1 ? '' : 's'} hidden because of schedule conflicts
          </button>
          {showExcluded && (
            <div className="mt-3 space-y-3">
              <Notice tone="info">These jobs were not recommended because none of their shifts fit around your mandatory commitments (or they are full).</Notice>
              {data.excluded.map((x) => (
                <Card key={x.jobId} className="p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/jobs/${x.jobId}`} className="font-medium text-slate-800 hover:text-brand-600">
                      {x.job?.title || 'Job'}
                    </Link>
                    <span className="text-sm text-slate-500">{x.job?.companyName}</span>
                    <Badge tone="danger">Excluded</Badge>
                  </div>
                  <ul className="mt-2 space-y-0.5 text-sm text-slate-600">
                    {x.reasons.slice(0, 4).map((reason, i) => (
                      <li key={i}>• {reason}</li>
                    ))}
                  </ul>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}
