import Home from "../components/Home";
import TrackVisit from "../components/TrackVisit";

export default function Page() {
  return (
    <main className="flex flex-col gap-8 overflow-x-hidden">
      <Home />
      <TrackVisit />
    </main>
  );
}
