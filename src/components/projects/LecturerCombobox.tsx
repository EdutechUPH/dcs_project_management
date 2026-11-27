'use client';

import { useMemo, useState } from 'react';
import {
  Check,
  ChevronsUpDown,
  Link2,
  Loader2,
  PlusCircle,
  Search,
  User,
  X,
} from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { canonicalPersonName, cleanText } from '@/lib/normalize';
import { type LecturerDirectoryItem } from '@/lib/types';
import { cn } from '@/lib/utils';

type LecturerComboboxProps = {
  id?: string;
  name?: string;
  lecturers: LecturerDirectoryItem[];
  /** Scope primary list to a Faculty (academic mode). */
  selectedFacultyId?: number | null;
  selectedFacultyName?: string;
  /** Or scope primary list to a University Unit (non-faculty unit mode). */
  selectedUnitId?: number | null;
  selectedUnitName?: string;
  /** Label noun used in placeholders and the "+ Add new ..." footer. */
  entityLabel?: 'lecturer' | 'person';
  value: string; // lecturer id as string, or ''
  onChange: (lecturerId: string) => void;
  /** Called when the user picks a person outside the active faculty/unit to link & select them. */
  onLinkAndSelect?: (lecturer: LecturerDirectoryItem) => Promise<void> | void;
  /** Called when the user clicks "+ Add new ..." from inside the dropdown. */
  onCreateNew?: (initialName: string) => void;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
};

export default function LecturerCombobox({
  id,
  name = 'lecturer_id',
  lecturers,
  selectedFacultyId = null,
  selectedFacultyName,
  selectedUnitId = null,
  selectedUnitName,
  entityLabel = 'lecturer',
  value,
  onChange,
  onLinkAndSelect,
  onCreateNew,
  required = false,
  disabled = false,
  placeholder,
  className,
}: LecturerComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [showOtherWithoutSearch, setShowOtherWithoutSearch] = useState(false);
  const [linkingId, setLinkingId] = useState<number | null>(null);

  const scopeMode: 'faculty' | 'unit' | 'all' =
    selectedFacultyId != null ? 'faculty' : selectedUnitId != null ? 'unit' : 'all';
  const activeScopeName =
    scopeMode === 'faculty'
      ? selectedFacultyName || 'Selected Faculty'
      : scopeMode === 'unit'
        ? selectedUnitName || 'Selected Unit'
        : null;

  const selectedLecturer = useMemo(
    () => (value ? lecturers.find(l => String(l.id) === value) ?? null : null),
    [lecturers, value],
  );

  const { inScope, outOfScope } = useMemo(() => {
    const sorted = [...lecturers].sort((a, b) =>
      cleanText(a.name).localeCompare(cleanText(b.name)),
    );

    const q = cleanText(query).toLowerCase();
    const qCanon = canonicalPersonName(query);

    const matchesQuery = (l: LecturerDirectoryItem) => {
      if (!q) return true;
      if (cleanText(l.name).toLowerCase().includes(q)) return true;
      if (qCanon && canonicalPersonName(l.name).includes(qCanon)) return true;
      if (l.email && l.email.toLowerCase().includes(q)) return true;
      if (l.faculty_names.some(f => f.toLowerCase().includes(q))) return true;
      if ((l.unit_names ?? []).some(u => u.toLowerCase().includes(q))) return true;
      return false;
    };

    const primary: LecturerDirectoryItem[] = [];
    const secondary: LecturerDirectoryItem[] = [];

    for (const l of sorted) {
      if (!matchesQuery(l)) continue;
      if (scopeMode === 'faculty' && selectedFacultyId != null) {
        if (l.faculty_ids.includes(selectedFacultyId)) primary.push(l);
        else secondary.push(l);
      } else if (scopeMode === 'unit' && selectedUnitId != null) {
        if ((l.unit_ids ?? []).includes(selectedUnitId)) primary.push(l);
        else secondary.push(l);
      } else {
        secondary.push(l);
      }
    }

    return { inScope: primary, outOfScope: secondary };
  }, [lecturers, query, scopeMode, selectedFacultyId, selectedUnitId]);

  const handleSelectPrimary = (lecturer: LecturerDirectoryItem) => {
    onChange(String(lecturer.id));
    setOpen(false);
    setQuery('');
    setShowOtherWithoutSearch(false);
  };

  const handleSelectSecondary = async (lecturer: LecturerDirectoryItem) => {
    if (scopeMode !== 'all' && onLinkAndSelect) {
      setLinkingId(lecturer.id);
      try {
        await onLinkAndSelect(lecturer);
      } finally {
        setLinkingId(null);
      }
    } else {
      onChange(String(lecturer.id));
    }
    setOpen(false);
    setQuery('');
    setShowOtherWithoutSearch(false);
  };

  const trimmedQuery = cleanText(query);
  const showOtherGroup =
    scopeMode === 'all' ||
    trimmedQuery.length > 0 ||
    showOtherWithoutSearch ||
    inScope.length === 0;

  const noun = entityLabel === 'person' ? 'contact person' : 'lecturer';
  const triggerPlaceholder =
    placeholder ||
    (disabled
      ? 'Select a faculty first'
      : required
        ? `Search or select ${noun}…`
        : `Optional — search or select ${noun}…`);

  const affiliationSummary = (l: LecturerDirectoryItem) => {
    const tags = [...l.faculty_names, ...(l.unit_names ?? [])];
    return tags.length > 0 ? tags.join(', ') : null;
  };

  return (
    <div className={cn('relative', className)}>
      <input type="hidden" name={name} value={value} />

      <Popover
        open={open}
        onOpenChange={nextOpen => {
          setOpen(nextOpen);
          if (!nextOpen) {
            setQuery('');
            setShowOtherWithoutSearch(false);
          }
        }}
      >
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-controls={`${id || 'lecturer'}-listbox`}
            aria-required={required}
            disabled={disabled}
            className={cn(
              'flex h-11 w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-slate-50/60 px-3.5 text-left text-[15px] shadow-2xs transition-colors',
              'hover:border-slate-400 hover:bg-white focus:border-[var(--brand)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--brand-ring)]',
              'disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400',
              selectedLecturer ? 'text-slate-900' : 'text-slate-400',
            )}
          >
            <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
              {selectedLecturer ? (
                <>
                  <span className="truncate font-medium text-slate-900">
                    {selectedLecturer.name}
                  </span>
                  {selectedLecturer.email && (
                    <span className="hidden truncate text-xs text-slate-500 sm:inline">
                      ({selectedLecturer.email})
                    </span>
                  )}
                </>
              ) : (
                <span className="truncate">{triggerPlaceholder}</span>
              )}
            </span>

            <span className="flex shrink-0 items-center gap-1">
              {selectedLecturer && !required && !disabled && (
                <span
                  role="button"
                  tabIndex={-1}
                  aria-label="Clear selection"
                  onClick={e => {
                    e.stopPropagation();
                    onChange('');
                  }}
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </span>
              )}
              <ChevronsUpDown className="h-4 w-4 text-slate-400" />
            </span>
          </button>
        </PopoverTrigger>

        <PopoverContent
          align="start"
          className="w-[var(--radix-popover-trigger-width)] min-w-[300px] overflow-hidden rounded-xl border border-slate-300/90 bg-white p-0 shadow-xl shadow-slate-900/[0.08] ring-1 ring-slate-900/[0.04]"
        >
          {/* Search input */}
          <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search name or email across all UPH lecturers & contacts…"
              className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              autoFocus
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="rounded p-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div
            id={`${id || 'lecturer'}-listbox`}
            role="listbox"
            className="max-h-72 overflow-y-auto p-1.5"
          >
            {/* Group 1: People already linked to the selected faculty or university unit */}
            {scopeMode !== 'all' && inScope.length > 0 && (
              <div className="mb-1">
                <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  In {activeScopeName} ({inScope.length})
                </div>
                {inScope.map(lecturer => {
                  const isSelected = String(lecturer.id) === value;
                  return (
                    <button
                      key={lecturer.id}
                      type="button"
                      onClick={() => handleSelectPrimary(lecturer)}
                      className={cn(
                        'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors',
                        isSelected
                          ? 'bg-[var(--brand-soft)] text-[color:var(--brand-ink)]'
                          : 'text-slate-800 hover:bg-slate-100',
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{lecturer.name}</div>
                        {lecturer.email ? (
                          <div className="truncate text-xs text-slate-500">{lecturer.email}</div>
                        ) : (
                          <div className="text-xs italic text-slate-400">No email on file</div>
                        )}
                      </div>
                      {isSelected && (
                        <Check className="h-4 w-4 shrink-0 text-[color:var(--brand)]" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Toggle to peek at people outside the active faculty/unit when not typing */}
            {scopeMode !== 'all' && !showOtherGroup && outOfScope.length > 0 && (
              <div className="mt-1 border-t border-slate-100 pt-1">
                <button
                  type="button"
                  onClick={() => setShowOtherWithoutSearch(true)}
                  className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                >
                  <span>
                    Not listed? Browse other faculties &amp; units ({outOfScope.length})
                  </span>
                  <Link2 className="h-3.5 w-3.5 text-slate-400" />
                </button>
              </div>
            )}

            {/* Group 2: People in other faculties/units or unassigned (Find & Link instead of duplicating!) */}
            {showOtherGroup && outOfScope.length > 0 && (
              <div
                className={cn(inScope.length > 0 && 'mt-1.5 border-t border-slate-200/80 pt-1.5')}
              >
                <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <span>
                    {scopeMode !== 'all'
                      ? 'Other Faculties & Units'
                      : 'All UPH Lecturers & Contacts'}
                  </span>
                  {scopeMode !== 'all' && onLinkAndSelect && (
                    <span className="font-normal normal-case text-slate-400">Click to link</span>
                  )}
                </div>
                {outOfScope.map(lecturer => {
                  const isSelected = String(lecturer.id) === value;
                  const isLinking = linkingId === lecturer.id;
                  const summary = affiliationSummary(lecturer);
                  return (
                    <button
                      key={lecturer.id}
                      type="button"
                      disabled={isLinking}
                      onClick={() => handleSelectSecondary(lecturer)}
                      className={cn(
                        'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors',
                        isSelected
                          ? 'bg-[var(--brand-soft)] text-[color:var(--brand-ink)]'
                          : 'text-slate-800 hover:bg-slate-100',
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{lecturer.name}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500">
                          <span className="truncate">{lecturer.email || 'No email'}</span>
                          {summary && (
                            <>
                              <span aria-hidden>·</span>
                              <span className="truncate text-slate-600">{summary}</span>
                            </>
                          )}
                        </div>
                      </div>

                      {isLinking ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[color:var(--brand)]" />
                      ) : scopeMode !== 'all' && onLinkAndSelect ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--brand-border)] bg-[var(--brand-soft)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--brand-ink)]">
                          <Link2 className="h-3 w-3" />
                          Link
                        </span>
                      ) : isSelected ? (
                        <Check className="h-4 w-4 shrink-0 text-[color:var(--brand)]" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Empty search result */}
            {inScope.length === 0 && outOfScope.length === 0 && (
              <div className="flex flex-col items-center gap-1.5 px-4 py-6 text-center text-sm text-slate-500">
                <User className="h-5 w-5 text-slate-300" />
                <p>No match for &ldquo;{trimmedQuery}&rdquo;</p>
              </div>
            )}
          </div>

          {/* Persistent footer action */}
          {onCreateNew && (
            <div className="border-t border-slate-200 bg-slate-50/80 p-1.5">
              <button
                type="button"
                onClick={() => {
                  const initial = trimmedQuery;
                  setOpen(false);
                  setQuery('');
                  onCreateNew(initial);
                }}
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-[color:var(--brand-ink)] transition-colors hover:bg-[var(--brand-soft)]"
              >
                <PlusCircle className="h-4 w-4 shrink-0 text-[color:var(--brand)]" />
                <span className="truncate">
                  {trimmedQuery
                    ? `Add new ${noun} "${trimmedQuery}"`
                    : `Add new ${noun}…`}
                </span>
              </button>
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
