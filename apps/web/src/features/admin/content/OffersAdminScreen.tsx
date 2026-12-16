"use client";

import { formatShortDate, istParts, type OfferDto, UNIT_TYPE_LABELS, UNIT_TYPES, type UnitType, type UpsertOfferInput } from "@scottish/shared";
import { BadgePercent, CalendarClock, Clock } from "lucide-react";
import { useState } from "react";
import { AdminButton, Field } from "@/components/admin/ui";
import { adminApi } from "@/lib/admin-api";
import { ContentManager, type ContentFormComponent, FormActions } from "./ContentManager";
import { ImageInput, type PickedImage } from "./ImageInput";

const todayIst = () => istParts(Date.now()).date;

export function OffersAdminScreen() {
  return (
    <ContentManager<OfferDto, UpsertOfferInput>
      name="offers"
      api={adminApi.offers}
      title="Offers"
      subtitle="Slides on the home page's Offers card, in this order. Display only: no discount is applied to bookings. Offers hide themselves after their last day."
      noun="Offer"
      emptyIcon={BadgePercent}
      emptyDescription="Add happy hours, student deals or tournament news. Until there is one, the card says new offers are coming."
      itemLabel={(offer) => offer.title}
      Form={OfferForm}
      renderItem={(offer) => {
        const expired = offer.validTill !== null && offer.validTill < todayIst();
        return (
          <div className="flex gap-4 p-4">
            {offer.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- admin thumbnail of an arbitrary URL
              <img src={offer.imageUrl} alt="" className="size-20 shrink-0 rounded-2xl bg-ink object-contain p-1" />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {offer.tag && <span className="rounded-full bg-felt/12 px-2 py-0.5 text-[10px] font-bold tracking-wider text-felt uppercase">{offer.tag}</span>}
                {expired && <span className="rounded-full bg-danger/12 px-2 py-0.5 text-[10px] font-bold text-danger">Ended: hidden from the site</span>}
              </div>
              <p className="mt-1 font-display text-xl leading-tight font-bold text-ink uppercase">
                {offer.value} <span className="text-base">{offer.valueLabel}</span>
              </p>
              <p className="text-sm font-semibold text-ink/80">{offer.title}</p>
              <p className="text-xs text-ink/55">{offer.games.length ? offer.games.map((game) => UNIT_TYPE_LABELS[game]).join(" • ") : "All games"}</p>
              <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-felt">
                {offer.timeText && (
                  <span className="inline-flex items-center gap-1">
                    <Clock aria-hidden className="size-3.5" /> {offer.timeText}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <CalendarClock aria-hidden className="size-3.5" /> {offer.validTill ? `Till ${formatShortDate(offer.validTill)}` : "No end date"}
                </span>
              </p>
            </div>
          </div>
        );
      }}
    />
  );
}

const OfferForm: ContentFormComponent<OfferDto, UpsertOfferInput> = ({ item, pending, error, onSubmit, onCancel }) => {
  const [title, setTitle] = useState(item?.title ?? "");
  const [tag, setTag] = useState(item?.tag ?? "");
  const [value, setValue] = useState(item?.value ?? "");
  const [valueLabel, setValueLabel] = useState(item?.valueLabel ?? "OFF");
  const [games, setGames] = useState<UnitType[]>(item?.games ?? []);
  const [timeText, setTimeText] = useState(item?.timeText ?? "");
  const [validTill, setValidTill] = useState(item?.validTill ?? "");
  const [image, setImage] = useState<PickedImage>({ imageUrl: item?.imageUrl ?? "" });
  const [submitted, setSubmitted] = useState(false);

  const errors = {
    title: title.trim().length < 2 ? "At least 2 characters" : null,
    value: value.trim() === "" ? "e.g. FLAT 25%" : null,
    validTill: validTill && !/^\d{4}-\d{2}-\d{2}$/.test(validTill) ? "Pick a date" : null,
    image: image.imageUrl && !/^(https:\/\/|\/)/.test(image.imageUrl) ? "Use an https:// link" : null,
  };
  const valid = Object.values(errors).every((entry) => entry === null);
  const show = (key: keyof typeof errors) => (submitted ? errors[key] : null);
  const toggleGame = (game: UnitType) => setGames((current) => (current.includes(game) ? current.filter((entry) => entry !== game) : [...current, game]));

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);
        if (!valid) return;
        onSubmit({
          title: title.trim(),
          tag: tag.trim(),
          value: value.trim(),
          valueLabel: valueLabel.trim(),
          games: UNIT_TYPES.filter((game) => games.includes(game)),
          timeText: timeText.trim(),
          validTill: validTill || null,
          imageUrl: image.imageUrl,
        });
      }}
    >
      <Field label="Offer name" placeholder="Student weekday deal" value={title} maxLength={60} onChange={(event) => setTitle(event.target.value)} error={show("title")} hint="Shown under the big value, and in this list" data-autofocus />
      <Field label="Tag (optional)" placeholder="STUDENT SPECIAL" value={tag} maxLength={24} onChange={(event) => setTag(event.target.value)} />
      <div className="grid grid-cols-[1.4fr_1fr] gap-3">
        <Field label="Big value" placeholder="FLAT 25%" value={value} maxLength={16} onChange={(event) => setValue(event.target.value)} error={show("value")} />
        <Field label="Value label" placeholder="OFF" value={valueLabel} maxLength={16} onChange={(event) => setValueLabel(event.target.value)} />
      </div>
      <fieldset>
        <legend className="mb-1.5 text-xs font-bold text-ink/70">Games (none picked = all games)</legend>
        <div className="flex flex-wrap gap-2">
          {UNIT_TYPES.map((game) => {
            const on = games.includes(game);
            return (
              <button
                key={game}
                type="button"
                aria-pressed={on}
                onClick={() => toggleGame(game)}
                className={`h-9 rounded-full border px-4 text-xs font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-felt ${on ? "border-felt bg-felt text-white" : "border-felt/20 bg-white text-ink/70 hover:border-felt/50"}`}
              >
                {UNIT_TYPE_LABELS[game]}
              </button>
            );
          })}
        </div>
      </fieldset>
      <Field label="Time (optional)" placeholder="11 AM – 5 PM, Mon–Fri" value={timeText} maxLength={40} onChange={(event) => setTimeText(event.target.value)} />
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Field label="Last day (optional)" type="date" min={item?.validTill && item.validTill < todayIst() ? undefined : todayIst()} value={validTill} onChange={(event) => setValidTill(event.target.value)} error={show("validTill")} hint="After this day (IST) the offer hides itself" />
        </div>
        {validTill && (
          <AdminButton size="sm" variant="ghost" className="mb-6" onClick={() => setValidTill("")}>
            No end date
          </AdminButton>
        )}
      </div>
      <ImageInput label="Image (optional, e.g. a controller on a transparent background)" value={image} onChange={setImage} />
      {show("image") && <p className="text-xs font-semibold text-danger">{show("image")}</p>}
      <FormActions pending={pending} error={error} onCancel={onCancel} />
    </form>
  );
};
