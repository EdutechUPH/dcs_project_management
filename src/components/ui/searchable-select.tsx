'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { Check, ChevronsUpDown, Search, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export type SearchableOption = {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  /** Extra search terms matched alongside label & sublabel. */
  keywords?: string;
  dotClass?: string;
  disabled?: boolean;
};

export type SearchableOptionGroup = {
  label: string;
  labelClassName?: string;
  options: SearchableOption[];
};

type SearchableSelectProps = {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  options?: SearchableOption[];
  groups?: SearchableOptionGroup[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  /** Shows a search bar at the top of the popover. Defaults to true. */
  searchable?: boolean;
  /** Allows clearing the selected value back to '' when not required. */
  clearable?: boolean;
  required?: boolean;
  disabled?: boolean;
  size?: 'default' | 'sm';
  className?: string;
  triggerClassName?: string;
  /** Optional persistent footer row (e.g. "Other (type manually)…"). */
  footerAction?: {
    label: string;
    icon?: ReactNode;
    onClick: () => void;
  };
};

export function SearchableSelect({
  id,
  name,
  value,
  onChange,
  options,
  groups,
  placeholder = 'Select an option…',
  searchPlaceholder = 'Search…',
  emptyText = 'No matching options',
  searchable = true,
  clearable = false,
  required = false,
  disabled = false,
  size = 'default',
  className,
  triggerClassName,
  footerAction,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const normalizedGroups: SearchableOptionGroup[] = useMemo(() => {
    if (groups && groups.length > 0) return groups;
    return [{ label: '', options: options ?? [] }];
  }, [groups, options]);

  const allOptions = useMemo(
    () => normalizedGroups.flatMap(g => g.options),
    [normalizedGroups],
  );

  const selectedOption = useMemo(
    () => (value ? allOptions.find(o => o.value === value) ?? null : null),
    [allOptions, value],
  );

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalizedGroups;
    return normalizedGroups
      .map(group => ({
        ...group,
        options: group.options.filter(opt => {
          if (opt.label.toLowerCase().includes(q)) return true;
          if (opt.sublabel && opt.sublabel.toLowerCase().includes(q)) return true;
          if (opt.badge && opt.badge.toLowerCase().includes(q)) return true;
          if (opt.keywords && opt.keywords.toLowerCase().includes(q)) return true;
          return false;
        }),
      }))
      .filter(group => group.options.length > 0);
  }, [normalizedGroups, query]);

  const totalVisible = filteredGroups.reduce((sum, g) => sum + g.options.length, 0);
  const listboxId = `${id || name || 'searchable-select'}-listbox`;

  const handleSelect = (nextVal: string) => {
    onChange(nextVal);
    setOpen(false);
    setQuery('');
  };

  return (
    <div className={cn('relative', className)}>
      {name && <input type="hidden" name={name} value={value} />}

      <Popover
        open={open}
        onOpenChange={nextOpen => {
          setOpen(nextOpen);
          if (!nextOpen) setQuery('');
        }}
      >
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-required={required}
            disabled={disabled}
            className={cn(
              'flex w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-slate-50/60 text-left shadow-2xs transition-all',
              'hover:border-slate-400 hover:bg-white focus:border-[var(--brand)] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[var(--brand-ring)]',
              'disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400',
              size === 'sm' ? 'h-9 px-3 text-sm' : 'h-11 px-3.5 text-[15px]',
              selectedOption ? 'text-slate-900' : 'text-slate-400',
              triggerClassName,
            )}
          >
            <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
              {selectedOption ? (
                <>
                  {selectedOption.dotClass && (
                    <span
                      className={cn('h-2 w-2 shrink-0 rounded-full', selectedOption.dotClass)}
                      aria-hidden
                    />
                  )}
                  <span className="truncate font-medium text-slate-900">
                    {selectedOption.label}
                  </span>
                  {selectedOption.badge && (
                    <span className="hidden shrink-0 rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 sm:inline">
                      {selectedOption.badge}
                    </span>
                  )}
                </>
              ) : (
                <span className="truncate">{placeholder}</span>
              )}
            </span>

            <span className="flex shrink-0 items-center gap-1">
              {clearable && selectedOption && !required && !disabled && (
                <span
                  role="button"
                  tabIndex={-1}
                  aria-label="Clear selection"
                  onClick={e => {
                    e.stopPropagation();
                    onChange('');
                  }}
                  className="rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700"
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
          className="w-[var(--radix-popover-trigger-width)] min-w-[240px] overflow-hidden rounded-xl border border-slate-300/90 bg-white p-0 shadow-xl shadow-slate-900/[0.08] ring-1 ring-slate-900/[0.04]"
        >
          {searchable && (
            <div className="flex items-center gap-2 border-b border-slate-200/90 bg-slate-50/50 px-3 py-2.5">
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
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
          )}

          <div
            id={listboxId}
            role="listbox"
            className="max-h-72 overflow-y-auto p-1.5"
          >
            {totalVisible === 0 ? (
              <div className="px-3 py-6 text-center text-sm text-slate-500">
                {query.trim() ? `No match for "${query.trim()}"` : emptyText}
              </div>
            ) : (
              filteredGroups.map((group, groupIdx) => (
                <div
                  key={group.label || groupIdx}
                  className={cn(groupIdx > 0 && 'mt-1.5 border-t border-slate-100 pt-1.5')}
                >
                  {group.label && (
                    <div
                      className={cn(
                        'mb-1 rounded-md px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500',
                        group.labelClassName,
                      )}
                    >
                      {group.label}
                    </div>
                  )}
                  <div className="space-y-0.5">
                    {group.options.map(option => {
                      const isSelected = option.value === value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          disabled={option.disabled}
                          onClick={() => handleSelect(option.value)}
                          className={cn(
                            'flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors',
                            isSelected
                              ? 'bg-[var(--brand-soft)] font-semibold text-[color:var(--brand-ink)]'
                              : 'font-medium text-slate-800 hover:bg-slate-100',
                            option.disabled && 'cursor-not-allowed opacity-50',
                          )}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2.5">
                            {option.dotClass && (
                              <span
                                className={cn('h-2 w-2 shrink-0 rounded-full', option.dotClass)}
                                aria-hidden
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="truncate">{option.label}</div>
                              {option.sublabel && (
                                <div className="truncate text-xs font-normal text-slate-500">
                                  {option.sublabel}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {option.badge && (
                              <span className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                                {option.badge}
                              </span>
                            )}
                            {isSelected && (
                              <Check className="h-4 w-4 shrink-0 text-[color:var(--brand)]" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {footerAction && (
            <div className="border-t border-slate-200/90 bg-slate-50/80 p-1.5">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setQuery('');
                  footerAction.onClick();
                }}
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-[color:var(--brand-ink)] transition-colors hover:bg-[var(--brand-soft)]"
              >
                {footerAction.icon}
                <span className="truncate">{footerAction.label}</span>
              </button>
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
