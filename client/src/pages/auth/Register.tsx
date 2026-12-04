import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import toast from 'react-hot-toast';
import { GraduationCap, Store } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Form';
import { Notice } from '../../components/ui/Feedback';
import { useAuth } from '../../context/AuthContext';
import { errorMessage, fieldErrors } from '../../services/api';
import type { Role } from '../../types';
import { AuthShell } from './AuthShell';

export default function Register() {
  const [params] = useSearchParams();
  const { register } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState<Role>(params.get('role') === 'employer' ? 'employer' : 'student');
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '', companyName: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const set = (k: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.password !== form.confirm) {
      setErrors({ confirm: 'Passwords do not match' });
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      const user = await register({ name: form.name, email: form.email, password: form.password, role, companyName: role === 'employer' ? form.companyName : undefined });
      toast.success('Account created! Let’s set up your profile.');
      navigate(user.role === 'employer' ? '/employer/profile' : '/student/resume', { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const pwHint = 'At least 8 characters, with a letter and a number.';

  return (
    <AuthShell
      title="Create your account"
      subtitle={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand-700 hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700">I am…</legend>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                { value: 'student', label: 'A student', sub: 'Looking for work', icon: GraduationCap },
                { value: 'employer', label: 'An employer', sub: 'Hiring students', icon: Store },
              ] as const
            ).map(({ value, label, sub, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={role === value}
                onClick={() => setRole(value)}
                className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition ${role === value ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-300' : 'border-slate-200 bg-white hover:border-brand-300'}`}
              >
                <Icon className={`size-6 ${role === value ? 'text-brand-700' : 'text-slate-400'}`} />
                <span>
                  <span className="block text-sm font-semibold text-slate-800">{label}</span>
                  <span className="block text-xs text-slate-500">{sub}</span>
                </span>
              </button>
            ))}
          </div>
        </fieldset>
        {error && <Notice tone="danger">{error}</Notice>}
        <Input label="Full name" autoComplete="name" required value={form.name} onChange={set('name')} error={errors.name} />
        {role === 'employer' && <Input label="Company name" autoComplete="organization" required value={form.companyName} onChange={set('companyName')} error={errors.companyName} />}
        <Input label="Email" type="email" autoComplete="email" required value={form.email} onChange={set('email')} error={errors.email} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Password" type="password" autoComplete="new-password" required value={form.password} onChange={set('password')} error={errors.password} hint={pwHint} />
          <Input label="Confirm password" type="password" autoComplete="new-password" required value={form.confirm} onChange={set('confirm')} error={errors.confirm} />
        </div>
        <Button type="submit" full size="lg" loading={loading}>
          Create {role} account
        </Button>
        <p className="text-center text-xs text-slate-500">Passwords are hashed with bcrypt and never stored in plain text.</p>
      </form>
    </AuthShell>
  );
}
