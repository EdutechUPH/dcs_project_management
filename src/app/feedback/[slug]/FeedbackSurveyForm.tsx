// src/app/feedback/[slug]/FeedbackSurveyForm.tsx
'use client';

import { useActionState, useState } from 'react';
import { submitFeedback } from './actions';
import SubmitButton from '@/components/SubmitButton';
import { type Project } from '@/lib/types';
import { cn } from '@/lib/utils';

function RatingInput({
  number,
  question,
  name,
}: {
  number: number;
  question: string;
  name: string;
}) {
  const [selected, setSelected] = useState<number | null>(null);

  return (
    <div className="border-b border-slate-100 pb-5 last:border-b-0 last:pb-0">
      <p className="text-[14px] font-medium leading-snug text-slate-900">
        <span className="mr-1.5 text-slate-400">{number}.</span>
        {question}
      </p>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="hidden text-[11.5px] text-slate-400 sm:inline">Strongly disagree</span>
        <div className="grid flex-1 grid-cols-5 gap-2 sm:max-w-xs sm:flex-none">
          {[1, 2, 3, 4, 5].map(value => {
            const active = selected === value;
            return (
              <label
                key={value}
                className={cn(
                  'flex h-10 cursor-pointer items-center justify-center rounded-lg border text-sm font-semibold transition-colors duration-150',
                  active
                    ? 'border-[var(--brand)] bg-[var(--brand)] text-white shadow-2xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50',
                )}
              >
                <input
                  type="radio"
                  name={name}
                  value={value}
                  required
                  checked={active}
                  onChange={() => setSelected(value)}
                  className="sr-only"
                />
                {value}
              </label>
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
}: {
  project: Project;
  submissionUuid: string;
}) {
  const submitFeedbackWithUuid = submitFeedback.bind(null, submissionUuid);
  const [state, formAction] = useActionState(submitFeedbackWithUuid, { message: '' });

  const requesterName = project.lecturers?.name || project.requester_name;

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-8">
      <div className="border-b border-slate-100 pb-5">
        <h2 className="font-display text-[22px] font-bold tracking-[-0.02em] text-slate-900">
          Final Satisfaction Survey
        </h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-slate-600">
          All videos for <strong className="text-slate-900">{project.course_name}</strong>
          {requesterName ? ` (${requesterName})` : ''} are approved! Please take a minute to rate
          your experience with the CTL Digital Content Specialist team.
        </p>
      </div>

      <form action={formAction} className="mt-6 space-y-6">
        <div className="space-y-5">
          <RatingInput
            number={1}
            question="The pre-production process (planning, consultation, coordination) was clear and helpful."
            name="rating_pre_production"
          />
          <RatingInput
            number={2}
            question="Communication with the Digital Content Specialist team was effective."
            name="rating_communication"
          />
          <RatingInput
            number={3}
            question="The quality of the video and audio production was satisfactory."
            name="rating_quality"
          />
          <RatingInput
            number={4}
            question="The project was completed in a timely manner."
            name="rating_timeliness"
          />
          <RatingInput
            number={5}
            question="I am satisfied with the final edited video result."
            name="rating_final_product"
          />
          <RatingInput
            number={6}
            question="I would recommend this video production service to colleagues or other units."
            name="rating_recommendation"
          />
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
                  className="h-4 w-4 accent-[var(--brand)]"
                />
                Yes
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="needs_improvement"
                  value="No"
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
              placeholder="Anything else you’d like to share with the CTL team…"
              className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-ring)]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-4 border-t border-slate-100 pt-5">
          {state?.message && (
            <p className="text-sm font-medium text-rose-600">{state.message}</p>
          )}
          <SubmitButton
            className="inline-flex h-10 cursor-pointer items-center justify-center rounded-lg bg-[var(--brand)] px-6 text-sm font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[var(--brand-hover)] disabled:opacity-60"
            pendingText="Submitting…"
          >
            Submit feedback
          </SubmitButton>
        </div>
      </form>
    </div>
  );
}
