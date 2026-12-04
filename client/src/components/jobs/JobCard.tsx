import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Bookmark, BookmarkCheck, Building2, Clock, MapPin, Wifi } from 'lucide-react';
import type { ApplicationStatus, JobSummary } from '../../types';
import { STATUS_META, categoryLabel } from '../../utils/constants';
import { pay, relativeTime, travelLabel } from '../../utils/format';
import { Badge, SkillChip } from '../ui/Card';
import { MatchScore } from './MatchScore';

interface Props {
  job: JobSummary;
  score?: number;
  description?: string;
  distanceKm?: number | null;
  travelMinutes?: number | null;
  travelSource?: 'google' | 'estimate' | null;
  saved?: boolean;
  onToggleSave?: () => void;
  applicationStatus?: ApplicationStatus | null;
  matchedSkills?: string[];
  footer?: ReactNode;
  highlight?: string;
}

export function JobCard({ job, score, description, distanceKm, travelMinutes, travelSource, saved, onToggleSave, applicationStatus, matchedSkills, footer, highlight }: Props) {
  const matched = new Set(matchedSkills || []);
  return (
    <article className="group relative flex flex-col rounded-2xl border border-slate-100 bg-white p-5 shadow-card transition hover:border-brand-200 hover:shadow-pop">
      <div className="flex items-start gap-4">
        {score !== undefined && <MatchScore score={score} />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">{categoryLabel(job.category)}</Badge>
            {applicationStatus && <Badge tone={STATUS_META[applicationStatus].tone}>{STATUS_META[applicationStatus].label}</Badge>}
            {job.status === 'closed' && <Badge tone="muted">Closed</Badge>}
            {highlight && <Badge tone="accent">{highlight}</Badge>}
          </div>
          <h3 className="mt-2 text-lg font-semibold leading-snug">
            <Link to={`/jobs/${job.id}`} className="after:absolute after:inset-0 hover:text-brand-600 focus:outline-none">
              {job.title}
            </Link>
          </h3>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-500">
            <Building2 className="size-4" aria-hidden /> {job.companyName || 'Company'}
          </p>
        </div>
        {onToggleSave && (
          <button
            type="button"
            onClick={onToggleSave}
            className="relative z-10 rounded-lg p-2 text-slate-400 hover:bg-accent-50 hover:text-accent-600"
            aria-label={saved ? 'Remove from saved jobs' : 'Save job'}
            aria-pressed={saved}
          >
            {saved ? <BookmarkCheck className="size-5 text-accent-600" /> : <Bookmark className="size-5" />}
          </button>
        )}
      </div>

      {description && <p className="mt-3 line-clamp-2 text-sm text-slate-600">{description}</p>}

      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-slate-600">
        <span className="font-semibold text-brand-800">{pay(job)}</span>
        <span className="inline-flex items-center gap-1">
          {job.isRemote ? <Wifi className="size-4 text-slate-400" aria-hidden /> : <MapPin className="size-4 text-slate-400" aria-hidden />}
          {job.isRemote ? 'Remote' : job.city || 'Location not set'}
          {!job.isRemote && distanceKm != null && (
            <span className="text-slate-500" title={travelSource === 'google' ? 'Google Maps travel time' : 'Estimated straight-line distance and average city speed'}>
              · {travelLabel(travelMinutes, distanceKm)}
              {travelSource === 'estimate' ? ' (est.)' : ''}
            </span>
          )}
        </span>
        {job.shiftCount !== undefined && (
          <span className="inline-flex items-center gap-1">
            <Clock className="size-4 text-slate-400" aria-hidden /> {job.shiftCount} shift{job.shiftCount === 1 ? '' : 's'}
          </span>
        )}
        <span className="text-slate-400">{relativeTime(job.createdAt)}</span>
      </div>

      {job.requiredSkills.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {job.requiredSkills.slice(0, 6).map((s) => (
            <SkillChip key={s} skill={s} tone={matched.has(s) ? 'match' : 'neutral'} />
          ))}
          {job.requiredSkills.length > 6 && <span className="text-xs text-slate-400">+{job.requiredSkills.length - 6} more</span>}
        </div>
      )}
      {footer && <div className="relative z-10 mt-4 border-t border-slate-100 pt-4">{footer}</div>}
    </article>
  );
}
