'use client';

import { useRef, useTransition } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import {
  BRAND_BUTTON_CLASS,
  FIELD_INPUT_CLASS,
  FieldLabel,
} from '@/components/projects/FormPrimitives';
import { cn } from '@/lib/utils';
import { addUniversityUnit } from './actions';

export function AddUniversityUnitForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (formData: FormData) => {
    startTransition(async () => {
      const res = await addUniversityUnit(formData);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      toast.success('University unit added');
      formRef.current?.reset();
    });
  };

  return (
    <form ref={formRef} action={handleSubmit} className="space-y-4">
      <div>
        <FieldLabel htmlFor="unit-name" required>
          Unit / Department Name
        </FieldLabel>
        <input
          id="unit-name"
          name="name"
          placeholder="e.g. Admissions Office"
          required
          disabled={isPending}
          className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
        />
      </div>
      <button
        type="submit"
        disabled={isPending}
        className={cn(BRAND_BUTTON_CLASS, 'w-full py-2.5 text-sm')}
      >
        {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
        {isPending ? 'Adding…' : 'Add Unit'}
      </button>
    </form>
  );
}
