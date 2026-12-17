"use client";

import { Checkbox, Label } from "@louez/ui";

import { getFieldError, useFieldContext } from "@/hooks/form/form-context";

function FormConsentCheckbox({ label }: { label: string }) {
  const field = useFieldContext<boolean>();
  const errors = field.state.meta.errors;
  const error = errors[0];

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-start gap-3">
        <Checkbox
          id={field.name}
          checked={field.state.value}
          onCheckedChange={(checked) => field.handleChange(Boolean(checked))}
          aria-invalid={errors.length > 0}
          className="mt-0.5"
        />
        <Label
          htmlFor={field.name}
          className="cursor-pointer text-sm/normal font-normal text-muted-foreground"
        >
          {label}
        </Label>
      </div>
      {error && <p className="text-destructive text-xs">{getFieldError(error)}</p>}
    </div>
  );
}

export { FormConsentCheckbox };
