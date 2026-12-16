import { HomeScreen } from "@/features/home/HomeScreen";
import { IntroGate } from "@/features/intro/IntroGate";

/** The public home page: one screen. The 3D intro covers it each time it opens. */
export default function HomePage() {
  return (
    <>
      <IntroGate />
      <HomeScreen />
    </>
  );
}
