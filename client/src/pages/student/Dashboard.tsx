import { ArrowRight, Bookmark, CalendarCheck, ClipboardList, Gift, Sparkles, Wallet } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '../../components/ui/Button';
import { Badge, Card, CardHeader, PageHeader, StatCard } from '../../components/ui/Card';
import { EmptyState, ErrorState, PageLoader } from '../../components/ui/Feedback';
import { MatchScore } from '../../components/jobs/MatchScore';
import { useAsync } from '../../hooks/useAsync';
import { jobService } from '../../services/jobService';
import { studentService } from '../../services/studentService';
import { DAYS_SHORT } from '../../utils/constants';
import { dateLabel, hoursLabel, money, pay, timeRange } from '../../utils/format';

function TopMatches() {
  const { data, error, loading, reload } = useAsync(() => jobService.recommendations(), []);
  if (loading && !data) return <p className="px-5 py-6 text-sm text-slate-500">Finding your best matches…</p>;
  if (error) return <div className="p-5"><ErrorState title="Recommendations unavailable" message={error} onRetry={reload} /></div>;
  const top = data?.results.slice(0, 3) || [];
  if (!top.length)
    return (
      <div className="p-5">
        <EmptyState icon={<Sparkles className="size-6" />} title="No matches yet" description="Add skills, your timetable and your location to get recommendations." action={<Button to="/student/profile" size="sm">Complete profile</Button>} />
      </div>
    );
  return (
    <ul className="divide-y divide-slate-100">
      {top.map((r) => (
        <li key={r.job.id}>
          <Link to={`/jobs/${r.job.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-slate-50">
            <MatchScore score={r.score} size={48} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-slate-800">{r.job.title}</p>
              <p className="truncate text-sm text-slate-500">
                {r.job.companyName} · {pay(r.job)}
              </p>
            </div>
            <ArrowRight className="size-4 text-slate-400" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function StudentDashboard() {
  const { data, error, loading, reload } = useAsync(() => studentService.dashboard(), []);
  if (loading && !data) return <PageLoader />;
  if (error || !data) return <ErrorState message={error || 'Could not load your dashboard.'} onRetry={reload} />;
  const { stats, completion, upcomingShifts, academicWeek, earnings } = data;
  const classesByDay = academicWeek.reduce<Record<string, typeof academicWeek>>((acc, e) => {
    (acc[e.date] ||= []).push(e);
    return acc;
  }, {});

  return (
    <>
      <PageHeader eyebrow="Student dashboard" title={`Hi, ${data.user.name.split(' ')[0]} 👋`} subtitle="Here is what is happening with your applications and shifts." actions={<Button to="/student/recommendations" variant="accent" icon={<Sparkles className="size-4" />}>See jobs for you</Button>} />

      {completion.percent < 100 && (
        <Card className="mb-6 overflow-hidden">
          <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
            <div className="flex-1">
              <p className="font-semibold text-slate-800">Your profile is {completion.percent}% complete</p>
              <p className="mt-1 text-sm text-slate-500">Better profiles get better matches. Still missing: {completion.missing.map((m) => m.label).join(', ')}.</p>
              <div className="mt-3 h-2 rounded-full bg-brand-100" role="meter" aria-valuenow={completion.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Profile completion">
                <div className="h-full rounded-full bg-brand-600" style={{ width: `${completion.percent}%` }} />
              </div>
            </div>
            <Button to="/student/profile" variant="outline">
              Complete profile
            </Button>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Active applications" value={stats.activeApplications} icon={<ClipboardList className="size-5" />} hint={`${stats.totalApplications} in total`} />
        <StatCard label="Offers waiting" value={stats.offers} icon={<Gift className="size-5" />} hint={stats.offers ? 'Respond in Applications' : 'No pending offers'} />
        <StatCard label="Accepted shifts" value={stats.acceptedShifts} icon={<CalendarCheck className="size-5" />} hint={`${stats.hired} job${stats.hired === 1 ? '' : 's'} hired`} />
        <StatCard label="Estimated this week" value={money(earnings.thisWeek.earnings, earnings.currency)} icon={<Wallet className="size-5" />} hint={`${hoursLabel(earnings.thisWeek.hours)} scheduled · estimate only`} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="Upcoming shifts" subtitle="Next 7 days" action={<Link to="/student/shifts" className="text-sm font-medium text-brand-600 hover:underline">All shifts</Link>} />
          {upcomingShifts.length ? (
            <ul className="divide-y divide-slate-100">
              {upcomingShifts.map((s, i) => (
                <li key={`${s.shiftId}-${s.date}-${i}`} className="flex items-center gap-4 px-5 py-3.5">
                  <div className="w-14 shrink-0 rounded-xl bg-event-shift/15 py-1.5 text-center">
                    <p className="text-[11px] font-semibold uppercase text-slate-600">{DAYS_SHORT[s.dayOfWeek]}</p>
                    <p className="text-sm font-bold text-slate-800">{dateLabel(s.date, { day: 'numeric' })}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-800">{s.jobTitle || s.title}</p>
                    <p className="text-sm text-slate-500">
                      {s.title} · {timeRange(s.startTime, s.endTime)}
                    </p>
                  </div>
                  <Badge tone="neutral">{hoursLabel(s.hours)}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-5">
              <EmptyState icon={<CalendarCheck className="size-6" />} title="No shifts this week" description="Once an employer hires you and you accept, your shifts appear here." />
            </div>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Top matches" subtitle="Based on your profile and timetable" icon={<Sparkles className="size-5" />} />
          <TopMatches />
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="Classes this week" action={<Link to="/student/schedule" className="text-sm font-medium text-brand-600 hover:underline">Edit timetable</Link>} />
          {Object.keys(classesByDay).length ? (
            <ul className="divide-y divide-slate-100">
              {Object.entries(classesByDay).map(([date, items]) => (
                <li key={date} className="flex gap-4 px-5 py-3">
                  <p className="w-20 shrink-0 text-sm font-medium text-slate-500">{dateLabel(date, { weekday: 'short', day: 'numeric' })}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {items.map((c, i) => (
                      <span key={i} className={`rounded-lg border-l-4 px-2 py-1 text-xs ${c.kind === 'exam' ? 'border-event-exam bg-event-exam/10' : 'border-event-class bg-event-class/10'}`}>
                        <span className="font-medium">{c.title}</span> · {timeRange(c.startTime, c.endTime)}
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-5">
              <EmptyState title="No classes added" description="Add your timetable so GigSync can hide shifts that clash with class." action={<Button to="/student/schedule" size="sm">Add timetable</Button>} />
            </div>
          )}
        </Card>
        <Card className="p-5 lg:col-span-2">
          <h2 className="text-base font-semibold">Quick links</h2>
          <div className="mt-4 grid gap-2">
            {[
              { to: '/student/jobs', label: 'Search all jobs', icon: ArrowRight },
              { to: '/student/saved', label: `Saved jobs (${stats.savedJobs})`, icon: Bookmark },
              { to: '/student/resume', label: 'Upload or update résumé', icon: ArrowRight },
              { to: '/student/earnings', label: 'Earnings estimate', icon: Wallet },
            ].map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} className="flex items-center justify-between rounded-xl border border-slate-100 px-4 py-3 text-sm font-medium text-slate-700 hover:border-brand-200 hover:bg-brand-50/40">
                {label} <Icon className="size-4 text-slate-400" />
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
