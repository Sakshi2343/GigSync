import { useState } from 'react';
import { Link } from 'react-router';
import toast from 'react-hot-toast';
import { CheckCircle2, ClipboardList, Clock, XCircle } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Badge, Card, PageHeader } from '../../components/ui/Card';
import { EmptyState, ErrorState, Notice, PageLoader } from '../../components/ui/Feedback';
import { ConfirmDialog } from '../../components/ui/Modal';
import { Tabs } from '../../components/ui/Tabs';
import { MatchScore } from '../../components/jobs/MatchScore';
import { useAsync } from '../../hooks/useAsync';
import { errorMessage } from '../../services/api';
import { jobService } from '../../services/jobService';
import type { ApplicationStatus, StudentApplication } from '../../types';
import { STATUS_META } from '../../utils/constants';
import { dateTimeLabel, describeBlock, pay } from '../../utils/format';

type Filter = 'active' | 'offers' | 'hired' | 'closed' | 'all';
const GROUPS: Record<Filter, ApplicationStatus[] | null> = {
  active: ['applied', 'shortlisted'],
  offers: ['offered'],
  hired: ['hired'],
  closed: ['declined', 'rejected', 'withdrawn'],
  all: null,
};

const STEPS: ApplicationStatus[] = ['applied', 'shortlisted', 'offered', 'hired'];

function Progress({ status }: { status: ApplicationStatus }) {
  if (['declined', 'rejected', 'withdrawn'].includes(status)) return null;
  const idx = STEPS.indexOf(status);
  return (
    <ol className="mt-4 flex items-center gap-1" aria-label="Application progress">
      {STEPS.map((s, i) => (
        <li key={s} className="flex flex-1 flex-col gap-1">
          <span className={`h-1.5 rounded-full ${i <= idx ? 'bg-brand-600' : 'bg-brand-100'}`} />
          <span className={`text-[11px] ${i <= idx ? 'font-medium text-slate-700' : 'text-slate-400'}`}>{STATUS_META[s].label}</span>
        </li>
      ))}
    </ol>
  );
}

export default function ApplicationsPage() {
  const { data, error, loading, reload } = useAsync(() => jobService.myApplications(), []);
  const [filter, setFilter] = useState<Filter>('active');
  const [busy, setBusy] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState<StudentApplication | null>(null);
  const [declining, setDeclining] = useState<StudentApplication | null>(null);

  if (loading && !data) return <PageLoader />;
  if (error || !data) return <ErrorState message={error || 'Could not load applications'} onRetry={reload} />;

  const apps = data.applications;
  const count = (f: Filter) => (GROUPS[f] ? apps.filter((a) => GROUPS[f]!.includes(a.status)).length : apps.length);
  const shown = GROUPS[filter] ? apps.filter((a) => GROUPS[filter]!.includes(a.status)) : apps;

  const respond = async (app: StudentApplication, accept: boolean) => {
    setBusy(app.id);
    try {
      await jobService.respond(app.id, accept);
      toast.success(accept ? 'Offer accepted — the shifts are now in your schedule.' : 'Offer declined');
      setDeclining(null);
      window.dispatchEvent(new Event('gigsync:notifications'));
      reload();
    } catch (err) {
      toast.error(errorMessage(err), { duration: 6000 });
    } finally {
      setBusy(null);
    }
  };

  const withdraw = async () => {
    if (!withdrawing) return;
    setBusy(withdrawing.id);
    try {
      await jobService.withdraw(withdrawing.id);
      toast.success('Application withdrawn');
      setWithdrawing(null);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader title="Applications" subtitle="Track every application and respond to offers." />
      {count('offers') > 0 && (
        <div className="mb-4">
          <Notice tone="success" icon={<CheckCircle2 className="size-4" />}>
            You have {count('offers')} offer{count('offers') === 1 ? '' : 's'} waiting for your response.
          </Notice>
        </div>
      )}
      <div className="mb-5">
        <Tabs<Filter>
          value={filter}
          onChange={setFilter}
          tabs={[
            { value: 'active', label: 'In progress', count: count('active') },
            { value: 'offers', label: 'Offers', count: count('offers') },
            { value: 'hired', label: 'Hired', count: count('hired') },
            { value: 'closed', label: 'Closed', count: count('closed') },
            { value: 'all', label: 'All', count: apps.length },
          ]}
        />
      </div>

      {shown.length === 0 ? (
        <EmptyState icon={<ClipboardList className="size-6" />} title="Nothing here yet" description="Apply to jobs from your recommendations or the job search." action={<Button to="/student/recommendations">Find jobs</Button>} />
      ) : (
        <div className="grid gap-4">
          {shown.map((app) => {
            const meta = STATUS_META[app.status];
            const shifts = app.status === 'offered' || app.status === 'hired' ? (app.offeredShifts.length ? app.offeredShifts : app.requestedShifts) : app.requestedShifts;
            return (
              <Card key={app.id} className="p-5">
                <div className="flex flex-wrap items-start gap-4">
                  {app.matchScore !== null && <MatchScore score={app.matchScore} size={48} />}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {app.job ? (
                        <Link to={`/jobs/${app.job.id}`} className="text-lg font-semibold text-brand-900 hover:text-brand-600">
                          {app.job.title}
                        </Link>
                      ) : (
                        <span className="text-lg font-semibold text-slate-500">Job no longer available</span>
                      )}
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </div>
                    {app.job && (
                      <p className="text-sm text-slate-500">
                        {app.job.companyName} · {pay(app.job)} · {app.job.isRemote ? 'Remote' : app.job.city}
                      </p>
                    )}
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                      <Clock className="size-3.5" /> Applied {dateTimeLabel(app.createdAt)} · updated {dateTimeLabel(app.updatedAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {app.status === 'offered' && (
                      <>
                        <Button size="sm" loading={busy === app.id} icon={<CheckCircle2 className="size-4" />} onClick={() => respond(app, true)}>
                          Accept offer
                        </Button>
                        <Button size="sm" variant="outline" icon={<XCircle className="size-4" />} onClick={() => setDeclining(app)}>
                          Decline
                        </Button>
                      </>
                    )}
                    {['applied', 'shortlisted', 'offered', 'hired'].includes(app.status) && (
                      <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => setWithdrawing(app)}>
                        Withdraw
                      </Button>
                    )}
                  </div>
                </div>
                {shifts.length > 0 && (
                  <div className="mt-4 rounded-xl bg-surface p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{app.status === 'offered' ? 'Offered shifts' : app.status === 'hired' ? 'Your shifts' : 'Requested shifts'}</p>
                    <ul className="mt-1.5 space-y-1 text-sm text-slate-700">
                      {shifts.map((s) => (
                        <li key={s.id}>
                          <span className="font-medium">{s.title}</span> — {describeBlock(s)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <Progress status={app.status} />
                {app.statusHistory.length > 1 && (
                  <details className="mt-3 text-sm">
                    <summary className="cursor-pointer text-xs font-medium text-slate-500 hover:text-brand-600">Status history</summary>
                    <ul className="mt-2 space-y-1 border-l-2 border-brand-100 pl-3 text-xs text-slate-600">
                      {app.statusHistory.map((h, i) => (
                        <li key={i}>
                          <span className="font-medium">{STATUS_META[h.status]?.label || h.status}</span> · {dateTimeLabel(h.at)}
                          {h.note && <span className="text-slate-500"> — “{h.note}”</span>}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(withdrawing)}
        onClose={() => setWithdrawing(null)}
        onConfirm={withdraw}
        loading={busy === withdrawing?.id}
        danger
        title="Withdraw application?"
        confirmLabel="Withdraw"
        message={withdrawing?.status === 'hired' ? 'You are hired for this job. Withdrawing will also remove you from its shifts and notify the employer.' : 'The employer will no longer see this application.'}
      />
      <ConfirmDialog
        open={Boolean(declining)}
        onClose={() => setDeclining(null)}
        onConfirm={() => declining && respond(declining, false)}
        loading={busy === declining?.id}
        danger
        title="Decline offer?"
        confirmLabel="Decline offer"
        message="The employer will be notified. This cannot be undone."
      />
    </>
  );
}
