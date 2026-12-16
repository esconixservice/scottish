import { isUnitType, UNIT_TYPE_LABELS, UNIT_TYPES } from "@scottish/shared";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BookingScreen } from "@/features/booking/BookingScreen";

/** The three games prerender; any other slug renders on request and goes back to the picker. */
export function generateStaticParams() {
  return UNIT_TYPES.map((game) => ({ game }));
}

export async function generateMetadata({ params }: PageProps<"/book/[game]">): Promise<Metadata> {
  const { game } = await params;
  if (!isUnitType(game)) return { title: "Book a table" };
  return {
    title: `Book ${UNIT_TYPE_LABELS[game]}`,
    description: `Book ${UNIT_TYPE_LABELS[game]} at Scottish Club. 30 minutes or an hour, live availability.`,
  };
}

/** /book/[game]: the booking screen for one game. A game switched off by the admin is sent back to /book from the screen. */
export default function GameBookingPage({ params }: PageProps<"/book/[game]">) {
  return (
    // The slug (and the saved table, day and length) are URL data: read them inside a Suspense boundary.
    <Suspense>
      <GameBooking params={params} />
    </Suspense>
  );
}

async function GameBooking({ params }: Pick<PageProps<"/book/[game]">, "params">) {
  const { game } = await params;
  if (!isUnitType(game)) redirect("/book");
  return <BookingScreen game={game} />;
}
