"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, type ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { aslSetupSchema, type AslSetup } from "../model/validation";
import { ActivationCodeHelpModal } from "./script-dialogs";

const ISO_DATE = /(?:^|\D)(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?!\d)/;

function formatDob(input: string): string {
  const iso = ISO_DATE.exec(input);
  if (iso) {
    const [, year, month, day] = iso;
    return `${day.padStart(2, "0")}/${month.padStart(2, "0")}/${year}`;
  }
  const digits = input.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function AslSetupForm({
  onContinue,
}: {
  onContinue: (values: AslSetup) => Promise<string | null>;
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AslSetup>({
    resolver: zodResolver(aslSetupSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      dob: "",
      activationCode: "",
    },
  });

  async function submit(values: AslSetup) {
    const error = await onContinue(values);
    if (error) setError("activationCode", { message: error });
  }

  return (
    <form
      onSubmit={handleSubmit(submit)}
      noValidate
      className="flex flex-col gap-[23px]"
    >
      <div className="flex flex-col gap-[23px] sm:flex-row">
        <Field id="asl-first-name" label="First Name" error={errors.firstName}>
          <Input
            id="asl-first-name"
            placeholder="Enter first name"
            autoComplete="given-name"
            aria-invalid={Boolean(errors.firstName)}
            {...register("firstName")}
          />
        </Field>
        <Field id="asl-last-name" label="Last Name" error={errors.lastName}>
          <Input
            id="asl-last-name"
            placeholder="Enter last name"
            autoComplete="family-name"
            aria-invalid={Boolean(errors.lastName)}
            {...register("lastName")}
          />
        </Field>
      </div>

      <Field id="asl-dob" label="Date of Birth" error={errors.dob}>
        <Controller
          control={control}
          name="dob"
          render={({ field }) => (
            <Input
              id="asl-dob"
              inputMode="numeric"
              placeholder="DD/MM/YYYY"
              aria-invalid={Boolean(errors.dob)}
              value={field.value}
              onBlur={field.onBlur}
              onChange={(event) =>
                field.onChange(formatDob(event.target.value))
              }
            />
          )}
        />
      </Field>

      <Field
        id="asl-activation-code"
        label="Activation Code"
        error={errors.activationCode}
      >
        <Input
          id="asl-activation-code"
          placeholder="e.g., 123-ABCD"
          aria-invalid={Boolean(errors.activationCode)}
          {...register("activationCode")}
        />
      </Field>

      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={isSubmitting}
      >
        Continue
      </Button>
      <button
        type="button"
        onClick={() => setHelpOpen(true)}
        className="flex h-14 w-full items-center justify-center gap-1 rounded-card text-body-16-bold text-secondary-700 transition-colors hover:bg-secondary-500/5"
      >
        <Icon src="/icons/scripts/asl/message-question.svg" size={24} />I
        don&apos;t have my activation code
      </button>
      {helpOpen && (
        <ActivationCodeHelpModal onClose={() => setHelpOpen(false)} />
      )}
    </form>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: { message?: string };
  children: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error?.message && (
        <p className="text-body-14 text-error-500">{error.message}</p>
      )}
    </div>
  );
}
