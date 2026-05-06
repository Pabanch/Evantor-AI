import { EventPlatform } from "@/components/event-platform";
import { currentUser, organizers } from "@/lib/data";
import type { CrowdPrediction } from "@/lib/types";

export default function Home() {
  const emptyPrediction: CrowdPrediction = {
    expectedAttendance: 0,
    peakArrivalTime: "Not reported by source",
    noShowProbability: 0,
    selloutProbability: 0,
    demandForecast: [],
    heatmap: []
  };

  return (
    <EventPlatform
      user={currentUser}
      users={[]}
      events={[]}
      organizers={organizers}
      similar={[]}
      prediction={emptyPrediction}
    />
  );
}
