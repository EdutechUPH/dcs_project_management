// src/components/projects/FormPrimitives.tsx
//
// Shared visual building blocks for project intake (`/projects/new`) and project detail
// (`/projects/[id]`) forms. Accent styling reads directly from the `--brand` CSS variables
// in `src/app/globals.css`, so changing `--brand` alone re-themes every form built from
// these primitives without touching component code.

import type { ReactNode, SelectHTMLAttributes } from 'react';
import { ChevronDown, Languages, Sparkles, Video } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Shared typography scale so intake, project detail, and future pages match pixel-for-pixel. */
export const TYPE = {
  pageTitle: 'text-3xl font-bold tracking-tight text-slate-900',
  pageSubtitle: 'text-[15px] text-slate-600',
  cardTitle: 'text-[17px] font-semibold tracking-tight text-slate-900',
  cardDescription: 'text-sm text-slate-500',
  fieldLabel: 'text-sm font-semibold text-slate-800',
  fieldValue: 'text-[15px] font-medium text-slate-900',
  metaLabel: 'text-xs font-semibold uppercase tracking-wide text-slate-400',
} as const;

export type SectionAccent = 'brand' | 'indigo' | 'violet' | 'emerald' | 'slate';

const ACCENT_ICON_STYLES: Record<SectionAccent, string> = {
  brand:
    'bg-[var(--brand-soft)] text-[color:var(--brand)] border-[var(--brand-border)]',
  indigo: 'bg-indigo-50 text-indigo-600 border-indigo-200',
  violet: 'bg-violet-50 text-violet-600 border-violet-200',
  emerald: 'bg-emerald-50 text-emerald-600 border-emerald-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-300/80',
};

/** Consistent text/date/textarea styling with clear contrast against white cards. */
export const FIELD_INPUT_CLASS =
  'block w-full rounded-lg border border-slate-300 bg-slate-50/60 px-4 py-2.5 text-[15px] text-slate-900 ' +
  'shadow-2xs placeholder:text-slate-400 transition-all ' +
  'hover:border-slate-400 hover:bg-white ' +
  'focus:border-[var(--brand)] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[var(--brand-ring)] ' +
  'disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400';

/** Consistent native `<select>` styling — pair with `SelectField` for a crisp chevron. */
export const FIELD_SELECT_CLASS = cn(FIELD_INPUT_CLASS, 'appearance-none pr-11');

/** Primary action button powered by the shared `--brand` accent token. */
export const BRAND_BUTTON_CLASS =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--brand)] px-5 py-3 text-[15px] font-semibold ' +
  'text-white shadow-sm transition-all hover:bg-[var(--brand-hover)] focus-visible:outline-none ' +
  'focus-visible:ring-4 focus-visible:ring-[var(--brand-ring)] disabled:cursor-not-allowed disabled:opacity-50';

/** Subtle tinted inline action (e.g. "+ New Lecturer", "+ Add Member"). */
export const BRAND_GHOST_BUTTON_CLASS =
  'inline-flex items-center gap-1.5 rounded-lg border border-[var(--brand-border)] bg-[var(--brand-soft)] ' +
  'px-3 py-1.5 text-sm font-semibold text-[color:var(--brand-ink)] transition-colors ' +
  'hover:bg-[var(--brand-muted)]';

export const PROJECT_TYPES = [
  {
    value: 'Taping and Editing',
    label: 'Taping & Editing',
    description: 'Studio or on-location shoot plus post-production',
    icon: Video,
  },
  {
    value: 'Animation',
    label: 'Animation',
    description: 'Motion graphics, explainers & illustrated lessons',
    icon: Sparkles,
  },
  {
    value: 'Translation',
    label: 'Translation',
    description: 'Subtitling, dubbing & multilingual adaptation',
    icon: Languages,
  },
] as const;

type FormSectionCardProps = {
  icon: ReactNode;
  title: string;
  description?: string;
  accent?: SectionAccent;
  badge?: string;
  action?: ReactNode;
  compact?: boolean;
  children: ReactNode;
  className?: string;
};

/** Elevated white card with a tinted header band, clear border, and soft drop shadow. */
export function FormSectionCard({
  icon,
  title,
  description,
  accent = 'brand',
  badge,
  action,
  compact = false,
  children,
  className,
}: FormSectionCardProps) {
  return (
    <section
      className={cn(
        'overflow-hidden rounded-2xl border border-slate-300/80 bg-white shadow-md shadow-slate-900/[0.04]',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 bg-slate-50/80 px-6 py-4">
        <div className="flex items-start gap-3.5">
          <div
            className={cn(
              'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border shadow-2xs',
              ACCENT_ICON_STYLES[accent],
            )}
          >
            {icon}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className={TYPE.cardTitle}>{title}</h2>
              {badge && (
                <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  {badge}
                </span>
              )}
            </div>
            {description && (
              <p className={cn('mt-0.5', TYPE.cardDescription)}>{description}</p>
            )}
          </div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className={compact ? 'p-5 sm:px-6 sm:py-5' : 'p-6 sm:p-7'}>{children}</div>
    </section>
  );
}

type FieldLabelProps = {
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  children: ReactNode;
  className?: string;
};

export function FieldLabel({ htmlFor, required, hint, children, className }: FieldLabelProps) {
  return (
    <label
      htmlFor={htmlFor}
      className={cn('block text-sm font-semibold text-slate-800', className)}
    >
      <span>{children}</span>
      {required && (
        <span className="ml-0.5 text-[color:var(--brand)]" aria-hidden>
          *
        </span>
      )}
      {hint && <span className="ml-2 text-xs font-normal text-slate-500">{hint}</span>}
    </label>
  );
}

/** Native `<select>` with a clean Lucide chevron and shared focus/disabled styling. */
export function SelectField({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select className={cn(FIELD_SELECT_CLASS, className)} {...props}>
        {children}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute right-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-500"
      />
    </div>
  );
}
