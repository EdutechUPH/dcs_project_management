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
import { addDesignType } from './actions';

export function AddDesignTypeForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (formData: FormData) => {
    startTransition(async () => {
      const res = await addDesignType(formData);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      toast.success('Design type added');
      formRef.current?.reset();
    });
  };

  return (
    <form ref={formRef} action={handleSubmit} className="space-y-4">
      <div>
        <FieldLabel htmlFor="design-type-name" required>
          Type Name
        </FieldLabel>
        <input
          id="design-type-name"
          name="name"
          placeholder="e.g. Standee / Roll-Up Banner"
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
        {isPending ? 'Adding…' : 'Add Design Type'}
      </button>
    </form>
  );
}
