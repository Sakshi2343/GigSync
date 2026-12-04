import { Briefcase, CalendarCheck, ClipboardList, PlusCircle, UserCheck, Users } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '../../components/ui/Button';
import { Badge, Card, CardHeader, PageHeader, StatCard } from '../../components/ui/Card';
import { EmptyState, ErrorState, PageLoader } from '../../components/ui/Feedback';
import { MatchScore } from '../../components/jobs/MatchScore';
import { useAsync } from '../../hooks/useAsync';
import { employerService } from '../../services/employerService';
import type { ApplicationStatus } from '../../types';
import { STATUS_META, categoryLabel } from '../../utils/constants';
import { relativeTime } from '../../utils/format';

export default function EmployerDashboard() {
  const { data, error, loading, reload } = useAsync(() => employerService.dashboard(), []);
  if (loading && !data) return <PageLoader />;
  if (error || !data) return <ErrorState message={error || 'Could not load dashboard'} onRetry={reload} />;
  const { stats } = data;
  const fill = stats.shiftSlots ? Math.round((stats.shiftSlotsFilled / stats.shiftSlots) * 100) : 0;

  return (
    <>
      <PageHeader
        eyebrow={data.profile?.companyName || 'Employer dashboard'}
        title="Hiring overview"
        subtitle="Your open jobs, new applicants and shift coverage at a glance."
        actions={
          <Button to="/employer/jobs/new" variant="accent" icon={<PlusCircle className="size-4" />}>
            Post a job
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Open jobs" value={stats.activeJobs} hint={`${stats.totalJobs} in total`} icon={<Briefcase className="size-5" />} />
        <StatCard label="Applicants" value={stats.totalApplicants} hint={`${stats.pending} waiting for review`} icon={<Users className="size-5" />} />
        <StatCard label="Hired" value={stats.hired} hint={`${stats.offered} offer${stats.offered === 1 ? '' : 's'} pending`} icon={<UserCheck className="size-5" />} />
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-medium text-slate-500">Shift spots filled</p>
            <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-600">
              <CalendarCheck className="size-5" />
            </span>
          </div>
          <p className="mt-2 font-display text-2xl font-semibold text-brand-900">
            {stats.shiftSlotsFilled}/{stats.shiftSlots}
          </p>
          <div className="mt-2 h-2 rounded-full bg-brand-100" role="meter" aria-valuenow={fill} aria-valuemin={0} aria-valuemax={100} aria-label="Shift spots filled">
            <div className="h-full rounded-full bg-brand-600" style={{ width: `${fill}%` }} />
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="Your jobs" action={<Link to="/employer/jobs" className="text-sm font-medium text-brand-600 hover:underline">Manage jobs</Link>} />
          {data.jobs.length ? (
            <ul className="divide-y divide-slate-100">
              {data.jobs.map((j) => (
                <li key={j.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <Link to={`/jobs/${j.id}`} className="font-medium text-slate-800 hover:text-brand-600">
                      {j.title}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {categoryLabel(j.category)} · posted {relativeTime(j.createdAt)}
                    </p>
                  </div>
                  {j.status === 'closed' ? <Badge tone="muted">Closed</Badge> : <Badge tone="success">Open</Badge>}
                  <Button to={`/employer/jobs/${j.id}/applicants`} size="sm" variant="outline">
                    {j.applicants} applicant{j.applicants === 1 ? '' : 's'}
                    {j.pending > 0 && <span className="rounded-full bg-accent-400 px-1.5 text-[10px] font-bold text-brand-950">{j.pending} new</span>}
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-5">
              <EmptyState icon={<Briefcase className="size-6" />} title="No jobs yet" description="Post your first job with one or more shifts." action={<Button to="/employer/jobs/new">Post a job</Button>} />
            </div>
          )}
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Recent applications" icon={<ClipboardList className="size-5" />} />
          {data.recentApplications.length ? (
            <ul className="divide-y divide-slate-100">
              {data.recentApplications.map((a) => {
                const meta = STATUS_META[a.status as ApplicationStatus];
                return (
                  <li key={a.id}>
                    <Link to={a.jobId ? `/employer/jobs/${a.jobId}/applicants` : '/employer/jobs'} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                      {a.matchScore !== null ? <MatchScore score={a.matchScore} size={40} /> : <span className="size-10" />}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-800">{a.studentName}</p>
                        <p className="truncate text-xs text-slate-500">
                          {a.jobTitle} · {relativeTime(a.createdAt)}
                        </p>
                      </div>
                      {meta && <Badge tone={meta.tone}>{meta.label}</Badge>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-5 py-6 text-sm text-slate-500">No applications yet.</p>
          )}
        </Card>
      </div>
    </>
  );
}
