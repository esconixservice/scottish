import "server-only";

import type {
  MembershipPlanDto,
  OfferDto,
  PublicMembershipPlanDto,
  PublicOfferDto,
  UpsertMembershipPlanInput,
  UpsertOfferInput,
} from "@scottish/shared";
import { istParts } from "@scottish/shared";
import type { Model, Types } from "mongoose";
import { now } from "../clock";
import { badRequest, notFound } from "../http";
import { bumpLive } from "../live";
import {
  type MembershipPlan,
  MembershipPlanModel,
  type MembershipPlanRecord,
  type Offer,
  OfferModel,
  type OfferRecord,
} from "../models";

/**
 * Display-only content shown on the home page: membership plans and offers.
 * None of it touches pricing or bookings. Each list has the
 * same admin operations: create, edit, hide/show, delete and reorder.
 */

type WithMeta<T> = T & { _id: Types.ObjectId; isVisible: boolean; sortOrder: number };

function contentService<TDoc extends { isVisible: boolean; sortOrder: number }, TRecord extends WithMeta<TDoc>, TDto extends { isVisible: boolean }, TInput>(config: {
  model: Model<TDoc>;
  label: string;
  toDto: (row: TRecord) => TDto;
  /** Extra condition for the public list (e.g. hide expired offers). */
  publicFilter?: () => Record<string, unknown>;
  /** Runs before a row is deleted (e.g. remove its Cloudinary asset). */
  beforeDelete?: (row: TRecord) => Promise<void>;
}) {
  const { model, label, toDto } = config;
  const SORT = { sortOrder: 1, _id: 1 } as const;

  async function nextSortOrder(): Promise<number> {
    const last = await model.findOne().sort({ sortOrder: -1 }).lean<TRecord>().exec();
    return (last?.sortOrder ?? 0) + 10;
  }

  return {
    async listPublic(): Promise<Omit<TDto, "isVisible">[]> {
      const rows = await model.find({ ...config.publicFilter?.(), isVisible: true }).sort(SORT).lean<TRecord[]>().exec();
      return rows.map((row) => {
        const dto: Partial<TDto> = { ...toDto(row) };
        delete dto.isVisible;
        return dto as Omit<TDto, "isVisible">;
      });
    },
    async listAll(): Promise<TDto[]> {
      const rows = await model.find().sort(SORT).lean<TRecord[]>().exec();
      return rows.map(toDto);
    },
    async create(input: TInput): Promise<TDto> {
      const created = await model.create({ ...input, sortOrder: await nextSortOrder() });
      await bumpLive();
      return toDto(created.toObject() as TRecord);
    },
    async update(id: string, input: Partial<TInput>): Promise<TDto> {
      const updated = await model.findByIdAndUpdate(id, { $set: input } as never, { new: true, runValidators: true }).lean<TRecord>().exec();
      if (!updated) throw notFound(`${label} not found`);
      await bumpLive();
      return toDto(updated);
    },
    async remove(id: string): Promise<void> {
      const row = await model.findById(id).lean<TRecord>().exec();
      if (!row) throw notFound(`${label} not found`);
      await config.beforeDelete?.(row);
      await model.deleteOne({ _id: row._id }).exec();
      await bumpLive();
    },
    /** `ids` is the full new order, top to bottom. */
    async reorder(ids: string[]): Promise<TDto[]> {
      const existing = await model.find({}, { _id: 1 }).lean<{ _id: Types.ObjectId }[]>().exec();
      const known = new Set(existing.map((row) => String(row._id)));
      if (ids.length !== known.size || new Set(ids).size !== ids.length || !ids.every((id) => known.has(id))) {
        throw badRequest("Send every item id exactly once, in the new order");
      }
      await model.bulkWrite(
        ids.map((id, index) => ({ updateOne: { filter: { _id: id }, update: { $set: { sortOrder: (index + 1) * 10 } } } })) as never,
      );
      await bumpLive();
      const rows = await model.find().sort(SORT).lean<TRecord[]>().exec();
      return rows.map(toDto);
    },
  };
}

export const membershipPlans = contentService<MembershipPlan, MembershipPlanRecord, MembershipPlanDto, UpsertMembershipPlanInput>({
  model: MembershipPlanModel,
  label: "Membership plan",
  toDto: (row) => ({
    id: String(row._id),
    name: row.name,
    tier: row.tier ?? "silver",
    tierColor: row.tierColor ?? "",
    price: row.price,
    duration: row.duration,
    benefits: row.benefits ?? [],
    isVisible: row.isVisible,
    sortOrder: row.sortOrder,
  }),
});

export const offers = contentService<Offer, OfferRecord, OfferDto, UpsertOfferInput>({
  model: OfferModel,
  label: "Offer",
  toDto: (row) => ({
    id: String(row._id),
    tag: row.tag ?? "",
    title: row.title,
    value: row.value ?? "",
    valueLabel: row.valueLabel ?? "",
    games: row.games ?? [],
    timeText: row.timeText ?? "",
    validTill: row.validTill ?? null,
    imageUrl: row.imageUrl,
    isVisible: row.isVisible,
    sortOrder: row.sortOrder,
  }),
  // An offer runs through its last day in IST, then disappears from the site on its own.
  publicFilter: () => ({ $or: [{ validTill: null }, { validTill: { $gte: istParts(now()).date } }] }),
});

export type { PublicMembershipPlanDto, PublicOfferDto };
