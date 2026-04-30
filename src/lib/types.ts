export type EventCategory =
  | "Music"
  | "Tech"
  | "Sports"
  | "Food"
  | "Arts"
  | "Business"
  | "Wellness"
  | "Community";

export type EventVisibility = "public" | "private";

export type UserMode = "customer" | "organizer" | "admin";

export type UserProfile = {
  id: string;
  name: string;
  email: string;
  avatar: string;
  location: {
    city: string;
    lat: number;
    lng: number;
    label?: string;
  };
  interests: EventCategory[];
  ageRange: string;
  budget: "Free" | "Under $30" | "Under $100" | "Premium";
  eventTypePreferences: string[];
  followingOrganizerIds: string[];
  friendIds?: string[];
  savedEventIds: string[];
  bookedEventIds: string[];
  searchHistory: string[];
};

export type Organizer = {
  id: string;
  name: string;
  handle: string;
  rating: number;
  followers: number;
  verified: boolean;
  bio: string;
};

export type EventItem = {
  id: string;
  organizerId: string;
  title: string;
  description: string;
  image: string;
  category: EventCategory;
  tags: string[];
  startsAt: string;
  endsAt: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  price: number;
  priceLabel?: string;
  sourceUrl?: string;
  officialDetails?: string[];
  capacity: number;
  booked: number;
  interested: number;
  views: number;
  clicks: number;
  visibility: EventVisibility;
  refundPolicy: string;
  comments: EventComment[];
};

export type EventComment = {
  id: string;
  userName: string;
  body: string;
  createdAt: string;
};

export type Ticket = {
  id: string;
  eventId: string;
  userId: string;
  status: "joined" | "paid" | "waitlisted" | "refunded";
  qrPayload: string;
  createdAt: string;
};

export type AnalyticsPoint = {
  label: string;
  views: number;
  clicks: number;
  joins: number;
  revenue: number;
};

export type Recommendation = {
  event: EventItem;
  score: number;
  reason: string;
  model: "cold-start" | "collaborative" | "hybrid" | "embedding";
};

export type CrowdPrediction = {
  expectedAttendance: number;
  peakArrivalTime: string;
  noShowProbability: number;
  selloutProbability: number;
  demandForecast: AnalyticsPoint[];
  heatmap: Array<{ zone: string; intensity: number }>;
};
