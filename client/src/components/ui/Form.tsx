import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

const control =
  'block w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 transition focus:outline-none focus:ring-2 focus:ring-brand-200 disabled:bg-slate-50 disabled:text-slate-500';

function border(error?: string) {
  return error ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-brand-400';
}

interface FieldProps {
  label?: ReactNode;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
  id?: string;
  children: (id: string, describedBy?: string) => ReactNode;
}

export function Field({ label, error, hint, required, className = '', id, children }: FieldProps) {
  const auto = useId();
  const fieldId = id || auto;
  const describedBy = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined;
  return (
    <div className={className}>
      {label && (
        <label htmlFor={fieldId} className="mb-1.5 block text-sm font-medium text-slate-700">
          {label}
          {required && <span className="ml-0.5 text-rose-500" aria-hidden>*</span>}
        </label>
      )}
      {children(fieldId, describedBy)}
      {error ? (
        <p id={`${fieldId}-error`} className="mt-1.5 text-xs font-medium text-rose-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${fieldId}-hint`} className="mt-1.5 text-xs text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type Common = { label?: ReactNode; error?: string; hint?: ReactNode; wrapperClassName?: string };

export function Input({ label, error, hint, wrapperClassName, required, className = '', ...rest }: Common & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field label={label} error={error} hint={hint} required={required} className={wrapperClassName} id={rest.id}>
      {(id, describedBy) => (
        <input id={id} aria-invalid={Boolean(error)} aria-describedby={describedBy} required={required} className={`${control} ${border(error)} ${className}`} {...rest} />
      )}
    </Field>
  );
}

export function Textarea({ label, error, hint, wrapperClassName, required, className = '', ...rest }: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Field label={label} error={error} hint={hint} required={required} className={wrapperClassName} id={rest.id}>
      {(id, describedBy) => (
        <textarea id={id} aria-invalid={Boolean(error)} aria-describedby={describedBy} required={required} rows={4} className={`${control} ${border(error)} ${className}`} {...rest} />
      )}
    </Field>
  );
}

export function Select({
  label,
  error,
  hint,
  wrapperClassName,
  required,
  className = '',
  options,
  placeholder,
  ...rest
}: Common & SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[]; placeholder?: string }) {
  return (
    <Field label={label} error={error} hint={hint} required={required} className={wrapperClassName} id={rest.id}>
      {(id, describedBy) => (
        <select id={id} aria-invalid={Boolean(error)} aria-describedby={describedBy} required={required} className={`${control} ${border(error)} pr-8 ${className}`} {...rest}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

export function Checkbox({ label, description, className = '', ...rest }: { label: ReactNode; description?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className={`flex items-start gap-3 ${className}`}>
      <input id={id} type="checkbox" className="mt-0.5 size-4 rounded border-slate-300 accent-brand-700" {...rest} />
      <label htmlFor={id} className="text-sm">
        <span className="font-medium text-slate-700">{label}</span>
        {description && <span className="block text-xs text-slate-500">{description}</span>}
      </label>
    </div>
  );
}
