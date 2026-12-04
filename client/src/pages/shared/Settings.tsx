import { useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, PageHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Form';
import { useAuth } from '../../context/AuthContext';
import { errorMessage, fieldErrors } from '../../services/api';
import { authService } from '../../services/authService';

export default function SettingsPage() {
  const { user } = useAuth();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.newPassword !== form.confirm) return setErrors({ confirm: 'Passwords do not match' });
    setErrors({});
    setSaving(true);
    try {
      await authService.changePassword(form.currentPassword, form.newPassword);
      toast.success('Password updated');
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (err) {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title="Account settings" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Account" icon={<ShieldCheck className="size-5" />} />
          <dl className="space-y-3 p-5 text-sm">
            <div>
              <dt className="text-slate-500">Name</dt>
              <dd className="font-medium text-slate-800">{user?.name}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Email</dt>
              <dd className="font-medium text-slate-800">{user?.email}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Account type</dt>
              <dd className="font-medium capitalize text-slate-800">{user?.role}</dd>
            </div>
          </dl>
        </Card>
        <Card>
          <CardHeader title="Change password" icon={<KeyRound className="size-5" />} />
          <form onSubmit={submit} className="space-y-4 p-5" noValidate>
            <Input label="Current password" type="password" autoComplete="current-password" required value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} error={errors.currentPassword} />
            <Input label="New password" type="password" autoComplete="new-password" required value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} error={errors.newPassword} hint="At least 8 characters, with a letter and a number." />
            <Input label="Confirm new password" type="password" autoComplete="new-password" required value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} error={errors.confirm} />
            <Button type="submit" loading={saving}>
              Update password
            </Button>
          </form>
        </Card>
      </div>
    </>
  );
}
