import { type InputHTMLAttributes, useId } from "react";

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  label: string;
  error?: string | null;
  hint?: string;
  /** Fixed text shown inside the field before the input, e.g. "+91". */
  prefix?: string;
}

/** Dark input with a visible label and an inline, announced error. */
export function TextField({ label, error, hint, prefix, className = "", ...input }: TextFieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  const message = error ?? hint;

  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-muted">
        {label}
      </label>
      <div
        className={`flex h-12 items-center rounded-xl border bg-surface transition-colors focus-within:border-felt-bright focus-within:ring-2 focus-within:ring-felt/40 ${
          error ? "border-danger" : "border-text/12"
        }`}
      >
        {prefix && <span className="pl-4 text-base font-semibold text-muted">{prefix}</span>}
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? messageId : undefined}
          className={`h-full w-full min-w-0 rounded-xl bg-transparent text-base text-text outline-none placeholder:text-muted/60 ${prefix ? "pr-4 pl-2" : "px-4"}`}
          {...input}
        />
      </div>
      {message && (
        <p id={messageId} role={error ? "alert" : undefined} className={`mt-1.5 text-xs ${error ? "font-semibold text-danger" : "text-muted"}`}>
          {message}
        </p>
      )}
    </div>
  );
}
