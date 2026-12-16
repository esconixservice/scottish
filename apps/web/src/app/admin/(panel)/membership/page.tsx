import type { Metadata } from "next";
import { MembershipAdminScreen } from "@/features/admin/content/MembershipAdminScreen";

export const metadata: Metadata = {
  title: "Membership",
};

export default function AdminMembershipPage() {
  return <MembershipAdminScreen />;
}
