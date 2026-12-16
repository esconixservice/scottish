import type { Metadata } from "next";
import { MyBookingsScreen } from "@/features/my-bookings/MyBookingsScreen";

export const metadata: Metadata = {
  title: "My Bookings",
  robots: { index: false },
};

export default function MyBookingsPage() {
  return <MyBookingsScreen />;
}
