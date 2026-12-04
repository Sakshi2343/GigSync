import { useState } from 'react';
import { useNavigate } from 'react-router';
import toast from 'react-hot-toast';
import { Bell, CheckCheck } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card, PageHeader } from '../../components/ui/Card';
import { EmptyState, ErrorState, PageLoader } from '../../components/ui/Feedback';
import { Tabs } from '../../components/ui/Tabs';
import { useAsync } from '../../hooks/useAsync';
import { errorMessage } from '../../services/api';
import { notificationService } from '../../services/miscService';
import type { Notification } from '../../types';
import { relativeTime } from '../../utils/format';

export default function NotificationsPage() {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [page, setPage] = useState(1);
  const { data, error, loading, reload, setData } = useAsync(() => notificationService.list({ unread: filter === 'unread' ? 'true' : undefined, page }), [filter, page]);
  const navigate = useNavigate();

  const notifyBell = () => window.dispatchEvent(new Event('gigsync:notifications'));

  const open = async (n: Notification) => {
    if (!n.read) {
      try {
        await notificationService.markRead(n.id);
        notifyBell();
      } catch (err) {
        toast.error(errorMessage(err));
      }
    }
    if (n.link) navigate(n.link);
    else if (data) setData({ ...data, items: data.items.map((x) => (x.id === n.id ? { ...x, read: true } : x)), unread: Math.max(0, data.unread - (n.read ? 0 : 1)) });
  };

  const markAll = async () => {
    try {
      await notificationService.markAllRead();
      notifyBell();
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  if (loading && !data) return <PageLoader />;
  if (error || !data) return <ErrorState message={error || 'Could not load notifications'} onRetry={reload} />;
  const totalPages = Math.max(1, Math.ceil(data.total / data.limit));

  return (
    <>
      <PageHeader title="Notifications" subtitle={`${data.unread} unread`} actions={<Button variant="outline" icon={<CheckCheck className="size-4" />} onClick={markAll} disabled={!data.unread}>Mark all as read</Button>} />
      <div className="mb-4">
        <Tabs
          value={filter}
          onChange={(v) => {
            setFilter(v);
            setPage(1);
          }}
          tabs={[
            { value: 'all', label: 'All' },
            { value: 'unread', label: 'Unread', count: data.unread },
          ]}
        />
      </div>
      {data.items.length === 0 ? (
        <EmptyState icon={<Bell className="size-6" />} title="You're all caught up" description="Updates about applications, offers and shifts appear here." />
      ) : (
        <Card>
          <ul className="divide-y divide-slate-100">
            {data.items.map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => open(n)} className={`flex w-full items-start gap-3 px-5 py-4 text-left hover:bg-slate-50 ${n.read ? '' : 'bg-brand-50/40'}`}>
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-accent-500'}`} aria-label={n.read ? undefined : 'Unread'} />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm ${n.read ? 'text-slate-700' : 'font-semibold text-slate-900'}`}>{n.title}</span>
                    {n.message && <span className="mt-0.5 block text-sm text-slate-500">{n.message}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-slate-400">{relativeTime(n.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {totalPages > 1 && (
        <nav className="mt-4 flex items-center justify-center gap-2" aria-label="Pagination">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span className="text-sm text-slate-600">
            Page {page} of {totalPages}
          </span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </nav>
      )}
    </>
  );
}
