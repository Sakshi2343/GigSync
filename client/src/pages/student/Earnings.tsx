import { useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, Calculator, Info, Wallet } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, PageHeader, StatCard } from '../../components/ui/Card';
import { EmptyState, ErrorState, Notice, PageLoader } from '../../components/ui/Feedback';
import { Input } from '../../components/ui/Form';
import { EarningsChart } from '../../components/charts/EarningsChart';
import { useAsync } from '../../hooks/useAsync';
import { errorMessage } from '../../services/api';
import { earningsService } from '../../services/miscService';
import { dateLabel, hoursLabel, money, mondayOf, todayStr } from '../../utils/format';

function Estimator({ currency }: { currency: string }) {
  const [wage, setWage] = useState('150');
  const [hours, setHours] = useState('12');
  const [result, setResult] = useState<{ weeklyEarnings: number; monthlyEarnings: number; formula: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      setResult(await earningsService.estimate(Number(wage), Number(hours)));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <CardHeader title="What-if calculator" subtitle="Estimate earnings for a job before you apply" icon={<Calculator className="size-5" />} />
      <form onSubmit={submit} className="space-y-4 p-5">
        <div className="grid grid-cols-2 gap-3">
          <Input label="Pay per hour" type="number" min={0} value={wage} onChange={(e) => setWage(e.target.value)} />
          <Input label="Hours per week" type="number" min={0} max={80} value={hours} onChange={(e) => setHours(e.target.value)} />
        </div>
        <Button type="submit" variant="outline" loading={busy}>
          Calculate
        </Button>
        {result && (
          <div className="rounded-xl bg-surface p-4 text-sm">
            <p>
              Weekly: <span className="font-semibold text-slate-900">{money(result.weeklyEarnings, currency)}</span>
            </p>
            <p>
              Monthly: <span className="font-semibold text-slate-900">{money(result.monthlyEarnings, currency)}</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">{result.formula}</p>
          </div>
        )}
      </form>
    </Card>
  );
}

export default function EarningsPage() {
  const { data, error, loading, reload } = useAsync(() => earningsService.summary(), []);
  if (loading && !data) return <PageLoader />;
  if (error || !data) return <ErrorState message={error || 'Could not load earnings'} onRetry={reload} />;
  const thisMonday = mondayOf(todayStr());

  return (
    <>
      <PageHeader title="Earnings" subtitle="Estimated from the shifts you have accepted. GigSync does not process payments or payroll." />
      <Notice tone="info" icon={<Info className="size-4" />}>
        {data.note}
      </Notice>
      {data.skippedDates && data.skippedDates.length > 0 && (
        <div className="mt-3">
          <Notice tone="warning" icon={<AlertTriangle className="size-4" />}>
            Not counted: shifts on {data.skippedDates.map((d) => dateLabel(d, { weekday: 'short', day: 'numeric', month: 'short' })).join(', ')} clash with an exam or other mandatory commitment. Ask your employer for leave on these dates.
          </Notice>
        </div>
      )}
      {data.overWeeklyLimit && (
        <div className="mt-3">
          <Notice tone="warning" icon={<AlertTriangle className="size-4" />}>
            Your accepted shifts add up to {hoursLabel(data.typical.weeklyHours)} a week, more than your limit of {data.maxHoursPerWeek} hours.
          </Notice>
        </div>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="This week" value={money(data.thisWeek.earnings, data.currency)} hint={`${hoursLabel(data.thisWeek.hours)} scheduled`} icon={<Wallet className="size-5" />} />
        <StatCard label="This month" value={money(data.thisMonth.earnings, data.currency)} hint={`${hoursLabel(data.thisMonth.hours)} scheduled`} />
        <StatCard label="Typical week" value={money(data.typical.weeklyEarnings, data.currency)} hint={`${hoursLabel(data.typical.weeklyHours)} of recurring shifts`} />
        <StatCard label="Typical month" value={money(data.typical.monthlyEarnings, data.currency)} hint="Typical week × 52 ÷ 12" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Estimated weekly earnings" subtitle="Next 8 weeks, from accepted shifts" />
          <div className="p-5">
            {data.weeks.some((w) => w.earnings > 0) ? (
              <EarningsChart weeks={data.weeks} currency={data.currency} currentWeek={thisMonday} />
            ) : (
              <EmptyState icon={<Wallet className="size-6" />} title="No scheduled earnings yet" description="Accept an offer to see your estimated earnings here." />
            )}
          </div>
        </Card>
        <Estimator currency={data.currency} />
      </div>

      {data.byJob.length > 0 && (
        <Card className="mt-6">
          <CardHeader title="By job" />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-2.5 font-medium">Job</th>
                  <th className="px-5 py-2.5 text-right font-medium">Rate</th>
                  <th className="px-5 py-2.5 text-right font-medium">Typical hours / week</th>
                  <th className="px-5 py-2.5 text-right font-medium">This week</th>
                  <th className="px-5 py-2.5 text-right font-medium">This month</th>
                </tr>
              </thead>
              <tbody>
                {data.byJob.map((j) => (
                  <tr key={j.jobId} className="border-b border-slate-50">
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-800">{j.title}</p>
                      <p className="text-xs text-slate-500">
                        {j.companyName} · {j.shiftCount} shift{j.shiftCount === 1 ? '' : 's'}
                      </p>
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">
                      {money(j.hourlyRate, data.currency)}/h
                      {j.rateIsEstimated && <span className="block text-xs text-slate-400">from monthly salary</span>}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">{hoursLabel(j.typicalWeeklyHours)}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{money(j.weekEarnings, data.currency)}</td>
                    <td className="px-5 py-3 text-right font-medium tabular-nums">{money(j.monthEarnings, data.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
