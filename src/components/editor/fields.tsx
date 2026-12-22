"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { isValidDecimal } from "@/lib/money";
import { t } from "@/i18n";

export function Field({
  label,
  hint,
  className,
  children,
  htmlFor,
}: {
  label: ReactNode;
  hint?: ReactNode;
  className?: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">
        {label}
      </Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

type TextProps = Omit<ComponentProps<typeof Input>, "onChange" | "value"> & {
  label: ReactNode;
  value: string;
  onValueChange: (value: string) => void;
  hint?: ReactNode;
  fieldClassName?: string;
};

export function TextField({ label, value, onValueChange, hint, fieldClassName, id, ...props }: TextProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <Field label={label} hint={hint} htmlFor={inputId} className={fieldClassName}>
      <Input id={inputId} value={value} onChange={(e) => onValueChange(e.target.value)} {...props} />
    </Field>
  );
}

type AreaProps = Omit<ComponentProps<typeof Textarea>, "onChange" | "value"> & {
  label: ReactNode;
  value: string;
  onValueChange: (value: string) => void;
  hint?: ReactNode;
  fieldClassName?: string;
};

export function TextAreaField({ label, value, onValueChange, hint, fieldClassName, id, ...props }: AreaProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <Field label={label} hint={hint} htmlFor={inputId} className={fieldClassName}>
      <Textarea id={inputId} value={value} onChange={(e) => onValueChange(e.target.value)} {...props} />
    </Field>
  );
}

/** Text input for decimal numbers; accepts "1,5" and "1.5", flags invalid input. */
export function DecimalInput({
  value,
  onValueChange,
  className,
  ...props
}: Omit<ComponentProps<typeof Input>, "onChange" | "value" | "type"> & {
  value: string;
  onValueChange: (value: string) => void;
}) {
  const invalid = !isValidDecimal(value);
  return (
    <Input
      inputMode="decimal"
      dir="ltr"
      autoComplete="off"
      value={value}
      aria-invalid={invalid || undefined}
      title={invalid ? t("Enter a valid number.") : undefined}
      onChange={(e) => onValueChange(e.target.value)}
      className={cn("tabular-nums", className)}
      {...props}
    />
  );
}

export function DecimalField({
  label,
  hint,
  fieldClassName,
  id,
  ...props
}: Omit<ComponentProps<typeof DecimalInput>, "id"> & { label: ReactNode; hint?: ReactNode; fieldClassName?: string; id?: string }) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <Field label={label} hint={hint} htmlFor={inputId} className={fieldClassName}>
      <DecimalInput id={inputId} {...props} />
    </Field>
  );
}

export function Section({
  id,
  icon,
  title,
  description,
  actions,
  children,
}: {
  id?: string;
  icon: ReactNode;
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20 rounded-xl border bg-card p-4 shadow-xs sm:p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary [&_svg]:size-4">
            {icon}
          </div>
          <div>
            <h2 className="text-sm font-semibold leading-tight">{title}</h2>
            {description ? <p className="mt-0.5 text-xs text-muted-foreground">{description}</p> : null}
          </div>
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
