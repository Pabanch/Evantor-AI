import { currentUser, demoUsers, events, organizers, tickets } from "@/lib/data";
import { predictCrowd, rankEvents, similarEvents } from "@/lib/ai";
import { EventPlatform } from "@/components/event-platform";

export default function Home() {
  const recommendations = rankEvents();
  const featured = recommendations[0]?.event ?? events[0];

  return (
    <EventPlatform
      user={currentUser}
      users={demoUsers}
      events={events}
      organizers={organizers}
      similar={similarEvents(featured.id)}
      prediction={predictCrowd(featured)}
      tickets={tickets}
    />
  );
}
