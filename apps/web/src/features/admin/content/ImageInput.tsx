"use client";

import { useQuery } from "@tanstack/react-query";
import { ImagePlus, Loader2, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { AdminButton, Field } from "@/components/admin/ui";
import { adminApi, adminKeys, uploadImage } from "@/lib/admin-api";
import { errorMessage } from "@/lib/api-error";

const MAX_BYTES = 10 * 1024 * 1024;

export interface PickedImage {
  imageUrl: string;
  /** Set only for files uploaded to Cloudinary from here. */
  publicId?: string;
}

/**
 * Image picker: uploads straight to Cloudinary when it is configured, and
 * always accepts a pasted https URL as a fallback.
 */
export function ImageInput({ label, value, onChange, required = false }: { label: string; value: PickedImage; onChange: (next: PickedImage) => void; required?: boolean }) {
  const uploads = useQuery({ queryKey: adminKeys.uploads, queryFn: adminApi.uploadsConfigured, staleTime: Infinity });
  const fileInput = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canUpload = uploads.data?.configured === true;

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("Choose an image file (JPG, PNG or WebP).");
    if (file.size > MAX_BYTES) return setError("That image is over 10 MB. Pick a smaller one.");
    setError(null);
    setUploading(true);
    try {
      onChange(await uploadImage(file));
    } catch (uploadError) {
      setError(errorMessage(uploadError, "Upload failed. Try again or paste an image URL."));
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-bold text-ink/70">
        {label}
        {!required && <span className="font-semibold text-ink/45"> (optional)</span>}
      </p>
      {value.imageUrl ? (
        <div className="relative overflow-hidden rounded-2xl border border-felt/15 bg-ink/5">
          {/* eslint-disable-next-line @next/next/no-img-element -- admin preview of an arbitrary URL */}
          <img src={value.imageUrl} alt="" className="max-h-56 w-full object-cover" />
          <button
            type="button"
            onClick={() => onChange({ imageUrl: "" })}
            aria-label="Remove image"
            className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-ink/70 text-white outline-none hover:bg-ink focus-visible:ring-2 focus-visible:ring-white"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
      ) : (
        canUpload && (
          <label
            htmlFor={inputId}
            className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-felt/25 px-4 py-8 text-center text-sm font-semibold text-ink/60 transition-colors hover:border-felt hover:text-ink"
          >
            {uploading ? <Loader2 aria-hidden className="size-6 animate-spin text-felt" /> : <ImagePlus aria-hidden className="size-6 text-felt" />}
            {uploading ? "Uploading…" : "Upload a photo"}
            <span className="text-xs font-normal text-ink/45">JPG, PNG or WebP, up to 10 MB</span>
          </label>
        )
      )}
      <input
        ref={fileInput}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="sr-only"
        disabled={uploading || !canUpload}
        onChange={(event) => void pick(event.target.files?.[0])}
      />
      {!value.publicId && (
        <Field
          label={canUpload ? "…or paste an image URL" : "Image URL"}
          placeholder="https://…"
          value={value.imageUrl}
          onChange={(event) => onChange({ imageUrl: event.target.value.trim() })}
          hint={uploads.data && !canUpload ? "Uploads turn on once Cloudinary keys are set (see README)." : undefined}
          error={value.imageUrl && !/^(https:\/\/|\/)/.test(value.imageUrl) ? "Use an https:// link" : null}
        />
      )}
      {value.publicId && (
        <AdminButton size="sm" variant="ghost" onClick={() => fileInput.current?.click()} disabled={uploading}>
          Replace photo
        </AdminButton>
      )}
      {error && (
        <p role="alert" className="text-xs font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
