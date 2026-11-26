'use client';

import { useRef, useTransition } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
    <form ref={formRef} action={handleSubmit} className="flex flex-col gap-4">
      <div>
        <label htmlFor="unit-name" className="text-sm font-medium text-gray-700">
          Unit / Department Name
        </label>
        <Input
          id="unit-name"
          name="name"
          placeholder="e.g. Admissions Office"
          required
          disabled={isPending}
          className="mt-1"
        />
      </div>
      <Button type="submit" disabled={isPending}>
        {isPending ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <Plus className="mr-2 h-4 w-4" />
        )}
        Add Unit
      </Button>
    </form>
  );
}
