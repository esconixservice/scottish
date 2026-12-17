"use client";

import {
  type BookingDto,
  formatBusinessDate,
  formatPhone,
  formatSlotRange,
  type IsoDate,
  UNIT_TYPE_LABELS,
  UNIT_TYPES,
} from "@scottish/shared";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { CalendarCheck2, CheckCheck, CreditCard, Hourglass, Inbox, IndianRupee, type LucideIcon, MonitorPlay } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { AdminButton, AdminCard, EmptyState, Skeleton } from "@/components/admin/ui";
import { CountUp } from "@/components/CountUp";
import { adminApi, adminKeys } from "@/lib/admin-api";
import { AcceptDialog, RejectDialog, useBookingActions } from "./booking-actions";
import { useAdminToday } from "./use-admin-today";

const chartLoading = () => <Skeleton className="size-full" />;
const BookingsPerDayChart = dynamic(() => import("@/components/admin/charts/DashboardCharts").then((m) => m.BookingsPerDayChart), { ssr: false, loading: chartLoading });
const EstimatedSalesBarChart = dynamic(() => import("@/components/admin/charts/DashboardCharts").then((m) => m.EstimatedSalesBarChart), { ssr: false, loading: chartLoading });
const PeakHoursChart = dynamic(() => import("@/components/admin/charts/DashboardCharts").then((m) => m.PeakHoursChart), { ssr: false, loading: chartLoading });
const UsageDonut = dynamic(() => import("@/components/admin/charts/DashboardCharts").then((m) => m.UsageDonut), { ssr: false, loading: chartLoading });
const StatusSplitChart = dynamic(() => import("@/components/admin/charts/DashboardCharts").then((m) => m.StatusSplitChart), { ssr: false, loading: chartLoading });

const IST_DATE = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });
/** Legend swatches; the donut uses the same tokens (felt, olive, yellow). */
const TYPE_SWATCH = { snooker: "bg-felt", pool: "bg-olive", ps5: "bg-yellow" } as const;
const INR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

export function DashboardScreen() {
  const me = useQuery({ queryKey: adminKeys.me, queryFn: adminApi.me, staleTime: Infinity });
  const stats = useQuery({ queryKey: adminKeys.stats, queryFn: adminApi.stats, refetchInterval: 60_000 });
  const { today, now } = useAdminToday();

  const charts = {
    perDay: useQuery({ queryKey: [...adminKeys.charts, "per-day"], queryFn: () => adminApi.bookingsPerDay(7) }),
    peak: useQuery({ queryKey: [...adminKeys.charts, "peak"], queryFn: () => adminApi.peakHours(30) }),
    usage: useQuery({ queryKey: [...adminKeys.charts, "usage"], queryFn: () => adminApi.usageByType(30) }),
    split: useQuery({ queryKey: [...adminKeys.charts, "split"], queryFn: () => adminApi.statusSplit(30) }),
    sales: useQuery({
      queryKey: [...adminKeys.charts, "estimated-sales"],
      queryFn: adminApi.estimatedSalesLastSevenDays,
      refetchInterval: 60_000,
    }),
  };

  const statCards: { label: string; value: number | null | undefined; icon: LucideIcon; suffix?: string; href: string; currency?: boolean }[] = [
    { label: "Today's bookings", value: stats.data?.todayBookings, icon: CalendarCheck2, href: "/admin/bookings" },
    { label: "Waiting for your call", value: stats.data?.pendingCount, icon: Hourglass, href: "/admin/bookings?status=pending" },
    { label: "Confirmed today", value: stats.data?.confirmedToday, icon: CheckCheck, href: "/admin/bookings?status=confirmed" },
    {
      label: "Today's booking value",
      value: stats.data?.estimatedBookingValueToday,
      icon: IndianRupee,
      href: "/admin/bookings?status=confirmed",
      currency: true,
    },
    { label: "Paid online today", value: stats.data?.paidOnlineToday, icon: CreditCard, href: "/admin/bookings?status=confirmed", currency: true },
    {
      label: "Units in use now",
      value: stats.data?.unitsInUse,
      icon: MonitorPlay,
      suffix: stats.data ? `/ ${stats.data.totalUnits}` : undefined,
      href: "/admin/units",
    },
  ];

  return (
    <div>
      <header className="mb-8">
        <p className="text-sm font-semibold text-ink/50">{now ? IST_DATE.format(now) : " "}</p>
        <h1 className="mt-1 max-w-full font-display text-[clamp(1.875rem,7vw,3rem)] leading-[1.08] break-words text-ink md:text-5xl">
          Welcome back{me.data ? `, ${me.data.name}` : ""}
        </h1>
        <div aria-hidden className="mt-4 h-1 w-48 overflow-hidden rounded-full bg-felt/10">
          <span className="block h-full w-1/3 rounded-full bg-felt" />
        </div>
      </header>

      {/* Phones: two compact tiles a row (an odd last one spans both); larger screens: icon beside the number. */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-3 2xl:grid-cols-4 max-md:[&>*:last-child:nth-child(odd)]:col-span-2">
        {statCards.map((card, index) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 + index * 0.07, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            <Link
              href={card.href}
              className="group flex h-full flex-col items-start gap-3 rounded-card-sm border border-felt/10 bg-white p-4 shadow-admin md:flex-row md:items-center md:gap-4 md:p-5 transition-[translate,box-shadow] duration-200 outline-none hover:-translate-y-1 hover:shadow-admin-lift focus-visible:ring-2 focus-visible:ring-felt"
            >
              <span className="bg-sidebar grid size-10 shrink-0 place-items-center rounded-full text-white shadow-admin-lift md:size-12">
                <card.icon aria-hidden strokeWidth={2} className="size-5" />
              </span>
              <span className="min-w-0 max-w-full">
                <span className="block text-xs font-bold text-ink/55">{card.label}</span>
                <span className="mt-0.5 flex items-baseline gap-1.5 font-display text-[clamp(1.5rem,7vw,2.25rem)] leading-none whitespace-nowrap text-ink md:text-4xl">
                  {card.value === undefined ? (
                    <Skeleton className="h-9 w-12" />
                  ) : card.value === null ? (
                    <span className="font-sans text-base font-bold">Incomplete</span>
                  ) : card.currency ? (
                    INR.format(card.value)
                  ) : (
                    <CountUp value={card.value} />
                  )}
                  {card.suffix && <span className="text-xl text-ink/40">{card.suffix}</span>}
                </span>
                {card.value === null && (
                  <span className="mt-1 block text-xs font-semibold text-ink/50">
                    {stats.data?.unpricedConfirmedToday ?? 0} confirmed booking{stats.data?.unpricedConfirmedToday === 1 ? " has" : "s have"} no saved estimate.
                  </span>
                )}
              </span>
            </Link>
          </motion.div>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <ChartCard title="Bookings per day" subtitle="Last 7 business days" className="xl:col-span-2" delay={0.2}>
          {charts.perDay.data ? <BookingsPerDayChart data={charts.perDay.data} /> : <Skeleton className="size-full" />}
        </ChartCard>
        <ChartCard title="Games played" subtitle="Confirmed bookings, last 30 days" delay={0.27}>
          {charts.usage.data ? <UsageDonut data={charts.usage.data} /> : <Skeleton className="size-full" />}
          {charts.usage.data && (
            <ul className="absolute bottom-4 left-5 flex gap-4 text-xs font-semibold text-ink/70">
              {UNIT_TYPES.map((type) => (
                <li key={type} className="flex items-center gap-1.5">
                  <span aria-hidden className={`size-2.5 rounded-full ${TYPE_SWATCH[type]}`} /> {UNIT_TYPE_LABELS[type]}
                </li>
              ))}
            </ul>
          )}
        </ChartCard>
        <ChartCard title="Peak hours" subtitle="Requests by start time, last 30 days" className="xl:col-span-2" delay={0.34}>
          {charts.peak.data ? <PeakHoursChart data={charts.peak.data} /> : <Skeleton className="size-full" />}
        </ChartCard>
        <ChartCard title="Status split" subtitle="All bookings, last 30 days" delay={0.41}>
          {charts.split.data ? <StatusSplitChart data={charts.split.data} /> : <Skeleton className="size-full" />}
        </ChartCard>
        <ChartCard title="Last 7 Days — Estimated Sales" subtitle="Booking value (₹) · confirmed bookings only" className="xl:col-span-3" delay={0.48}>
          {charts.sales.isPending ? (
            <Skeleton className="size-full" />
          ) : charts.sales.isError && !charts.sales.data ? (
            <p role="alert" className="grid size-full place-items-center rounded-2xl bg-felt/[0.03] px-6 text-center text-sm font-semibold text-felt">
              Could not load estimated sales. Please refresh to try again.
            </p>
          ) : charts.sales.data ? (
            <div className="flex size-full flex-col">
              <div className="min-h-0 flex-1">
                <EstimatedSalesBarChart data={charts.sales.data} />
              </div>
              {charts.sales.data.every((day) => day.bookingCount === 0) && (
                <p className="text-center text-xs font-semibold text-ink/50">No confirmed bookings in this period. Each day is shown as zero.</p>
              )}
              {charts.sales.data.some((day) => day.missingEstimateCount > 0) && (
                <p className="text-center text-xs font-semibold text-ink/50">Incomplete days include confirmed bookings without a saved price.</p>
              )}
              {charts.sales.isError && (
                <p role="alert" className="text-center text-xs font-semibold text-felt">Could not refresh estimated sales; showing the last loaded data.</p>
              )}
            </div>
          ) : null}
        </ChartCard>
      </div>

      <PendingRequests today={today} />
    </div>
  );
}

function ChartCard({ title, subtitle, className = "", delay, children }: { title: string; subtitle: string; className?: string; delay: number; children: ReactNode }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
    >
      <AdminCard className="relative h-full">
        <h2 className="font-bold text-ink">{title}</h2>
        <p className="text-xs text-ink/50">{subtitle}</p>
        <div className="mt-4 h-60">{children}</div>
      </AdminCard>
    </motion.div>
  );
}

function PendingRequests({ today }: { today: IsoDate | null }) {
  const filters = { status: "pending" as const, sort: "businessDate" as const, order: "asc" as const, pageSize: 6 };
  const pending = useQuery({ queryKey: adminKeys.bookings(filters), queryFn: () => adminApi.bookings(filters) });
  const { confirm, reject } = useBookingActions();
  const [accepting, setAccepting] = useState<BookingDto | null>(null);
  const [rejecting, setRejecting] = useState<BookingDto | null>(null);

  return (
    <AdminCard className="mt-6">
      <div className="mb-3 flex items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 font-bold text-ink">
            Pending requests
            {pending.data && pending.data.total > 0 && (
              <span className="rounded-full bg-felt px-2 py-0.5 text-[11px] font-extrabold text-white">{pending.data.total}</span>
            )}
          </h2>
          <p className="text-xs text-ink/50">Pay-at-club requests, soonest first. Call the customer, then accept.</p>
        </div>
        <Link href="/admin/bookings?status=pending" className="shrink-0 text-sm font-bold whitespace-nowrap text-felt underline-offset-4 hover:underline">
          View all
        </Link>
      </div>

      {pending.isPending ? (
        <div className="space-y-2">
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} className="h-16" />
          ))}
        </div>
      ) : (pending.data?.items.length ?? 0) === 0 ? (
        <EmptyState icon={Inbox} title="All caught up" description="New booking requests appear here instantly." />
      ) : (
        <ul className="divide-y divide-felt/8">
          {pending.data?.items.map((booking, index) => (
            <motion.li
              key={booking.id}
              layout
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.05 }}
              className="flex flex-wrap items-center gap-3 py-3"
            >
              <span aria-hidden className="relative flex size-2.5 shrink-0">
                <span className="absolute inset-0 rounded-full bg-felt-bright motion-safe:animate-ping-soft" />
                <span className="relative size-2.5 rounded-full bg-felt-bright" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-ink">
                  {booking.customerName}{" "}
                  {/* Phones: the number on its own line, so neither wraps mid-way. */}
                  <span className="block font-semibold text-ink/50 sm:inline">
                    <span className="hidden sm:inline">· </span>
                    {formatPhone(booking.customerPhone)}
                  </span>
                </p>
                <p className="text-sm text-ink/60">
                  {booking.unitName} · {today ? formatBusinessDate(booking.businessDate, today) : booking.businessDate} ·{" "}
                  {formatSlotRange(booking.startHour, booking.durationHours)}
                </p>
              </div>
              {/* Phones: the buttons drop to their own row under the details. */}
              <div className="flex w-full gap-2 pl-[1.375rem] sm:w-auto sm:pl-0">
                <AdminButton size="sm" onClick={() => setAccepting(booking)} disabled={confirm.isPending && confirm.variables?.id === booking.id}>
                  Accept
                </AdminButton>
                <AdminButton size="sm" variant="outline" onClick={() => setRejecting(booking)}>
                  Reject
                </AdminButton>
              </div>
            </motion.li>
          ))}
        </ul>
      )}

      <AcceptDialog
        booking={accepting}
        pending={confirm.isPending}
        onClose={() => setAccepting(null)}
        onConfirm={() => {
          if (accepting) confirm.mutate(accepting);
          setAccepting(null);
        }}
      />
      <RejectDialog
        booking={rejecting}
        pending={reject.isPending}
        onClose={() => setRejecting(null)}
        onConfirm={(reason) => {
          if (rejecting) reject.mutate({ booking: rejecting, reason: reason || undefined });
          setRejecting(null);
        }}
      />
    </AdminCard>
  );
}
