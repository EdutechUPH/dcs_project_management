// src/app/feedback/[slug]/FeedbackSurveyForm.tsx
'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Loader2 } from 'lucide-react';
import { type Project } from '@/lib/types';
import { cn } from '@/lib/utils';

type RatingKey =
  | 'rating_pre_production'
  | 'rating_communication'
  | 'rating_quality'
  | 'rating_timeliness'
  | 'rating_final_product'
  | 'rating_recommendation';

function getRatingQuestions(hasVideos: boolean): { key: RatingKey; number: number; question: string }[] {
  return [
    {
      key: 'rating_pre_production',
      number: 1,
      question:
        'The pre-production process (planning, consultation, coordination) was clear and helpful.',
    },
    {
      key: 'rating_communication',
      number: 2,
      question: 'Communication with the Digital Content Specialist team was effective.',
    },
    {
      key: 'rating_quality',
      number: 3,
      question: hasVideos
        ? 'The quality of the video and audio production was satisfactory.'
        : 'The quality of the deliverables and production was satisfactory.',
    },
    {
      key: 'rating_timeliness',
      number: 4,
      question: 'The project was completed in a timely manner.',
    },
    {
      key: 'rating_final_product',
      number: 5,
      question: hasVideos
        ? 'I am satisfied with the final edited video result.'
        : 'I am satisfied with the final result.',
    },
    {
      key: 'rating_recommendation',
      number: 6,
      question: hasVideos
        ? 'I would recommend this video production service to colleagues or other units.'
        : 'I would recommend this Digital Content Specialist service to colleagues or other units.',
    },
  ];
}

function RatingInput({
  id,
  number,
  question,
  value,
  missing,
  onSelect,
}: {
  id: string;
  number: number;
  question: string;
  value: number | null;
  missing: boolean;
  onSelect: (val: number) => void;
}) {
  return (
    <div
      id={id}
      className={cn(
        'border-b border-slate-100 pb-5 last:border-b-0 last:pb-0 transition-colors',
        missing && 'rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 last:border-b',
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-[14px] font-medium leading-snug text-slate-900">
          <span className="mr-1.5 text-slate-400">{number}.</span>
          {question}
        </p>
        {missing && (
          <span className="text-xs font-semibold text-rose-600">Please choose a rating</span>
        )}
      </div>

      <div
        role="radiogroup"
        aria-label={question}
        className="mt-3 flex items-center justify-between gap-3"
      >
        <span className="hidden text-[11.5px] text-slate-400 sm:inline">Strongly disagree</span>
        <div className="grid flex-1 grid-cols-5 gap-2.5 sm:w-[280px] sm:flex-none">
          {[1, 2, 3, 4, 5].map(score => {
            const active = value === score;
            return (
              <button
                key={score}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onSelect(score)}
                className={cn(
                  'inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-xl border text-sm font-semibold tabular-nums leading-none transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[var(--brand-ring)]',
                  active
                    ? 'border-[var(--brand)] bg-[var(--brand)] text-white shadow-2xs'
                    : missing
                      ? 'border-rose-300 bg-white text-slate-700 hover:border-rose-400 hover:bg-rose-50'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50',
                )}
              >
                {score}
              </button>
            );
          })}
        </div>
        <span className="hidden text-[11.5px] text-slate-400 sm:inline">Strongly agree</span>
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-slate-400 sm:hidden">
        <span>Strongly disagree</span>
        <span>Strongly agree</span>
      </div>
    </div>
  );
}

export default function FeedbackSurveyForm({
  project,
  submissionUuid,
  hasVideos = true,
  hasDeliverables = false,
  onSubmitted,
}: {
  project: Project;
  submissionUuid: string;
  hasVideos?: boolean;
  hasDeliverables?: boolean;
  onSubmitted?: (submittedAt: string) => void;
}) {
  const router = useRouter();
  const ratingQuestions = getRatingQuestions(hasVideos);
  const [ratings, setRatings] = useState<Record<RatingKey, number | null>>({
    rating_pre_production: null,
    rating_communication: null,
    rating_quality: null,
    rating_timeliness: null,
    rating_final_product: null,
    rating_recommendation: null,
  });
  const [missingKeys, setMissingKeys] = useState<RatingKey[]>([]);
  const [needsImprovement, setNeedsImprovement] = useState<'Yes' | 'No' | ''>('');
  const [improvementAspects, setImprovementAspects] = useState('');
  const [overallComments, setOverallComments] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const requesterName = project.lecturers?.name || project.requester_name;

  const handleSelectRating = (key: RatingKey, value: number) => {
    setRatings(prev => ({ ...prev, [key]: value }));
    setMissingKeys(prev => prev.filter(k => k !== key));
    if (errorMessage) setErrorMessage('');
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    const unanswered = ratingQuestions.filter(q => ratings[q.key] === null).map(q => q.key);
    if (unanswered.length > 0) {
      setMissingKeys(unanswered);
      setErrorMessage(
        unanswered.length === 1
          ? 'Please answer the highlighted rating question before submitting.'
          : `Please answer all ${unanswered.length} highlighted rating questions before submitting.`,
      );
      document
        .getElementById(`question-${unanswered[0]}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setErrorMessage('');
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/feedback/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submissionUuid,
          ...ratings,
          needs_improvement: needsImprovement === 'Yes',
          improvement_aspects: improvementAspects,
          overall_experience_comments: overallComments,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        submittedAt?: string;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setErrorMessage(
          payload.error || 'Could not save your feedback right now. Please try again.',
        );
        setIsSubmitting(false);
        return;
      }

      onSubmitted?.(payload.submittedAt || new Date().toISOString());
      router.push('/feedback/thank-you');
    } catch {
      setErrorMessage(
        'Connection interrupted while saving. Your answers are still here — please click Submit feedback again.',
      );
      setIsSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-8">
      <div className="border-b border-slate-100 pb-5">
        <h2 className="font-display text-[22px] font-bold tracking-[-0.02em] text-slate-900">
          Final Satisfaction Survey
        </h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-slate-600">
          {hasVideos && !hasDeliverables
            ? 'All videos for '
            : !hasVideos && hasDeliverables
              ? 'All deliverables for '
              : hasVideos && hasDeliverables
                ? 'All items for '
                : 'Thank you for collaborating on '}
          <strong className="text-slate-900">{project.course_name}</strong>
          {requesterName ? ` (${requesterName})` : ''}
          {hasVideos || hasDeliverables ? ' are approved! ' : '! '}
          Please take a minute to rate your experience with the CTL Digital Content Specialist team.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-6">
        <div className="space-y-5">
          {ratingQuestions.map(q => (
            <RatingInput
              key={q.key}
              id={`question-${q.key}`}
              number={q.number}
              question={q.question}
              value={ratings[q.key]}
              missing={missingKeys.includes(q.key)}
              onSelect={val => handleSelectRating(q.key, val)}
            />
          ))}
        </div>

        <div className="space-y-4 border-t border-slate-100 pt-5">
          <div>
            <p className="text-[14px] font-medium text-slate-900">
              Is there any aspect of our service that needs improvement?{' '}
              <span className="text-xs font-normal text-slate-400">(optional)</span>
            </p>
            <div className="mt-2.5 flex gap-4 text-sm text-slate-700">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="needs_improvement"
                  value="Yes"
                  checked={needsImprovement === 'Yes'}
                  onChange={() => setNeedsImprovement('Yes')}
                  className="h-4 w-4 accent-[var(--brand)]"
                />
                Yes
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="needs_improvement"
                  value="No"
                  checked={needsImprovement === 'No'}
                  onChange={() => setNeedsImprovement('No')}
                  className="h-4 w-4 accent-[var(--brand)]"
                />
                No
              </label>
            </div>
          </div>

          <div>
            <label
              htmlFor="improvement_aspects"
              className="block text-[14px] font-medium text-slate-900"
            >
              What aspects could be improved?{' '}
              <span className="text-xs font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              name="improvement_aspects"
              id="improvement_aspects"
              rows={3}
              value={improvementAspects}
              onChange={e => setImprovementAspects(e.target.value)}
              placeholder="Share any suggestions for how we can serve you better…"
              className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-ring)]"
            />
          </div>

          <div>
            <label
              htmlFor="overall_experience_comments"
              className="block text-[14px] font-medium text-slate-900"
            >
              Overall comments about your experience{' '}
              <span className="text-xs font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              name="overall_experience_comments"
              id="overall_experience_comments"
              rows={3}
              value={overallComments}
              onChange={e => setOverallComments(e.target.value)}
              placeholder="Anything else you’d like to share with the CTL team…"
              className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-ring)]"
            />
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-4 border-t border-slate-100 pt-5">
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--brand)] px-6 text-sm font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[var(--brand-hover)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Submitting…
              </>
            ) : (
              'Submit feedback'
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
