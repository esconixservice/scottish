"use client";

import { formatInr, type MembershipPlanDto, type MembershipTier, type UpsertMembershipPlanInput } from "@scottish/shared";
import { Crown, Plus, X } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AdminButton, AdminCard, Field, Segmented } from "@/components/admin/ui";
import { useSaveSettings } from "@/features/admin/SettingsScreen";
import { TierTick } from "@/features/home/tiers";
import { adminApi, adminKeys } from "@/lib/admin-api";
import { ContentManager, type ContentFormComponent, FormActions } from "./ContentManager";

export function MembershipAdminScreen() {
  return (
    <ContentManager<MembershipPlanDto, UpsertMembershipPlanInput>
      name="membership"
      api={adminApi.membership}
      title="Membership"
      subtitle="Listed on the home page's Membership card; View Plans shows the details. Display only: members join by WhatsApp or at the counter."
      noun="Plan"
      emptyIcon={Crown}
      emptyDescription="Add plans like Silver or Gold. Until there is one, the card says plans are coming soon."
      itemLabel={(plan) => plan.name}
      Form={MembershipForm}
      intro={<SubtitleCard />}
      renderItem={(plan) => (
        <div className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-2 truncate font-bold text-ink">
                <TierTick tier={plan.tier} tierColor={plan.tierColor} />
                {plan.name}
              </p>
              <p className="text-xs text-ink/55">{plan.duration}</p>
            </div>
            <div className="text-right">
              <p className="font-display text-2xl leading-none text-ink">{formatInr(plan.price)}</p>
            </div>
          </div>
          <ul className="mt-3 space-y-1 text-xs text-ink/65">
            {plan.benefits.slice(0, 4).map((benefit) => (
              <li key={benefit}>• {benefit}</li>
            ))}
            {plan.benefits.length > 4 && <li className="text-ink/45">+{plan.benefits.length - 4} more</li>}
          </ul>
        </div>
      )}
    />
  );
}

const MembershipForm: ContentFormComponent<MembershipPlanDto, UpsertMembershipPlanInput> = ({ item, pending, error, onSubmit, onCancel }) => {
  const [name, setName] = useState(item?.name ?? "");
  const [price, setPrice] = useState(item ? String(item.price) : "");
  const [duration, setDuration] = useState(item?.duration ?? "1 month");
  const [benefits, setBenefits] = useState<string[]>(item?.benefits.length ? item.benefits : [""]);
  const [tier, setTier] = useState<MembershipTier>(item?.tier ?? "silver");
  const [tierColor, setTierColor] = useState(item?.tierColor || "#5e6b2a");
  const [submitted, setSubmitted] = useState(false);

  const errors = {
    name: name.trim().length < 2 ? "At least 2 characters" : null,
    price: !/^\d+(?:\.\d{1,2})?$/.test(price.trim()) ? "Enter an amount in rupees" : null,
    duration: duration.trim() === "" ? "e.g. 1 month" : null,
    tierColor: tier === "custom" && !/^#[0-9a-fA-F]{6}$/.test(tierColor.trim()) ? "Use a colour like #5E6B2A" : null,
  };
  const valid = Object.values(errors).every((value) => value === null);
  const show = (key: keyof typeof errors) => (submitted ? errors[key] : null);

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);
        if (!valid) return;
        onSubmit({
          name: name.trim(),
          price: Number(price.trim()),
          duration: duration.trim(),
          benefits: benefits.map((benefit) => benefit.trim()).filter(Boolean),
          tier,
          tierColor: tier === "custom" ? tierColor.trim().toLowerCase() : "",
        });
      }}
    >
      <Field label="Plan name" placeholder="Monthly Pass" value={name} maxLength={40} onChange={(event) => setName(event.target.value)} error={show("name")} data-autofocus />
      <div>
        <p className="mb-1.5 text-xs font-bold text-ink/70">Card style</p>
        <div className="flex flex-wrap items-center gap-3">
          <Segmented<MembershipTier>
            label="Card style"
            layoutId="tier-style"
            value={tier}
            onChange={setTier}
            options={[
              { value: "silver", label: "Silver" },
              { value: "gold", label: "Gold" },
              { value: "custom", label: "Custom colour" },
            ]}
          />
          <TierTick tier={tier} tierColor={tierColor} className="size-7" />
        </div>
        {tier === "custom" && (
          <div className="mt-3 flex items-end gap-3">
            <label className="flex flex-col text-xs font-bold text-ink/70">
              Pick
              <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(tierColor) ? tierColor : "#000000"} onChange={(event) => setTierColor(event.target.value)} className="mt-1.5 h-10 w-14 cursor-pointer rounded-xl border border-felt/15 bg-white p-1" />
            </label>
            <div className="flex-1">
              <Field label="Hex colour" value={tierColor} maxLength={7} onChange={(event) => setTierColor(event.target.value)} error={show("tierColor")} />
            </div>
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Price (₹)" inputMode="decimal" placeholder="999" value={price} onChange={(event) => setPrice(event.target.value)} error={show("price")} />
        <Field label="Duration" placeholder="1 month" value={duration} maxLength={30} onChange={(event) => setDuration(event.target.value)} error={show("duration")} />
      </div>
      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-xs font-bold text-ink/70">Benefits</legend>
        {benefits.map((benefit, index) => (
          <div key={index} className="flex gap-2">
            <input
              aria-label={`Benefit ${index + 1}`}
              value={benefit}
              maxLength={80}
              placeholder="e.g. 10 hours of snooker"
              onChange={(event) => setBenefits((current) => current.map((entry, position) => (position === index ? event.target.value : entry)))}
              className="h-10 w-full rounded-2xl border border-felt/15 bg-white px-3.5 text-sm text-ink outline-none focus:border-felt focus:ring-2 focus:ring-felt/20"
            />
            <AdminButton size="sm" variant="ghost" className="!h-10 !px-2.5" aria-label={`Remove benefit ${index + 1}`} onClick={() => setBenefits((current) => current.filter((_, position) => position !== index))}>
              <X aria-hidden className="size-4" />
            </AdminButton>
          </div>
        ))}
        {benefits.length < 12 && (
          <AdminButton size="sm" variant="outline" icon={Plus} onClick={() => setBenefits((current) => [...current, ""])}>
            Add benefit
          </AdminButton>
        )}
      </fieldset>
      <FormActions pending={pending} error={error} onCancel={onCancel} />
    </form>
  );
};

/** The line under "MEMBERSHIP" on the home page card. Stored in settings, not on a plan. */
function SubtitleCard() {
  const settings = useQuery({ queryKey: adminKeys.settings, queryFn: adminApi.settings });
  const current = settings.data?.membershipSubtitle;
  return (
    <AdminCard className="mb-4">
      {current === undefined ? (
        <p className="text-sm text-ink/55">Loading card subtitle…</p>
      ) : (
        <SubtitleForm key={current} current={current} />
      )}
    </AdminCard>
  );
}

function SubtitleForm({ current }: { current: string }) {
  const [value, setValue] = useState(current);
  const save = useSaveSettings("Card subtitle saved");
  const trimmed = value.trim();
  const error = trimmed.length < 2 ? "At least 2 characters" : null;
  return (
    <form
      noValidate
      className="flex flex-col gap-3 sm:flex-row sm:items-end"
      onSubmit={(event) => {
        event.preventDefault();
        if (!error) save.mutate({ membershipSubtitle: trimmed });
      }}
    >
      <div className="flex-1">
        <Field label="Card subtitle on the home page" value={value} maxLength={60} onChange={(event) => setValue(event.target.value)} error={value !== current ? error : null} hint="Shown under MEMBERSHIP, e.g. Exclusive member perks" />
      </div>
      <AdminButton type="submit" disabled={save.isPending || trimmed === current || error !== null} className="sm:mb-6">
        Save
      </AdminButton>
    </form>
  );
}
