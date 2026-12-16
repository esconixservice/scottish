import type { Metadata } from "next";
import { GameSelectScreen } from "@/features/booking/GameSelectScreen";

export const metadata: Metadata = {
  title: "Book a table",
  description: "Book snooker, pool or PS5 at Scottish Club. 30 minutes or an hour, live availability.",
};

/** /book: choose a game, then /book/[game] books it. */
export default function BookPage() {
  return <GameSelectScreen />;
}
