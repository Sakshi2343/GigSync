import { useState } from 'react';
import { Link } from 'react-router';
import toast from 'react-hot-toast';
import { CalendarCheck } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Badge, Card, CardHeader, PageHeader } from '../../components/ui/Card';
import { EmptyState, ErrorState, PageLoader } from '../../components/ui/Feedback';
import { ConfirmDialog } from '../../components/ui/Modal';
import { useAsync } from '../../hooks/useAsync';
import { errorMessage } from '../../services/api';
import { jobService } from '../../services/jobService';
import { dateLabel, describeBlock, hoursLabel, pay, timeRange } from '../../utils/format';

export default function ShiftsPage() {
  const { data, error, loading, reload } = useAsync(() => jobService.myShifts(), []);
  const [dropping, setDropping] = useState<{ id: string; label: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading && !data) return <PageLoader />;
  if (error || !data) return <ErrorState message={error || 'Could not load shifts'} onRetry={reload} />;

  const drop = async () => {
    if (!dropping) return;
    setBusy(true);
    try {
      await jobService.dropShift(dropping.id);
      toast.success('You have left this shift. The employer has been notified.');
      setDropping(null);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const totalWeekly = data.shifts.reduce((s, x) => s + x.weeklyHours, 0);

  return (
    <>
      <PageHeader title="My shifts" subtitle={`Shifts you have accepted · about ${hoursLabel(totalWeekly)} per week in total`} actions={<Button variant="outline" to="/student/schedule">View calendar</Button>} />
      {data.shifts.length === 0 ? (
        <EmptyState icon={<CalendarCheck className="size-6" />} title="No accepted shifts yet" description="When you accept an offer, its shifts show up here and in your calendar." action={<Button to="/student/applications">Check applications</Button>} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="space-y-3 lg:col-span-3">
            {data.shifts.map((s) => (
              <Card key={s.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    {s.job ? (
                      <Link to={`/jobs/${s.job.id}`} className="text-lg font-semibold text-brand-900 hover:text-brand-600">
                        {s.job.title}
                      </Link>
                    ) : (
                      <span className="text-lg font-semibold">Job</span>
                    )}
                    <p className="text-sm text-slate-500">
                      {s.job?.companyName} {s.job && `· ${pay({ payType: s.job.payType as 'hourly' | 'monthly', hourlyWage: s.job.hourlyWage, monthlySalary: s.job.monthlySalary, currency: s.job.currency })}`}
                    </p>
                  </div>
                  {!s.isActive && <Badge tone="muted">Paused by employer</Badge>}
                </div>
                <p className="mt-3 font-medium text-slate-800">{s.title}</p>
                <p className="text-sm text-slate-600">{describeBlock(s)}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {hoursLabel(s.hoursPerOccurrence)} per shift · {hoursLabel(s.weeklyHours)} per week
                </p>
                <Button variant="ghost" size="sm" className="mt-3 text-rose-600" onClick={() => setDropping({ id: s.id, label: `${s.job?.title || ''} — ${s.title}` })}>
                  Leave this shift
                </Button>
              </Card>
            ))}
          </div>
          <Card className="self-start lg:col-span-2">
            <CardHeader title="Next 14 days" />
            {data.upcoming.length ? (
              <ul className="divide-y divide-slate-100">
                {data.upcoming.map((u, i) => (
                  <li key={`${u.shiftId}-${u.date}-${i}`} className="flex items-center gap-3 px-5 py-3 text-sm">
                    <span className="w-20 shrink-0 font-medium text-slate-700">{dateLabel(u.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                    <span className="min-w-0 flex-1 truncate text-slate-600">
                      {u.jobTitle} · {timeRange(u.startTime, u.endTime)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-sm text-slate-500">No shifts in the next two weeks.</p>
            )}
          </Card>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(dropping)}
        onClose={() => setDropping(null)}
        onConfirm={drop}
        loading={busy}
        danger
        title="Leave this shift?"
        confirmLabel="Leave shift"
        message={
          <>
            You will be removed from <span className="font-medium">{dropping?.label}</span> and the employer will be notified.
          </>
        }
      />
    </>
  );
}
