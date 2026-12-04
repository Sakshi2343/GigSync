import { Bookmark } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { PageHeader } from '../../components/ui/Card';
import { EmptyState, ErrorState, PageLoader } from '../../components/ui/Feedback';
import { JobCard } from '../../components/jobs/JobCard';
import { useAsync } from '../../hooks/useAsync';
import { savedJobService } from '../../services/miscService';
import { useSaveToggle } from './useSaveToggle';

export default function SavedJobsPage() {
  const { data, error, loading, reload, setData } = useAsync(() => savedJobService.list(), []);
  const toggleSave = useSaveToggle();
  if (loading && !data) return <PageLoader />;
  if (error || !data) return <ErrorState message={error || 'Could not load saved jobs'} onRetry={reload} />;
  return (
    <>
      <PageHeader title="Saved jobs" subtitle="Jobs you bookmarked to look at later." />
      {data.items.length === 0 ? (
        <EmptyState icon={<Bookmark className="size-6" />} title="No saved jobs" description="Tap the bookmark on any job to save it here." action={<Button to="/student/jobs">Browse jobs</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.items.map(({ job }) => (
            <JobCard
              key={job.id}
              job={job}
              saved
              onToggleSave={async () => {
                const saved = await toggleSave(job.id, true);
                if (!saved) setData({ items: data.items.filter((i) => i.job.id !== job.id) });
              }}
            />
          ))}
        </div>
      )}
    </>
  );
}
