import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingScreen } from "@/features/booking/BookingScreen";

export const metadata: Metadata = {
  title: "Book a table",
  description: "Book snooker, pool or PS5 at Scottish Club. 30 minutes or an hour, live availability.",
};

export default function BookPage() {
  return (
    <Suspense>
      <BookingScreen />
    </Suspense>
  );
}
