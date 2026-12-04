import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Filter, Map as MapIcon, Search, X } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { PageHeader } from '../../components/ui/Card';
import { EmptyState, ErrorState, PageLoader } from '../../components/ui/Feedback';
import { Checkbox, Input, Select } from '../../components/ui/Form';
import { JobCard } from '../../components/jobs/JobCard';
import { JobMap } from '../../components/location/JobMap';
import { useAsync } from '../../hooks/useAsync';
import { useDebounce } from '../../hooks/useDebounce';
import { jobService, type JobSearchParams } from '../../services/jobService';
import { locationService } from '../../services/miscService';
import { DAYS_LONG, JOB_CATEGORIES, WEEK_ORDER } from '../../utils/constants';
import { pay, travelLabel } from '../../utils/format';
import { useSaveToggle } from './useSaveToggle';

export default function JobsPage() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const debouncedQ = useDebounce(q, 400);
  const [showFilters, setShowFilters] = useState(false);
  const [showMap, setShowMap] = useState(true);
  const toggleSave = useSaveToggle();
  const status = useAsync(() => locationService.status(), []);

  const filters: JobSearchParams = useMemo(
    () => ({
      q: params.get('q') || undefined,
      category: params.get('category') || undefined,
      city: params.get('city') || undefined,
      minWage: params.get('minWage') ? Number(params.get('minWage')) : undefined,
      remote: (params.get('remote') as 'true' | 'false' | null) || undefined,
      maxDistanceKm: params.get('maxDistanceKm') ? Number(params.get('maxDistanceKm')) : undefined,
      day: params.get('day') ? Number(params.get('day')) : undefined,
      sort: (params.get('sort') as JobSearchParams['sort']) || undefined,
      page: params.get('page') ? Number(params.get('page')) : 1,
      limit: 12,
    }),
    [params]
  );

  const setParam = (key: string, value?: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if ((params.get('q') || '') !== debouncedQ) setParam('q', debouncedQ.trim() || undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ]);

  const { data, error, loading, reload, setData } = useAsync(() => jobService.search(filters), [filters]);

  const activeCount = ['category', 'city', 'minWage', 'remote', 'maxDistanceKm', 'day'].filter((k) => params.get(k)).length;
  const points = (data?.items || [])
    .filter((j) => j.coordinates && !j.isRemote)
    .map((j) => ({ id: j.id, lat: j.coordinates!.lat, lng: j.coordinates!.lng, label: j.title, sublabel: [j.companyName, pay(j), travelLabel(j.travelMinutes, j.distanceKm)].filter(Boolean).join(' · ') }));

  return (
    <>
      <PageHeader title="Find jobs" subtitle="Search every open job. For a ranked list that respects your timetable, see “For you”." />

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by title, skill or description"
            aria-label="Search jobs"
            className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-200"
          />
        </div>
        <Select
          aria-label="Sort by"
          value={filters.sort || ''}
          onChange={(e) => setParam('sort', e.target.value)}
          options={[
            { value: 'distance', label: 'Nearest first' },
            { value: 'newest', label: 'Newest first' },
            { value: 'wage', label: 'Highest pay' },
          ]}
          placeholder="Sort: default"
          className="h-11 sm:w-48"
        />
        <Button variant={showFilters ? 'secondary' : 'outline'} className="h-11" icon={<Filter className="size-4" />} onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
          Filters{activeCount ? ` (${activeCount})` : ''}
        </Button>
        <Button variant="outline" className="h-11" icon={<MapIcon className="size-4" />} onClick={() => setShowMap((s) => !s)} aria-pressed={showMap}>
          Map
        </Button>
      </div>

      {showFilters && (
        <div className="mt-3 grid gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-6">
          <Select label="Category" value={filters.category || ''} onChange={(e) => setParam('category', e.target.value)} options={JOB_CATEGORIES} placeholder="Any" />
          <Input label="City" value={params.get('city') || ''} onChange={(e) => setParam('city', e.target.value)} placeholder="Any" />
          <Input label="Min pay / hour" type="number" min={0} value={params.get('minWage') || ''} onChange={(e) => setParam('minWage', e.target.value)} />
          <Select label="Max distance" value={params.get('maxDistanceKm') || ''} onChange={(e) => setParam('maxDistanceKm', e.target.value)} options={['2', '5', '10', '20', '50'].map((v) => ({ value: v, label: `${v} km` }))} placeholder="Any" />
          <Select label="Has a shift on" value={params.get('day') || ''} onChange={(e) => setParam('day', e.target.value)} options={WEEK_ORDER.map((d) => ({ value: String(d), label: DAYS_LONG[d] }))} placeholder="Any day" />
          <div className="flex flex-col justify-end gap-2">
            <Checkbox label="Remote only" checked={params.get('remote') === 'true'} onChange={(e) => setParam('remote', e.target.checked ? 'true' : undefined)} />
            {activeCount > 0 && (
              <button
                type="button"
                className="inline-flex items-center gap-1 text-left text-xs font-medium text-brand-600 hover:underline"
                onClick={() => {
                  setQ('');
                  setParams(new URLSearchParams(), { replace: true });
                }}
              >
                <X className="size-3" /> Clear filters
              </button>
            )}
          </div>
        </div>
      )}

      <div className={`mt-6 grid gap-6 ${showMap ? 'lg:grid-cols-[1fr_360px]' : ''}`}>
        <div>
          {error ? (
            <ErrorState message={error} onRetry={reload} />
          ) : loading && !data ? (
            <PageLoader label="Searching jobs…" />
          ) : !data || data.items.length === 0 ? (
            <EmptyState icon={<Search className="size-6" />} title="No jobs match your search" description="Try removing a filter or searching for something broader." />
          ) : (
            <>
              <p className="mb-3 text-sm text-slate-500" aria-live="polite">
                {data.total} job{data.total === 1 ? '' : 's'} found
                {data.origin ? ` · distances ${data.locationProvider === 'google' ? 'from Google Maps' : 'estimated from your location'}` : ' · set your location in your profile to see distances'}
              </p>
              <div className={`grid gap-4 ${loading ? 'opacity-60' : ''}`}>
                {data.items.map((job) => (
                  <JobCard
                    key={job.id}
                    job={job}
                    description={job.descriptionPreview}
                    distanceKm={job.distanceKm}
                    travelMinutes={job.travelMinutes}
                    travelSource={job.travelSource}
                    saved={job.saved}
                    applicationStatus={job.applicationStatus}
                    onToggleSave={async () => {
                      const saved = await toggleSave(job.id, job.saved);
                      setData({ ...data, items: data.items.map((j) => (j.id === job.id ? { ...j, saved } : j)) });
                    }}
                  />
                ))}
              </div>
              {data.totalPages > 1 && (
                <nav className="mt-6 flex items-center justify-center gap-2" aria-label="Pagination">
                  <Button variant="outline" size="sm" disabled={data.page <= 1} onClick={() => setParam('page', String(data.page - 1))}>
                    Previous
                  </Button>
                  <span className="text-sm text-slate-600">
                    Page {data.page} of {data.totalPages}
                  </span>
                  <Button variant="outline" size="sm" disabled={data.page >= data.totalPages} onClick={() => setParam('page', String(data.page + 1))}>
                    Next
                  </Button>
                </nav>
              )}
            </>
          )}
        </div>
        {showMap && (
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <JobMap origin={data?.origin || null} points={points} googleConfigured={Boolean(status.data?.googleConfigured)} radiusKm={filters.maxDistanceKm} />
          </aside>
        )}
      </div>
    </>
  );
}
