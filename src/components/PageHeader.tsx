// src/components/PageHeader.tsx
//
// Shared top band for every primary page in the app. Gives every screen the same
// architectural hierarchy, crisp surface separation from the `#f6f8fb` canvas,
// Plus Jakarta Sans display title, and right-aligned action alignment.
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

type MaxWidth = "full" | "7xl" | "6xl" | "5xl";

const MAX_WIDTH_CLASS: Record<MaxWidth, string> = {
  full: "w-full",
  "7xl": "mx-auto w-full max-w-7xl",
  "6xl": "mx-auto w-full max-w-6xl",
  "5xl": "mx-auto w-full max-w-5xl",
};

export interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Optional inline badge/chip right beside the title (use sparingly for genuine scope/state). */
  meta?: React.ReactNode;
  /** Optional back navigation for nested detail/creation screens. */
  backHref?: string;
  backLabel?: string;
  /** Right-aligned primary action or scope control. */
  actions?: React.ReactNode;
  /** Optional secondary band cleanly attached inside the header bottom (e.g. tabs). */
  children?: React.ReactNode;
  /** Align inner content width with the page body below. Defaults to full width. */
  maxWidth?: MaxWidth;
  className?: string;
}

export function PageHeader({
  title,
  description,
  meta,
  backHref,
  backLabel,
  actions,
  children,
  maxWidth = "full",
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        "border-b border-slate-200/95 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] print:hidden",
        className,
      )}
    >
      <div
        className={cn(
          MAX_WIDTH_CLASS[maxWidth],
          "px-5 py-5 sm:px-8",
        )}
      >
        {backHref && (
          <Link
            href={backHref}
            className="mb-2.5 inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-500 transition-colors duration-150 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {backLabel ?? "Back"}
          </Link>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-[24px] font-bold leading-tight tracking-[-0.025em] text-slate-900 sm:text-[26px]">
                {title}
              </h1>
              {meta}
            </div>
            {description && (
              <div className="text-[13.5px] leading-relaxed text-slate-500">
                {description}
              </div>
            )}
          </div>

          {actions && (
            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              {actions}
            </div>
          )}
        </div>

        {children && <div className="mt-4">{children}</div>}
      </div>
    </header>
  );
}
