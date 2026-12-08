import { setTimeout as delay } from "node:timers/promises";
import Home from "../components/Home";
import TrackVisit from "../components/TrackVisit";
import { fetchPortfolio } from "../services/portfolio";

export default async function Page() {
  const [portfolioData] = await Promise.all([fetchPortfolio(), delay(2_000)]);

  return (
    <main>
      <Home portfolioData={portfolioData} />
      <TrackVisit />
    </main>
  );
}
