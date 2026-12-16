import type { Metadata } from "next";
import { OffersAdminScreen } from "@/features/admin/content/OffersAdminScreen";

export const metadata: Metadata = {
  title: "Offers",
};

export default function AdminOffersPage() {
  return <OffersAdminScreen />;
}
