// src/app/projects/[id]/VideoHistoryModal.tsx
'use client';

import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import {
  CheckCircle2,
  History as HistoryIcon,
  Loader2,
  Lock,
  MessageSquareQuote,
  Send,
  X,
} from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import { getVideoFeedbackHistory } from './actions';
import { type VideoFeedbackLog } from '@/lib/types';
import { cn } from '@/lib/utils';

type VideoHistoryModalProps = {
  videoId: number;
  isOpen: boolean;
  onClose: () => void;
  videoTitle: string;
};

type ThreadFilter = 'all' | 'internal' | 'external';

function resolveLogStyle(log: VideoFeedbackLog) {
  const isApproved = log.status_context === 'Approved';
  const isReady = log.status_context === 'Ready for Review';
  const isInternal =
    log.visibility === 'internal' ||
    log.author_type === 'id' ||
    log.author_type === 'admin';

  if (isApproved) {
    return {
      roleLabel: log.author_name ? `Approved · ${log.author_name}` : 'Approved',
      pillClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      boxClass: 'border-emerald-200/80 bg-emerald-50/50 text-emerald-950',
      dotClass: 'border-emerald-500 bg-emerald-100',
      icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />,
      isInternal: false,
    };
  }

  if (isReady || log.author_type === 'editor') {
    return {
      roleLabel: log.author_name ? `Editor update · ${log.author_name}` : 'Editor update',
      pillClass: 'border-blue-200 bg-blue-50 text-blue-800',
      boxClass: 'border-blue-200/70 bg-blue-50/40 text-slate-800',
      dotClass: 'border-blue-500 bg-blue-100',
      icon: <Send className="h-3.5 w-3.5 text-blue-600" />,
      isInternal: false,
    };
  }

  if (log.author_type === 'id') {
    return {
      roleLabel: log.author_name ? `ID feedback · ${log.author_name}` : 'ID feedback',
      pillClass: 'border-purple-200 bg-purple-50 text-purple-800',
      boxClass: 'border-purple-200/80 bg-purple-50/50 text-slate-900',
      dotClass: 'border-purple-500 bg-purple-100',
      icon: <MessageSquareQuote className="h-3.5 w-3.5 text-purple-600" />,
      isInternal: true,
    };
  }

  if (log.author_type === 'admin') {
    return {
      roleLabel: log.author_name ? `Admin feedback · ${log.author_name}` : 'Admin feedback',
      pillClass: 'border-indigo-200 bg-indigo-50 text-indigo-800',
      boxClass: 'border-indigo-200/80 bg-indigo-50/50 text-slate-900',
      dotClass: 'border-indigo-500 bg-indigo-100',
      icon: <MessageSquareQuote className="h-3.5 w-3.5 text-indigo-600" />,
      isInternal: true,
    };
  }

  return {
    roleLabel: log.author_name
      ? `Lecturer / Requester · ${log.author_name}`
      : 'Lecturer / Requester feedback',
    pillClass: 'border-amber-200 bg-amber-50 text-amber-900',
    boxClass: 'border-amber-200/80 bg-amber-50/50 text-slate-900',
    dotClass: 'border-amber-500 bg-amber-100',
    icon: <MessageSquareQuote className="h-3.5 w-3.5 text-amber-600" />,
    isInternal,
  };
}

export default function VideoHistoryModal({
  videoId,
  isOpen,
  onClose,
  videoTitle,
}: VideoHistoryModalProps) {
  const [history, setHistory] = useState<VideoFeedbackLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<ThreadFilter>('all');

  useEffect(() => {
    if (isOpen) {
      setLoading(true);
      setFilter('all');
      getVideoFeedbackHistory(videoId).then(data => {
        setHistory((data as VideoFeedbackLog[]) || []);
        setLoading(false);
      });
    }
  }, [isOpen, videoId]);

  const internalCount = useMemo(
    () =>
      history.filter(
        l => l.visibility === 'internal' || l.author_type === 'id' || l.author_type === 'admin',
      ).length,
    [history],
  );
  const externalCount = history.length - internalCount;

  const visibleHistory = useMemo(() => {
    if (filter === 'internal') {
      return history.filter(
        l => l.visibility === 'internal' || l.author_type === 'id' || l.author_type === 'admin',
      );
    }
    if (filter === 'external') {
      return history.filter(
        l => l.visibility !== 'internal' && l.author_type !== 'id' && l.author_type !== 'admin',
      );
    }
    return history;
  }, [history, filter]);

  return (
    <Dialog.Root open={isOpen} onOpenChange={open => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] animate-in fade-in" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 grid w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl duration-200">
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="min-w-0">
              <Dialog.Title className="font-display flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900">
                <HistoryIcon className="h-5 w-5 text-slate-500" />
                Feedback &amp; Revision Thread
              </Dialog.Title>
              <Dialog.Description className="mt-1 truncate text-[13px] text-slate-500">
                {videoTitle}
              </Dialog.Description>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
              <span className="sr-only">Close</span>
            </button>
          </div>

          {internalCount > 0 && externalCount > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `All (${history.length})` },
                  { id: 'internal', label: `ID / Internal (${internalCount})` },
                  { id: 'external', label: `Lecturer / External (${externalCount})` },
                ] as const
              ).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={cn(
                    'cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                    filter === tab.id
                      ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          <div className="max-h-[460px] space-y-4 overflow-y-auto pr-2">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
                <Loader2 className="h-5 w-5 animate-spin text-[color:var(--brand)]" />
                Loading feedback thread…
              </div>
            ) : visibleHistory.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-10 text-center text-sm text-slate-500">
                No feedback or revision history recorded yet.
              </div>
            ) : (
              <div className="relative space-y-4 pl-6 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-px before:bg-slate-200">
                {visibleHistory.map(log => {
                  const style = resolveLogStyle(log);
                  return (
                    <div key={log.id} className="relative">
                      <span
                        className={cn(
                          'absolute -left-6 top-1.5 h-3.5 w-3.5 rounded-full border-2',
                          style.dotClass,
                        )}
                      />

                      <div className="mb-1.5 flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold',
                            style.pillClass,
                          )}
                        >
                          {style.icon}
                          {style.roleLabel}
                        </span>
                        {style.isInternal && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10.5px] font-medium text-slate-500">
                            <Lock className="h-2.5 w-2.5" />
                            Internal only
                          </span>
                        )}
                        <span className="text-[11.5px] text-slate-400">
                          {format(new Date(log.created_at), 'd MMM yyyy, HH:mm')}
                        </span>
                      </div>

                      <div
                        className={cn(
                          'rounded-xl border px-3.5 py-2.5 text-[13.5px] leading-relaxed whitespace-pre-wrap break-words',
                          style.boxClass,
                        )}
                      >
                        {log.feedback_text}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
