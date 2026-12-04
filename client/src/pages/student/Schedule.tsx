import { useState } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, BookOpen, CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Badge, Card, CardHeader, PageHeader, StatCard } from '../../components/ui/Card';
import { EmptyState, ErrorState, Notice, PageLoader } from '../../components/ui/Feedback';
import { Checkbox, Input, Select, Textarea } from '../../components/ui/Form';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';
import { Tabs } from '../../components/ui/Tabs';
import { CalendarLegend, WeekCalendar } from '../../components/schedule/WeekCalendar';
import { TimeBlockFields, cleanBlock, emptyBlock } from '../../components/schedule/TimeBlockForm';
import { useAsync } from '../../hooks/useAsync';
import { errorMessage, fieldErrors } from '../../services/api';
import { scheduleService, type AcademicInput, type AvailabilityInput } from '../../services/scheduleService';
import type { AcademicEntry, AvailabilityEntry } from '../../types';
import { addDaysStr, dateLabel, describeBlock, hoursLabel, mondayOf, todayStr } from '../../utils/format';

const TYPE_OPTIONS = [
  { value: 'class', label: 'Class / lecture' },
  { value: 'lab', label: 'Lab / practical' },
  { value: 'exam', label: 'Exam' },
  { value: 'other', label: 'Other commitment' },
];

const newAcademic = (): AcademicInput => ({ ...emptyBlock(), title: '', type: 'class', isMandatory: true, location: '', notes: '' });
const newAvailability = (): AvailabilityInput => ({ ...emptyBlock(), kind: 'available', note: '', startTime: '14:00', endTime: '20:00' });

export default function SchedulePage() {
  const [weekStart, setWeekStart] = useState(mondayOf(todayStr()));
  const week = useAsync(() => scheduleService.week(weekStart), [weekStart]);
  const academic = useAsync(() => scheduleService.academic(), []);
  const availability = useAsync(() => scheduleService.availability(), []);
  const [tab, setTab] = useState<'academic' | 'availability'>('academic');

  const [editing, setEditing] = useState<{ kind: 'academic'; id?: string; value: AcademicInput } | { kind: 'availability'; id?: string; value: AvailabilityInput } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<{ kind: 'academic' | 'availability'; id: string; label: string } | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);

  const refreshAll = () => {
    week.reload();
    academic.reload();
    availability.reload();
  };

  const save = async () => {
    if (!editing) return;
    setSaving(true);
    setErrors({});
    try {
      if (editing.kind === 'academic') {
        const body = cleanBlock(editing.value);
        if (editing.id) await scheduleService.updateAcademic(editing.id, body);
        else await scheduleService.addAcademic(body);
      } else {
        const body = cleanBlock(editing.value);
        if (editing.id) await scheduleService.updateAvailability(editing.id, body);
        else await scheduleService.addAvailability(body);
      }
      toast.success('Schedule saved');
      setEditing(null);
      refreshAll();
    } catch (err) {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusyDelete(true);
    try {
      if (deleting.kind === 'academic') await scheduleService.removeAcademic(deleting.id);
      else await scheduleService.removeAvailability(deleting.id);
      toast.success('Entry deleted');
      setDeleting(null);
      refreshAll();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyDelete(false);
    }
  };

  const editAcademic = (a?: AcademicEntry) => {
    setErrors({});
    if (!a) return setEditing({ kind: 'academic', value: newAcademic() });
    const { _id, ...rest } = a;
    setEditing({ kind: 'academic', id: _id, value: { ...rest, daysOfWeek: rest.daysOfWeek || [] } });
  };
  const editAvailability = (a?: AvailabilityEntry) => {
    setErrors({});
    if (!a) return setEditing({ kind: 'availability', value: newAvailability() });
    const { _id, ...rest } = a;
    setEditing({ kind: 'availability', id: _id, value: { ...rest, daysOfWeek: rest.daysOfWeek || [] } });
  };

  const weekData = week.data;
  const conflicts = weekData?.conflicts.filter((c) => !c.compatible || c.warnings.length || c.blockedDates.length) || [];

  return (
    <>
      <PageHeader
        title="Schedule"
        subtitle="Your timetable decides which shifts you can see. Mandatory classes and exams block clashing shifts; optional ones only add a warning."
        actions={
          <>
            <Button variant="outline" icon={<BookOpen className="size-4" />} onClick={() => editAcademic()}>
              Add class / exam
            </Button>
            <Button icon={<CalendarClock className="size-4" />} onClick={() => editAvailability()}>
              Add availability
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setWeekStart(addDaysStr(weekStart, -7))} aria-label="Previous week" icon={<ChevronLeft className="size-4" />} />
          <Button variant="outline" size="sm" onClick={() => setWeekStart(mondayOf(todayStr()))}>
            This week
          </Button>
          <Button variant="outline" size="sm" onClick={() => setWeekStart(addDaysStr(weekStart, 7))} aria-label="Next week" icon={<ChevronRight className="size-4" />} />
          <span className="ml-2 text-sm font-medium text-slate-700">
            {dateLabel(weekStart, { day: 'numeric', month: 'short' })} – {dateLabel(addDaysStr(weekStart, 6), { day: 'numeric', month: 'short', year: 'numeric' })}
          </span>
        </div>
        <CalendarLegend />
      </div>

      {week.error ? (
        <ErrorState message={week.error} onRetry={week.reload} />
      ) : !weekData ? (
        <PageLoader />
      ) : (
        <>
          <WeekCalendar weekStart={weekStart} events={weekData.events} />
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <StatCard label="Class hours this week" value={hoursLabel(weekData.totals.classHours)} />
            <StatCard label="Work hours this week" value={hoursLabel(weekData.totals.workHours)} />
            <StatCard label="Clashes this week" value={weekData.events.filter((e) => e.source === 'shift' && e.conflict).length} hint="Shift times that overlap a class, exam or unavailable time" />
          </div>
          {conflicts.length > 0 && (
            <Card className="mt-4">
              <CardHeader title="Shift checks" subtitle="Accepted shifts compared with your current timetable" icon={<AlertTriangle className="size-5" />} />
              <ul className="divide-y divide-slate-100">
                {conflicts.map((c) => (
                  <li key={c.shiftId} className="px-5 py-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-slate-800">
                        {c.jobTitle} — {c.shiftTitle}
                      </span>
                      {c.compatible ? <Badge tone="warning">Check dates</Badge> : <Badge tone="danger" icon={<AlertTriangle className="size-3.5" />}>Conflict</Badge>}
                    </div>
                    <ul className="mt-1 space-y-0.5 text-slate-600">
                      {c.conflicts.map((x, i) => (
                        <li key={i}>
                          • Clashes with <span className="font-medium">{x.withTitle}</span> ({x.withType}) {x.when}
                        </li>
                      ))}
                      {c.blockedDates.length > 0 && <li>• You can't work on: {c.blockedDates.map((d) => dateLabel(d)).join(', ')}</li>}
                      {c.warnings.map((w, i) => (
                        <li key={`w${i}`} className="text-amber-700">
                          • {w}
                        </li>
                      ))}
                    </ul>
                    {!c.compatible && <p className="mt-1 text-xs text-slate-500">Talk to your employer about changing this shift, or drop it from My shifts.</p>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      <div className="mt-8 mb-4">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'academic', label: 'Classes & exams', count: academic.data?.items.length },
            { value: 'availability', label: 'Availability', count: availability.data?.items.length },
          ]}
        />
      </div>

      {tab === 'academic' &&
        (academic.error ? (
          <ErrorState message={academic.error} onRetry={academic.reload} />
        ) : !academic.data ? (
          <PageLoader />
        ) : academic.data.items.length === 0 ? (
          <EmptyState icon={<BookOpen className="size-6" />} title="No classes yet" description="Add your lectures, labs and exam dates." action={<Button onClick={() => editAcademic()} icon={<Plus className="size-4" />}>Add class</Button>} />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {academic.data.items.map((a) => (
              <Card key={a._id} className="flex items-start gap-3 p-4">
                <span className={`mt-1 h-10 w-1.5 shrink-0 rounded-full ${a.type === 'exam' ? 'bg-event-exam' : a.type === 'other' ? 'bg-slate-400' : 'bg-event-class'}`} aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-slate-800">{a.title}</p>
                    <Badge tone="neutral">{TYPE_OPTIONS.find((t) => t.value === a.type)?.label}</Badge>
                    {a.isMandatory ? <Badge tone="brand">Mandatory</Badge> : <Badge tone="muted">Optional</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{describeBlock(a)}</p>
                  {a.location && <p className="text-xs text-slate-500">{a.location}</p>}
                </div>
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm" aria-label={`Edit ${a.title}`} onClick={() => editAcademic(a)} icon={<Pencil className="size-4" />} />
                  <Button variant="ghost" size="sm" aria-label={`Delete ${a.title}`} onClick={() => setDeleting({ kind: 'academic', id: a._id, label: a.title })} icon={<Trash2 className="size-4 text-rose-500" />} />
                </div>
              </Card>
            ))}
          </div>
        ))}

      {tab === 'availability' &&
        (availability.error ? (
          <ErrorState message={availability.error} onRetry={availability.reload} />
        ) : !availability.data ? (
          <PageLoader />
        ) : availability.data.items.length === 0 ? (
          <EmptyState
            icon={<CalendarClock className="size-6" />}
            title="No availability added"
            description="Tell us when you are free to work. Without it, any time outside classes counts as available (with a lower availability score)."
            action={<Button onClick={() => editAvailability()} icon={<Plus className="size-4" />}>Add availability</Button>}
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {availability.data.items.map((a) => (
              <Card key={a._id} className="flex items-start gap-3 p-4">
                {a.kind === 'available' ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" /> : <AlertTriangle className="mt-0.5 size-5 shrink-0 text-slate-400" />}
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-800">{a.kind === 'available' ? 'Available to work' : 'Unavailable'}</p>
                  <p className="text-sm text-slate-600">{describeBlock(a)}</p>
                  {a.note && <p className="text-xs text-slate-500">{a.note}</p>}
                </div>
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm" aria-label="Edit availability" onClick={() => editAvailability(a)} icon={<Pencil className="size-4" />} />
                  <Button variant="ghost" size="sm" aria-label="Delete availability" onClick={() => setDeleting({ kind: 'availability', id: a._id, label: describeBlock(a) })} icon={<Trash2 className="size-4 text-rose-500" />} />
                </div>
              </Card>
            ))}
          </div>
        ))}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.kind === 'academic' ? (editing.id ? 'Edit class / exam' : 'Add class / exam') : editing?.id ? 'Edit availability' : 'Add availability'}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button onClick={save} loading={saving}>
              Save
            </Button>
          </>
        }
      >
        {editing?.kind === 'academic' && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Title" required value={editing.value.title} onChange={(e) => setEditing({ ...editing, value: { ...editing.value, title: e.target.value } })} error={errors.title} placeholder="e.g. Data Structures lecture" />
              <Select label="Type" value={editing.value.type} options={TYPE_OPTIONS} onChange={(e) => setEditing({ ...editing, value: { ...editing.value, type: e.target.value as AcademicEntry['type'], recurrence: e.target.value === 'exam' ? 'once' : editing.value.recurrence } })} />
            </div>
            <TimeBlockFields value={editing.value} onChange={(b) => setEditing({ ...editing, value: { ...editing.value, ...b } })} errors={errors} />
            <Input label="Room / location (optional)" value={editing.value.location || ''} onChange={(e) => setEditing({ ...editing, value: { ...editing.value, location: e.target.value } })} />
            <Checkbox label="Mandatory" description="Mandatory entries block clashing shifts. Optional ones only show a warning." checked={editing.value.isMandatory !== false} onChange={(e) => setEditing({ ...editing, value: { ...editing.value, isMandatory: e.target.checked } })} />
            <Textarea label="Notes (optional)" rows={2} value={editing.value.notes || ''} onChange={(e) => setEditing({ ...editing, value: { ...editing.value, notes: e.target.value } })} />
          </div>
        )}
        {editing?.kind === 'availability' && (
          <div className="space-y-4">
            <Select
              label="Type"
              value={editing.value.kind}
              options={[
                { value: 'available', label: 'I am available to work' },
                { value: 'unavailable', label: 'I am NOT available (blocks shifts)' },
              ]}
              onChange={(e) => setEditing({ ...editing, value: { ...editing.value, kind: e.target.value as AvailabilityEntry['kind'] } })}
            />
            <TimeBlockFields value={editing.value} onChange={(b) => setEditing({ ...editing, value: { ...editing.value, ...b } })} errors={errors} />
            <Input label="Note (optional)" value={editing.value.note || ''} onChange={(e) => setEditing({ ...editing, value: { ...editing.value, note: e.target.value } })} />
            {editing.value.kind === 'unavailable' && <Notice tone="info">Unavailable times are treated like mandatory commitments — clashing shifts will be hidden.</Notice>}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        loading={busyDelete}
        danger
        title="Delete entry?"
        confirmLabel="Delete"
        message={
          <>
            Delete <span className="font-medium">{deleting?.label}</span>? Your recommendations will be recalculated.
          </>
        }
      />
    </>
  );
}
