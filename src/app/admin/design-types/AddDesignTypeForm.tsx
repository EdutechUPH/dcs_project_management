'use client';

import { useRef, useTransition } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
    <form ref={formRef} action={handleSubmit} className="flex flex-col gap-4">
      <div>
        <label htmlFor="design-type-name" className="text-sm font-medium text-gray-700">
          Type Name
        </label>
        <Input
          id="design-type-name"
          name="name"
          placeholder="e.g. Standee / Roll-Up Banner"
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
        Add Design Type
      </Button>
    </form>
  );
}
