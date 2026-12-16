import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingSuccess } from "@/features/booking/BookingSuccess";

export const metadata: Metadata = {
  title: "Booking status",
  robots: { index: false },
};

export default function BookingSuccessPage() {
  return (
    <Suspense>
      <BookingSuccess />
    </Suspense>
  );
}
