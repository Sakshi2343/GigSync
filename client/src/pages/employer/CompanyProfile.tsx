import { useEffect, useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { Save } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card, PageHeader } from '../../components/ui/Card';
import { ErrorState, PageLoader } from '../../components/ui/Feedback';
import { Input, Select, Textarea } from '../../components/ui/Form';
import { LocationPicker } from '../../components/location/LocationPicker';
import { useAuth } from '../../context/AuthContext';
import { useAsync } from '../../hooks/useAsync';
import { errorMessage, fieldErrors } from '../../services/api';
import { employerService } from '../../services/employerService';
import type { LocationInput } from '../../types';

export default function CompanyProfilePage() {
  const { data, error, loading, reload, setData } = useAsync(() => employerService.getProfile(), []);
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({ name: '', companyName: '', industry: '', description: '', website: '', phone: '', companySize: '' });
  const [loc, setLoc] = useState<LocationInput>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!data) return;
    const p = data.profile;
    setForm({ name: data.user.name, companyName: p.companyName || '', industry: p.industry || '', description: p.description || '', website: p.website || '', phone: p.phone || '', companySize: p.companySize || '' });
    setLoc({ address: p.location?.address, city: p.location?.city, lat: p.coordinates?.lat, lng: p.coordinates?.lng });
  }, [data]);

  if (loading && !data) return <PageLoader />;
  if (error || !data) return <ErrorState message={error || 'Could not load profile'} onRetry={reload} />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const res = await employerService.updateProfile({ ...form, location: loc });
      setData(res);
      if (user && res.user.name !== user.name) setUser({ ...user, name: res.user.name });
      toast.success('Company profile saved');
      res.warnings?.forEach((w) => toast(w, { icon: '⚠️' }));
    } catch (err) {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title="Company profile" subtitle="Students see this on every job you post." actions={<Button type="submit" loading={saving} icon={<Save className="size-4" />}>Save</Button>} />
      <Card className="space-y-5 p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Company name" required value={form.companyName} onChange={set('companyName')} error={errors.companyName} />
          <Input label="Your name (contact person)" required value={form.name} onChange={set('name')} error={errors.name} />
          <Input label="Industry" value={form.industry} onChange={set('industry')} placeholder="e.g. Cafés & restaurants" error={errors.industry} />
          <Select label="Company size" value={form.companySize} onChange={set('companySize')} options={['1-10', '11-50', '51-200', '201-1000', '1000+'].map((v) => ({ value: v, label: `${v} people` }))} placeholder="Choose" />
          <Input label="Website" type="url" value={form.website} onChange={set('website')} placeholder="https://" error={errors.website} />
          <Input label="Phone" value={form.phone} onChange={set('phone')} error={errors.phone} />
        </div>
        <Textarea label="About the company" rows={5} value={form.description} onChange={set('description')} error={errors.description} />
        <LocationPicker label="Main location" value={loc} onChange={setLoc} />
        <p className="text-xs text-slate-500">New jobs use this location by default. You can set a different location for each job.</p>
      </Card>
    </form>
  );
}
