import { useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { Mail, Send } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Form';
import { Card } from '../../components/ui/Card';
import { Notice } from '../../components/ui/Feedback';
import { SectionHeading } from '../../components/landing/Sections';
import { errorMessage, fieldErrors } from '../../services/api';
import { contactService } from '../../services/miscService';

export function ContactForm() {
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSending(true);
    setErrors({});
    try {
      const res = await contactService.send(form);
      setSent(res.message);
      setForm({ name: '', email: '', subject: '', message: '' });
    } catch (err) {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <Card className="p-6 sm:p-8">
      {sent && (
        <div className="mb-5">
          <Notice tone="success">{sent}</Notice>
        </div>
      )}
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Your name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} autoComplete="name" />
          <Input label="Email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={errors.email} autoComplete="email" />
        </div>
        <Input label="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} error={errors.subject} />
        <Textarea label="Message" required rows={5} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} error={errors.message} />
        <Button type="submit" loading={sending} icon={<Send className="size-4" />}>
          Send message
        </Button>
        <p className="text-xs text-slate-500">Messages are stored for the GigSync team to read. No email is sent automatically.</p>
      </form>
    </Card>
  );
}

export default function Contact() {
  return (
    <section className="container-page py-16">
      <div className="grid gap-12 lg:grid-cols-2">
        <div>
          <SectionHeading center={false} eyebrow="Contact" title="We'd love to hear from you" text="Questions about using GigSync at your college, hiring students, or reporting a problem — send us a note." />
          <p className="mt-6 flex items-center gap-2 text-sm text-slate-600">
            <Mail className="size-4 text-brand-500" /> Replies usually within two working days.
          </p>
        </div>
        <ContactForm />
      </div>
    </section>
  );
}
