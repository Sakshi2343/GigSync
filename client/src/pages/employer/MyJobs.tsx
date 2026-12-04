import { useState } from 'react';
import { Link } from 'react-router';
import toast from 'react-hot-toast';
import { Briefcase, Eye, Pencil, PlusCircle, Sparkles, Trash2, Users } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Badge, Card, PageHeader } from '../../components/ui/Card';
import { EmptyState, ErrorState, PageLoader } from '../../components/ui/Feedback';
import { ConfirmDialog } from '../../components/ui/Modal';
import { useAsync } from '../../hooks/useAsync';
import { errorMessage } from '../../services/api';
import { jobService, type MyJob } from '../../services/jobService';
import { categoryLabel } from '../../utils/constants';
import { pay, relativeTime } from '../../utils/format';

export default function MyJobsPage() {
  const { data, error, loading, reload } = useAsync(() => jobService.mine(), []);
  const [deleting, setDeleting] = useState<MyJob | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (loading && !data) return <PageLoader />;
  if (error || !data) return <ErrorState message={error || 'Could not load jobs'} onRetry={reload} />;

  const toggleStatus = async (job: MyJob) => {
    setBusy(job.id);
    try {
      await jobService.update(job.id, { status: job.status === 'open' ? 'closed' : 'open' });
      toast.success(job.status === 'open' ? 'Job closed to new applications' : 'Job reopened');
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(deleting.id);
    try {
      await jobService.remove(deleting.id);
      toast.success('Job deleted');
      setDeleting(null);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader title="My jobs" subtitle="Create, edit and close your job posts." actions={<Button to="/employer/jobs/new" icon={<PlusCircle className="size-4" />}>Post a job</Button>} />
      {data.jobs.length === 0 ? (
        <EmptyState icon={<Briefcase className="size-6" />} title="No jobs posted" description="Post a job with one or more shifts to start receiving applications." action={<Button to="/employer/jobs/new">Post a job</Button>} />
      ) : (
        <div className="grid gap-4">
          {data.jobs.map((job) => (
            <Card key={job.id} className="p-5">
              <div className="flex flex-wrap items-start gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/jobs/${job.id}`} className="text-lg font-semibold text-brand-900 hover:text-brand-600">
                      {job.title}
                    </Link>
                    {job.status === 'open' ? <Badge tone="success">Open</Badge> : <Badge tone="muted">Closed</Badge>}
                  </div>
                  <p className="text-sm text-slate-500">
                    {categoryLabel(job.category)} · {pay(job)} · {job.isRemote ? 'Remote' : job.city || 'No location'} · posted {relativeTime(job.createdAt)}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-4 text-sm text-slate-600">
                    <span>
                      <span className="font-semibold text-slate-800">{job.applicants}</span> applicants
                    </span>
                    <span>
                      <span className="font-semibold text-slate-800">{job.applicationsByStatus.applied || 0}</span> to review
                    </span>
                    <span>
                      <span className="font-semibold text-slate-800">{job.applicationsByStatus.hired || 0}</span> hired
                    </span>
                    <span>
                      Shifts: <span className="font-semibold text-slate-800">{job.shiftSlotsFilled}/{job.shiftSlots}</span> spots filled ({job.shiftCount ?? 0} shift{job.shiftCount === 1 ? '' : 's'})
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button to={`/employer/jobs/${job.id}/applicants`} size="sm" icon={<Users className="size-4" />}>
                    Applicants
                  </Button>
                  <Button to={`/employer/jobs/${job.id}/candidates`} size="sm" variant="accent" icon={<Sparkles className="size-4" />}>
                    AI candidates
                  </Button>
                  <Button to={`/employer/jobs/${job.id}/edit`} size="sm" variant="outline" icon={<Pencil className="size-4" />}>
                    Edit
                  </Button>
                  <Button to={`/jobs/${job.id}`} size="sm" variant="ghost" icon={<Eye className="size-4" />} aria-label="View job" />
                  <Button size="sm" variant="ghost" loading={busy === job.id} onClick={() => toggleStatus(job)}>
                    {job.status === 'open' ? 'Close' : 'Reopen'}
                  </Button>
                  <Button size="sm" variant="ghost" aria-label="Delete job" onClick={() => setDeleting(job)} icon={<Trash2 className="size-4 text-rose-500" />} />
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        loading={busy === deleting?.id}
        danger
        title="Delete this job?"
        confirmLabel="Delete job"
        message={
          <>
            <span className="font-medium">{deleting?.title}</span>, its shifts and all its applications will be deleted. Applicants and hired students are notified. This cannot be undone — consider closing the job instead.
          </>
        }
      />
    </>
  );
}
