"use client";

import {
  type AdminSettingsDto,
  bookingPrice,
  type ContactDetails,
  type GameImages,
  formatHour,
  formatInr,
  type HourlyRates,
  slotHours,
  UNIT_TYPE_LABELS,
  UNIT_TYPES,
  type UpdateSettingsInput,
} from "@scottish/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Copy, CreditCard, Loader2, WifiOff } from "lucide-react";
import { type FormEvent, type ReactNode, useState, useSyncExternalStore } from "react";
import { useToast } from "@/components/admin/Toaster";
import { AdminButton, AdminCard, EmptyState, Field, PageHeader, SelectField, Skeleton, Switch } from "@/components/admin/ui";
import { ImageInput } from "@/features/admin/content/ImageInput";
import { adminApi, adminKeys } from "@/lib/admin-api";
import { errorMessage } from "@/lib/api-error";

const WEBHOOK_PATH = "/api/payments/webhook";
const noopSubscribe = () => () => {};
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

/** Saves a partial settings update and refreshes every view that depends on settings. */
export function useSaveSettings(successTitle: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (input: UpdateSettingsInput) => adminApi.updateSettings(input),
    onSuccess: (saved) => {
      queryClient.setQueryData(adminKeys.settings, saved);
      void queryClient.invalidateQueries({ queryKey: adminKeys.availabilityAll });
      toast({ tone: "success", title: successTitle });
    },
    onError: (error) => toast({ tone: "error", title: "Not saved", description: errorMessage(error) }),
  });
}

export function SettingsScreen() {
  const settings = useQuery({ queryKey: adminKeys.settings, queryFn: adminApi.settings });
  return (
    <div>
      <PageHeader title="Settings" subtitle="Payments, hours, prices and contact details. Changes reach the website within seconds." />
      {settings.data ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <PaymentsCard settings={settings.data} />
          <RatesCard key={JSON.stringify(settings.data.hourlyRates)} settings={settings.data} />
          <GameCardsCard key={JSON.stringify(settings.data.gameImages)} images={settings.data.gameImages} />
          <HoursCard settings={settings.data} />
          <ContactCard key={JSON.stringify(settings.data.contact)} contact={settings.data.contact} />
        </div>
      ) : settings.isError ? (
        <AdminCard>
          <EmptyState
            icon={WifiOff}
            title="Couldn't load settings"
            description={errorMessage(settings.error)}
            action={<AdminButton onClick={() => void settings.refetch()}>Try again</AdminButton>}
          />
        </AdminCard>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-72 rounded-card-sm" />
          ))}
        </div>
      )}
    </div>
  );
}

function CardTitle({ title, subtitle, aside }: { title: string; subtitle: string; aside?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h2 className="font-bold text-ink">{title}</h2>
        <p className="mt-0.5 text-xs text-ink/55">{subtitle}</p>
      </div>
      {aside}
    </div>
  );
}

// ---------- Payments ----------

function PaymentsCard({ settings }: { settings: AdminSettingsDto }) {
  const save = useSaveSettings(settings.onlinePaymentEnabled ? "Online payment turned off" : "Online payment turned on");
  const { toast } = useToast();
  const on = settings.onlinePaymentEnabled;
  const missingRates = UNIT_TYPES.filter((type) => (settings.hourlyRates[type] ?? 0) < 1);
  const webhookUrl = useSyncExternalStore(noopSubscribe, () => `${window.location.origin}${WEBHOOK_PATH}`, () => WEBHOOK_PATH);

  return (
    <AdminCard className="xl:col-span-2">
      <CardTitle
        title="Online payment (Razorpay)"
        subtitle={
          on
            ? "On: customers pay the full amount when booking and the slot confirms automatically."
            : "Off: bookings arrive as requests. You call the customer, then accept them."
        }
        aside={
          <div className="flex items-center gap-3">
            {settings.paymentsMode && (
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${settings.paymentsMode === "live" ? "bg-felt text-white" : "border border-ink/20 text-ink/70"}`}>
                {settings.paymentsMode === "live" ? "Live keys" : "Test mode"}
              </span>
            )}
            {save.isPending && <Loader2 aria-hidden className="size-4 animate-spin text-felt" />}
            <Switch
              label="Online payment"
              checked={on}
              disabled={save.isPending || (!on && !settings.paymentsConfigured)}
              onChange={(next) => save.mutate({ onlinePaymentEnabled: next })}
            />
          </div>
        }
      />
      <ul className="grid gap-2 text-sm sm:grid-cols-3">
        <StatusLine ok={settings.paymentsConfigured} okText="API keys set" badText="RAZORPAY_KEY_ID / KEY_SECRET missing" />
        <StatusLine ok={settings.webhookConfigured} okText="Webhook secret set" badText="RAZORPAY_WEBHOOK_SECRET missing (backup confirmation off)" warn />
        <StatusLine ok={missingRates.length === 0} okText="Every game has a rate" badText={`No rate for ${missingRates.map((type) => UNIT_TYPE_LABELS[type]).join(", ")}: can't be paid online`} warn={!on} />
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-ink/[0.03] px-3 py-2.5 text-xs">
        <CreditCard aria-hidden className="size-4 text-ink/50" />
        <span className="text-ink/60">Webhook URL (events: payment.captured, payment.failed, order.paid):</span>
        <code className="min-w-0 flex-1 truncate font-mono text-ink">{webhookUrl}</code>
        <AdminButton
          size="sm"
          variant="ghost"
          icon={Copy}
          onClick={() => {
            void navigator.clipboard?.writeText(webhookUrl).then(() => toast({ tone: "success", title: "Webhook URL copied" }));
          }}
        >
          Copy
        </AdminButton>
      </div>
    </AdminCard>
  );
}

function StatusLine({ ok, okText, badText, warn = false }: { ok: boolean; okText: string; badText: string; warn?: boolean }) {
  return (
    <li className={`flex items-start gap-2 rounded-2xl border px-3 py-2 ${ok ? "border-felt/20 text-ink" : warn ? "border-ink/15 text-ink/70" : "border-danger/30 text-danger"}`}>
      {ok ? <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-felt" /> : <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />}
      <span className="text-xs font-semibold">{ok ? okText : badText}</span>
    </li>
  );
}

// ---------- Rates ----------

const RATE_PATTERN = /^\d+(?:\.\d{1,2})?$/;

function RatesCard({ settings }: { settings: AdminSettingsDto }) {
  const save = useSaveSettings("Hourly rates saved");
  const [raw, setRaw] = useState<Record<keyof HourlyRates, string>>(() => {
    const entries = UNIT_TYPES.map((type) => [type, settings.hourlyRates[type] === null ? "" : String(settings.hourlyRates[type])]);
    return Object.fromEntries(entries) as Record<keyof HourlyRates, string>;
  });

  const parsed = Object.fromEntries(UNIT_TYPES.map((type) => [type, raw[type].trim() === "" ? null : Number(raw[type].trim())])) as HourlyRates;
  const invalid = UNIT_TYPES.filter((type) => {
    const value = raw[type].trim();
    return value !== "" && (!RATE_PATTERN.test(value) || Number(value) > 100_000);
  });
  const dirty = UNIT_TYPES.some((type) => parsed[type] !== settings.hourlyRates[type]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (invalid.length === 0 && dirty) save.mutate({ hourlyRates: parsed });
  };

  return (
    <AdminCard>
      <CardTitle title="Hourly rates" subtitle="1 hour = the rate, 30 minutes = half. The server always calculates the price." />
      <form noValidate onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {UNIT_TYPES.map((type) => {
            const half = bookingPrice(parsed[type], 0.5);
            return (
              <Field
                key={type}
                label={`${UNIT_TYPE_LABELS[type]} (₹ / hour)`}
                type="text"
                inputMode="decimal"
                placeholder="Not set"
                value={raw[type]}
                onChange={(event) => setRaw((current) => ({ ...current, [type]: event.target.value }))}
                error={invalid.includes(type) ? "0 to 100000, up to 2 decimals" : null}
                hint={half !== null && !invalid.includes(type) ? `30 min: ${formatInr(half)}` : "Blank = ask at counter"}
              />
            );
          })}
        </div>
        <div className="flex justify-end gap-2">
          <AdminButton
            variant="ghost"
            disabled={!dirty}
            onClick={() => setRaw(Object.fromEntries(UNIT_TYPES.map((type) => [type, settings.hourlyRates[type] === null ? "" : String(settings.hourlyRates[type])])) as Record<keyof HourlyRates, string>)}
          >
            Reset
          </AdminButton>
          <AdminButton type="submit" disabled={!dirty || invalid.length > 0 || save.isPending}>
            {save.isPending && <Loader2 aria-hidden className="size-4 animate-spin" />}
            Save rates
          </AdminButton>
        </div>
      </form>
    </AdminCard>
  );
}

// ---------- Game cards ----------

const IMAGE_PATTERN = /^(https:\/\/|\/)/;

/** Photos on the website's "What are you playing?" cards. Empty keeps the built-in photo. */
function GameCardsCard({ images }: { images: GameImages }) {
  const save = useSaveSettings("Game cards saved");
  const [draft, setDraft] = useState<GameImages>(images);
  const dirty = UNIT_TYPES.some((type) => draft[type] !== images[type]);
  const invalid = UNIT_TYPES.some((type) => draft[type] !== "" && !IMAGE_PATTERN.test(draft[type]));

  return (
    <AdminCard>
      <CardTitle
        title="Game cards"
        subtitle="Photos on the booking page's game cards (/book). Leave empty for the built-in look. Wide photos work best. A game shows only while it has active tables or stations."
      />
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (dirty && !invalid) save.mutate({ gameImages: draft });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-3">
          {UNIT_TYPES.map((type) => (
            <ImageInput
              key={type}
              label={`${UNIT_TYPE_LABELS[type]} card`}
              value={{ imageUrl: draft[type] }}
              onChange={(next) => setDraft((current) => ({ ...current, [type]: next.imageUrl }))}
            />
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <AdminButton variant="ghost" disabled={!dirty} onClick={() => setDraft(images)}>
            Reset
          </AdminButton>
          <AdminButton type="submit" disabled={!dirty || invalid || save.isPending}>
            {save.isPending && <Loader2 aria-hidden className="size-4 animate-spin" />}
            Save game cards
          </AdminButton>
        </div>
      </form>
    </AdminCard>
  );
}

// ---------- Hours ----------

type HoursForm = Pick<AdminSettingsDto, "arenaName" | "openHour" | "closeHour" | "bookingWindowDays">;

const hoursOf = (settings: AdminSettingsDto): HoursForm => ({
  arenaName: settings.arenaName,
  openHour: settings.openHour,
  closeHour: settings.closeHour,
  bookingWindowDays: settings.bookingWindowDays,
});

function HoursCard({ settings }: { settings: AdminSettingsDto }) {
  const save = useSaveSettings("Hours saved");
  const [form, setForm] = useState(() => hoursOf(settings));
  const preview = slotHours({ ...form, slotDurationHours: settings.slotDurationHours });
  const overnight = form.closeHour <= form.openHour;
  const dirty = JSON.stringify(form) !== JSON.stringify(hoursOf(settings));
  const nameError = form.arenaName.trim().length < 2 ? "At least 2 characters" : null;
  const set = <K extends keyof HoursForm>(key: K, value: HoursForm[K]) => setForm((current) => ({ ...current, [key]: value }));

  return (
    <AdminCard>
      <CardTitle title="Opening hours" subtitle="Slots after midnight belong to the day the session started." />
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (preview.length > 0 && !nameError && dirty) save.mutate({ ...form, arenaName: form.arenaName.trim() });
        }}
      >
        <Field label="Club name" value={form.arenaName} maxLength={60} onChange={(event) => set("arenaName", event.target.value)} error={nameError} />
        <div className="grid gap-3 sm:grid-cols-3">
          <SelectField label="Opens at" value={form.openHour} onChange={(event) => set("openHour", Number(event.target.value))}>
            {HOURS.map((hour) => (
              <option key={hour} value={hour}>
                {formatHour(hour)}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Closes at"
            value={form.closeHour}
            onChange={(event) => set("closeHour", Number(event.target.value))}
            hint={overnight ? (form.closeHour === form.openHour ? "Open 24 hours" : "Next morning") : undefined}
          >
            {HOURS.map((hour) => (
              <option key={hour} value={hour}>
                {formatHour(hour)}
              </option>
            ))}
          </SelectField>
          <SelectField label="Book ahead" value={form.bookingWindowDays} onChange={(event) => set("bookingWindowDays", Number(event.target.value))}>
            {Array.from({ length: 14 }, (_, index) => index + 1).map((days) => (
              <option key={days} value={days}>
                {days === 1 ? "Today only" : `${days} days`}
              </option>
            ))}
          </SelectField>
        </div>
        <p className="text-xs text-ink/55">
          {preview.length > 0
            ? `${preview.length} half-hour slots a day, ${formatHour(preview[0]!)} to ${formatHour(form.closeHour)}.`
            : "These hours don't fit a single slot."}
        </p>
        <div className="flex justify-end gap-2">
          <AdminButton variant="ghost" disabled={!dirty} onClick={() => setForm(hoursOf(settings))}>
            Reset
          </AdminButton>
          <AdminButton type="submit" disabled={!dirty || save.isPending || preview.length === 0 || nameError !== null}>
            {save.isPending && <Loader2 aria-hidden className="size-4 animate-spin" />}
            Save hours
          </AdminButton>
        </div>
      </form>
    </AdminCard>
  );
}

// ---------- Contact ----------

const CONTACT_FIELDS: { key: keyof ContactDetails; label: string; placeholder: string; hint?: string; wide?: boolean }[] = [
  { key: "address", label: "Address", placeholder: "Building, street, town, Kannur", wide: true },
  { key: "phone", label: "Phone", placeholder: "98765 43210" },
  { key: "whatsapp", label: "WhatsApp", placeholder: "98765 43210", hint: "Blank = same as phone" },
  { key: "instagram", label: "Instagram", placeholder: "scottish.club" },
  { key: "mapLink", label: "Google Maps link", placeholder: "https://maps.app.goo.gl/…", hint: "Opens directions" },
  {
    key: "mapEmbedUrl",
    label: "Map embed URL",
    placeholder: "https://www.google.com/maps/embed?pb=…",
    hint: "Google Maps → Share → Embed a map → copy the src. Blank = map from the address.",
    wide: true,
  },
  { key: "whatsappCommunityUrl", label: "WhatsApp community invite", placeholder: "https://chat.whatsapp.com/…", hint: "Shown after a booking", wide: true },
];

function ContactCard({ contact }: { contact: ContactDetails }) {
  const save = useSaveSettings("Contact details saved");
  const [form, setForm] = useState<ContactDetails>(contact);
  const dirty = JSON.stringify(form) !== JSON.stringify(contact);

  return (
    <AdminCard>
      <CardTitle title="Contact & location" subtitle="Shown in the Visit section, footer and booking screens." />
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (dirty) save.mutate({ contact: form });
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {CONTACT_FIELDS.map((field) => (
            <div key={field.key} className={field.wide ? "sm:col-span-2" : undefined}>
              <Field
                label={field.label}
                placeholder={field.placeholder}
                value={form[field.key]}
                maxLength={field.key === "mapEmbedUrl" ? 1000 : 300}
                inputMode={field.key === "phone" || field.key === "whatsapp" ? "tel" : undefined}
                onChange={(event) => setForm((current) => ({ ...current, [field.key]: event.target.value }))}
                hint={field.hint}
              />
            </div>
          ))}
        </div>
        {save.isError && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {errorMessage(save.error)}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <AdminButton variant="ghost" disabled={!dirty} onClick={() => setForm(contact)}>
            Reset
          </AdminButton>
          <AdminButton type="submit" disabled={!dirty || save.isPending}>
            {save.isPending && <Loader2 aria-hidden className="size-4 animate-spin" />}
            Save contact
          </AdminButton>
        </div>
      </form>
    </AdminCard>
  );
}
