import { CheckCircle2, Info, Link2, XCircle } from 'lucide-react';
import type { BreakdownItem, FactorKey } from '../../types';
import { FACTOR_META, FACTOR_ORDER } from '../../utils/constants';
import { SkillChip } from '../ui/Card';

interface Props {
  breakdown: Record<FactorKey, BreakdownItem>;
  explanation?: string[];
  matchedSkills?: string[];
  missingSkills?: string[];
  relatedSkills?: { skill: string; via: string }[];
  compact?: boolean;
}

/** Explainable score: each factor's score, its weight and the points it contributed. */
export function MatchBreakdown({ breakdown, explanation = [], matchedSkills = [], missingSkills = [], relatedSkills = [], compact }: Props) {
  return (
    <div className="space-y-5">
      <ul className="space-y-3">
        {FACTOR_ORDER.filter((k) => breakdown[k]).map((key) => {
          const item = breakdown[key];
          const pct = Math.round(item.score * 100);
          return (
            <li key={key}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium text-slate-700" title={FACTOR_META[key].description}>
                  {FACTOR_META[key].label}
                  <span className="ml-1.5 text-xs font-normal text-slate-400">weight {Math.round(item.weight * 100)}%</span>
                </span>
                <span className="tabular-nums text-slate-600">
                  {pct}% <span className="text-xs text-slate-400">· {item.points.toFixed(1)} pts</span>
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-brand-100" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${FACTOR_META[key].label} score`}>
                <div className="h-full rounded-full bg-brand-600 transition-[width] duration-700" style={{ width: `${pct}%` }} />
              </div>
            </li>
          );
        })}
      </ul>

      {!compact && (matchedSkills.length > 0 || missingSkills.length > 0 || relatedSkills.length > 0) && (
        <div className="space-y-2.5 text-sm">
          {matchedSkills.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="size-3.5" /> You have
              </span>
              {matchedSkills.map((s) => (
                <SkillChip key={s} skill={s} tone="match" />
              ))}
            </div>
          )}
          {relatedSkills.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                <Link2 className="size-3.5" /> Related
              </span>
              {relatedSkills.map((r) => (
                <span key={r.skill} title={`Related to your skill "${r.via}"`}>
                  <SkillChip skill={`${r.skill} ≈ ${r.via}`} tone="related" />
                </span>
              ))}
            </div>
          )}
          {missingSkills.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                <XCircle className="size-3.5" /> Missing
              </span>
              {missingSkills.map((s) => (
                <SkillChip key={s} skill={s} tone="missing" />
              ))}
            </div>
          )}
        </div>
      )}

      {explanation.length > 0 && (
        <div className="rounded-xl bg-surface p-4">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <Info className="size-3.5" /> Why this score
          </p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
            {explanation.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
