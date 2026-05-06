import type { AnalyticsPoint, EventItem, Organizer, Ticket, UserProfile } from "@/lib/types";

export const currentUser: UserProfile = {
  id: "usr_ava",
  name: "Ava Chen",
  email: "ava@example.com",
  avatar: "AC",
  location: { city: "Sydney", lat: -33.8688, lng: 151.2093 },
  interests: ["Tech", "Music", "Food", "Wellness"],
  ageRange: "25-34",
  budget: "Under $100",
  eventTypePreferences: ["networking", "live", "workshop", "outdoor"],
  followingOrganizerIds: ["org_nova", "org_table"],
  friendIds: ["usr_ivy"],
  savedEventIds: ["evt_ai_summit", "evt_harbour_jazz"],
  bookedEventIds: ["evt_rooftop_food"],
  searchHistory: ["cheap music tonight", "ai meetup tomorrow", "food events near me"]
};

export const demoUsers: UserProfile[] = [
  currentUser,
  {
    id: "usr_max",
    name: "Max Turner",
    email: "max@example.com",
    avatar: "MT",
    location: { city: "Melbourne", lat: -37.8136, lng: 144.9631 },
    interests: ["Music", "Sports", "Business"],
    ageRange: "25-34",
    budget: "Premium",
    eventTypePreferences: ["live", "stadium", "nightlife"],
    followingOrganizerIds: ["org_harbour", "org_major_melb"],
    friendIds: ["usr_zoe"],
    savedEventIds: ["evt_gnr_marvel_2026", "evt_metallica_tribute_melbourne", "evt_melbourne_cup_2026"],
    bookedEventIds: ["evt_gnr_marvel_2026"],
    searchHistory: ["guns n roses melbourne", "metal tribute", "major sports melbourne"]
  },
  {
    id: "usr_zoe",
    name: "Zoe Patel",
    email: "zoe@example.com",
    avatar: "ZP",
    location: { city: "Melbourne", lat: -37.8136, lng: 144.9631 },
    interests: ["Sports", "Food", "Community"],
    ageRange: "35-44",
    budget: "Under $100",
    eventTypePreferences: ["family", "outdoor", "stadium"],
    followingOrganizerIds: ["org_major_melb", "org_table"],
    friendIds: ["usr_max"],
    savedEventIds: ["evt_nfl_mcg_2026", "evt_mcg_t20_england_2026", "evt_rooftop_food"],
    bookedEventIds: ["evt_melbourne_cup_2026"],
    searchHistory: ["nfl mcg", "cricket at mcg", "family food events"]
  },
  {
    id: "usr_ivy",
    name: "Ivy Brooks",
    email: "ivy@example.com",
    avatar: "IB",
    location: { city: "Sydney", lat: -33.8688, lng: 151.2093 },
    interests: ["Tech", "Business", "Wellness"],
    ageRange: "25-34",
    budget: "Under $100",
    eventTypePreferences: ["workshop", "networking", "breakfast"],
    followingOrganizerIds: ["org_nova"],
    friendIds: ["usr_ava"],
    savedEventIds: ["evt_ai_summit", "evt_founder_breakfast", "evt_twilight_yoga"],
    bookedEventIds: ["evt_ai_summit", "evt_founder_breakfast"],
    searchHistory: ["founder breakfast", "ai workshop", "wellness after work"]
  }
];

export const organizers: Organizer[] = [
  {
    id: "org_nova",
    name: "Nova Labs",
    handle: "@novalabs",
    rating: 4.9,
    followers: 2,
    verified: true,
    bio: "AI, product, robotics, and startup events for builders."
  },
  {
    id: "org_harbour",
    name: "Harbour Sounds",
    handle: "@harboursounds",
    rating: 4.7,
    followers: 2,
    verified: true,
    bio: "Curated live music across intimate Sydney venues."
  },
  {
    id: "org_table",
    name: "The Long Table",
    handle: "@longtable",
    rating: 4.8,
    followers: 2,
    verified: false,
    bio: "Food markets, chef pop-ups, tastings, and community dinners."
  },
  {
    id: "org_major_melb",
    name: "Melbourne Major Events",
    handle: "@melbmajor",
    rating: 4.8,
    followers: 2,
    verified: true,
    bio: "Curated major concerts, sport, racing, and cultural events across Melbourne."
  },
  {
    id: "org_mit_melbourne",
    name: "Melbourne Institute of Technology",
    handle: "@mitmelbourne",
    rating: 4.6,
    followers: 0,
    verified: true,
    bio: "Melbourne Institute of Technology campus events, student life, career workshops, and industry showcases."
  },
  {
    id: "org_live_public_sources",
    name: "Live Public Sources",
    handle: "@liveevents",
    rating: 4.7,
    followers: 0,
    verified: true,
    bio: "Real-time event listings collected from public event databases and official source pages."
  }
];

export const events: EventItem[] = [
  {
    id: "evt_ai_summit",
    organizerId: "org_nova",
    title: "AI Builders Summit",
    description:
      "A full-day gathering for founders, engineers, designers, and operators building practical AI products. Includes lightning demos, hiring lounge, and model evaluation clinics.",
    image: "https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80",
    category: "Tech",
    tags: ["ai", "startup", "workshop", "networking"],
    startsAt: "2026-05-02T09:30:00+10:00",
    endsAt: "2026-05-02T18:00:00+10:00",
    city: "Sydney",
    address: "International Convention Centre Sydney",
    lat: -33.8746,
    lng: 151.2008,
    price: 89,
    capacity: 620,
    booked: 511,
    interested: 2400,
    views: 32100,
    clicks: 6120,
    visibility: "public",
    refundPolicy: "Full refund until 7 days before the event. Transfer allowed until 24 hours before start.",
    comments: [
      { id: "c1", userName: "Mia", body: "The demo track last year was excellent.", createdAt: "2026-04-18T08:00:00Z" }
    ]
  },
  {
    id: "evt_harbour_jazz",
    organizerId: "org_harbour",
    title: "Harbour Jazz After Dark",
    description:
      "A waterside jazz night with three local ensembles, late-night dining, and reserved lounge tables overlooking the harbour.",
    image: "https://images.unsplash.com/photo-1511192336575-5a79af67a629?auto=format&fit=crop&w=1200&q=80",
    category: "Music",
    tags: ["jazz", "nightlife", "date-night", "live"],
    startsAt: "2026-04-30T19:30:00+10:00",
    endsAt: "2026-04-30T23:30:00+10:00",
    city: "Sydney",
    address: "Walsh Bay Arts Precinct",
    lat: -33.8568,
    lng: 151.2044,
    price: 42,
    capacity: 260,
    booked: 219,
    interested: 1650,
    views: 15800,
    clicks: 3320,
    visibility: "public",
    refundPolicy: "Refunds available for weather cancellation or event postponement.",
    comments: [
      { id: "c2", userName: "Noah", body: "Great lineup. Hoping for more seats near the stage.", createdAt: "2026-04-19T10:00:00Z" }
    ]
  },
  {
    id: "evt_rooftop_food",
    organizerId: "org_table",
    title: "Rooftop Dumpling Market",
    description:
      "An open-air food market with regional dumpling stalls, natural wine, zero-proof pairings, and chef-led tasting flights.",
    image: "https://images.unsplash.com/photo-1553621042-f6e147245754?auto=format&fit=crop&w=1200&q=80",
    category: "Food",
    tags: ["food", "market", "outdoor", "family"],
    startsAt: "2026-05-03T12:00:00+10:00",
    endsAt: "2026-05-03T17:00:00+10:00",
    city: "Sydney",
    address: "Paramount Recreation Club",
    lat: -33.8791,
    lng: 151.2108,
    price: 0,
    capacity: 900,
    booked: 711,
    interested: 4300,
    views: 45200,
    clicks: 9380,
    visibility: "public",
    refundPolicy: "Free RSVP. Paid tasting packs can be refunded up to 48 hours before the event.",
    comments: [
      { id: "c3", userName: "Iris", body: "Loved the vegan options last time.", createdAt: "2026-04-20T06:00:00Z" }
    ]
  },
  {
    id: "evt_founder_breakfast",
    organizerId: "org_nova",
    title: "Founder Breakfast: Go-To-Market Loops",
    description:
      "A compact morning roundtable on retention loops, founder-led sales, and launch analytics for early-stage teams.",
    image: "https://images.unsplash.com/photo-1556761175-b413da4baf72?auto=format&fit=crop&w=1200&q=80",
    category: "Business",
    tags: ["founders", "breakfast", "networking", "growth"],
    startsAt: "2026-05-01T08:00:00+10:00",
    endsAt: "2026-05-01T10:00:00+10:00",
    city: "Sydney",
    address: "Surry Hills Innovation Hub",
    lat: -33.8846,
    lng: 151.2111,
    price: 24,
    capacity: 80,
    booked: 76,
    interested: 620,
    views: 8200,
    clicks: 1880,
    visibility: "public",
    refundPolicy: "Refunds are available until 72 hours before the event.",
    comments: []
  },
  {
    id: "evt_twilight_yoga",
    organizerId: "org_table",
    title: "Twilight Yoga and Sound Bath",
    description:
      "A gentle movement session followed by a guided sound bath and herbal tea bar in the garden courtyard.",
    image: "https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&w=1200&q=80",
    category: "Wellness",
    tags: ["yoga", "mindfulness", "outdoor", "relax"],
    startsAt: "2026-05-04T18:00:00+10:00",
    endsAt: "2026-05-04T20:00:00+10:00",
    city: "Sydney",
    address: "Royal Botanic Garden Sydney",
    lat: -33.8642,
    lng: 151.2166,
    price: 18,
    capacity: 120,
    booked: 84,
    interested: 980,
    views: 9700,
    clicks: 1610,
    visibility: "public",
    refundPolicy: "Refunds available for cancellation or severe weather.",
    comments: []
  },
  {
    id: "evt_stadium_clinic",
    organizerId: "org_harbour",
    title: "Community Football Skills Clinic",
    description:
      "A Saturday skills clinic with local coaches, mini tournaments, athlete Q&A, and healthy lunch packs.",
    image: "https://images.unsplash.com/photo-1579952363873-27f3bade9f55?auto=format&fit=crop&w=1200&q=80",
    category: "Sports",
    tags: ["sports", "family", "outdoor", "coaching"],
    startsAt: "2026-05-09T10:00:00+10:00",
    endsAt: "2026-05-09T14:00:00+10:00",
    city: "Sydney",
    address: "Moore Park",
    lat: -33.8954,
    lng: 151.2245,
    price: 12,
    capacity: 220,
    booked: 134,
    interested: 740,
    views: 6800,
    clicks: 1110,
    visibility: "public",
    refundPolicy: "Refunds are available until 5 days before the clinic.",
    comments: []
  },
  {
    id: "evt_metallica_tribute_melbourne",
    organizerId: "org_harbour",
    title: "Local Metallica Tribute Night",
    description:
      "A small Melbourne rock bar show with a local band playing Metallica favourites, deep cuts, and a few classic thrash covers in an intimate standing-room venue.",
    image: "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1200&q=80",
    category: "Music",
    tags: ["metal", "rock", "tribute", "live", "nightlife"],
    startsAt: "2026-05-16T20:00:00+10:00",
    endsAt: "2026-05-16T23:30:00+10:00",
    city: "Melbourne",
    address: "The Tote, Collingwood",
    lat: -37.8029,
    lng: 144.9867,
    price: 22,
    capacity: 180,
    booked: 126,
    interested: 420,
    views: 5100,
    clicks: 960,
    visibility: "public",
    refundPolicy: "Refunds are available until 48 hours before doors. Tickets can be transferred by name at the venue.",
    comments: [
      { id: "c4", userName: "Liam", body: "Perfect size for a loud tribute night.", createdAt: "2026-04-22T11:30:00Z" }
    ]
  },
  {
    id: "evt_gnr_marvel_2026",
    organizerId: "org_major_melb",
    title: "Guns N' Roses: World Tour 2026",
    description:
      "Guns N' Roses bring their 2026 world tour to Melbourne for a stadium show at Marvel Stadium, with reserved seating, general admission areas, and VIP package options.",
    image: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=1200&q=80",
    category: "Music",
    tags: ["guns n roses", "rock", "stadium", "live", "marvel stadium"],
    startsAt: "2026-12-11T19:30:00+11:00",
    endsAt: "2026-12-11T23:00:00+11:00",
    city: "Melbourne",
    address: "Marvel Stadium",
    lat: -37.8165,
    lng: 144.9475,
    price: 101.74,
    priceLabel: "From $101.74",
    sourceUrl: "https://help.ticketmaster.com.au/hc/en-au/articles/44144240468881-Guns-N-Roses-World-Tour-2026",
    officialDetails: [
      "Official Australian date listed for Friday 11 December 2026 at Marvel Stadium, Melbourne.",
      "Ticketmaster lists a 10-ticket limit for all ticket types.",
      "Marvel Stadium ticket prices are listed from $101.74 to $1070.24, plus a $9.90 per-order handling fee.",
      "All patrons require a valid ticket regardless of age.",
      "General Admission standing areas are standing-room only and may not be suitable for children.",
      "Ticket transfer and official resale are listed as available through Ticketmaster."
    ],
    capacity: 56000,
    booked: 38900,
    interested: 54200,
    views: 212000,
    clicks: 39400,
    visibility: "public",
    refundPolicy: "Ticketing, transfer, resale, and refund rules follow the official Ticketmaster event policy.",
    comments: [
      { id: "c5", userName: "Harper", body: "Marvel Stadium is going to be huge for this.", createdAt: "2026-04-24T09:20:00Z" }
    ]
  },
  {
    id: "evt_nfl_mcg_2026",
    organizerId: "org_major_melb",
    title: "NFL Melbourne: Los Angeles Rams v San Francisco 49ers",
    description:
      "Australia's first regular-season NFL game at the MCG, with the Los Angeles Rams facing the San Francisco 49ers in a Friday morning Melbourne fixture.",
    image: "https://images.unsplash.com/photo-1566577739112-5180d4bf9390?auto=format&fit=crop&w=1200&q=80",
    category: "Sports",
    tags: ["nfl", "football", "mcg", "rams", "49ers"],
    startsAt: "2026-09-11T10:35:00+10:00",
    endsAt: "2026-09-11T14:00:00+10:00",
    city: "Melbourne",
    address: "Melbourne Cricket Ground",
    lat: -37.8199,
    lng: 144.9834,
    price: 0,
    priceLabel: "Ticketed",
    sourceUrl: "https://www.mcg.org.au/news/2026/march/nfl-confirms-date-for-2026-melbourne-game",
    officialDetails: [
      "The MCG lists the matchup as Los Angeles Rams v San Francisco 49ers.",
      "Kick-off is Friday 11 September 2026 at 10:35am AEST.",
      "Ticketmaster is the official ticketing agency for the event.",
      "General public tickets were listed for sale from Wednesday 8 April 2026 at 10:00am AEST.",
      "General access has a limit of up to 6 tickets per transaction.",
      "Tickets are mobile-only through the Ticketmaster app."
    ],
    capacity: 100000,
    booked: 76000,
    interested: 68200,
    views: 304000,
    clicks: 58100,
    visibility: "public",
    refundPolicy: "Tickets are mobile-only and must be purchased through the official ticketing channel.",
    comments: [
      { id: "c6", userName: "Jack", body: "Rams v 49ers at the G is wild.", createdAt: "2026-04-23T07:45:00Z" }
    ]
  },
  {
    id: "evt_mcg_t20_england_2026",
    organizerId: "org_major_melb",
    title: "Men's T20I: Australia v England",
    description:
      "Australia and England open their men's T20I series at the MCG in a Saturday night international cricket fixture.",
    image: "https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&w=1200&q=80",
    category: "Sports",
    tags: ["cricket", "t20", "australia", "england", "mcg"],
    startsAt: "2026-11-21T19:15:00+11:00",
    endsAt: "2026-11-21T22:45:00+11:00",
    city: "Melbourne",
    address: "Melbourne Cricket Ground",
    lat: -37.8199,
    lng: 144.9834,
    price: 0,
    priceLabel: "Tickets TBA",
    sourceUrl: "https://www.mcg.org.au/news/2026/march/international-cricket-schedule-confirmed-for-202627",
    officialDetails: [
      "Cricket Australia confirmed three 2026/27 international fixtures at the MCG.",
      "Australia v England opens the men's T20I series at the MCG.",
      "The fixture is scheduled for Saturday 21 November 2026 at 7:15pm.",
      "Ticketing arrangements and on-sale information are to be communicated once confirmed.",
      "The same MCG schedule also lists the 2026 Boxing Day Test against New Zealand and the 2027 150th Anniversary Test against England."
    ],
    capacity: 100000,
    booked: 42000,
    interested: 35800,
    views: 128000,
    clicks: 21700,
    visibility: "public",
    refundPolicy: "Ticketing arrangements are to be confirmed by the venue and cricket authorities.",
    comments: [
      { id: "c7", userName: "Sophie", body: "A night T20 at the MCG is always a good one.", createdAt: "2026-04-25T10:05:00Z" }
    ]
  },
  {
    id: "evt_melbourne_cup_2026",
    organizerId: "org_major_melb",
    title: "Lexus Melbourne Cup Day 2026",
    description:
      "Melbourne Cup Day at Flemington Racecourse, featuring the Group 1 Lexus Melbourne Cup over 3200m, fashion, hospitality, live entertainment, and race-day experiences.",
    image: "https://images.unsplash.com/photo-1553284965-83fd3e82fa5a?auto=format&fit=crop&w=1200&q=80",
    category: "Sports",
    tags: ["melbourne cup", "horse racing", "flemington", "fashion", "carnival"],
    startsAt: "2026-11-03T10:00:00+11:00",
    endsAt: "2026-11-03T18:00:00+11:00",
    city: "Melbourne",
    address: "Flemington Racecourse",
    lat: -37.7908,
    lng: 144.9129,
    price: 60,
    priceLabel: "GA $60",
    sourceUrl: "https://www.vrc.com.au/race-days-and-events/2026-2027/lexus-melbourne-cup-day/",
    officialDetails: [
      "Lexus Melbourne Cup Day is listed for Tuesday 3 November 2026 at Flemington Racecourse.",
      "The feature race is the Group 1 Lexus Melbourne Cup over 3200m.",
      "General Admission adult tickets are listed at $60 per person.",
      "Hill Stand reserved seats are listed from $419 per person and Lawn Stand reserved seats from $227 per person.",
      "The Lexus Melbourne Cup Trophy Ceremony is listed for 2:23pm in the Mounting Yard.",
      "VRC lists express train services to Flemington Racecourse from Flinders Street and Southern Cross during the day."
    ],
    capacity: 100000,
    booked: 51200,
    interested: 74400,
    views: 265000,
    clicks: 48900,
    visibility: "public",
    refundPolicy: "Ticketing and hospitality refunds follow the Victoria Racing Club race-day terms.",
    comments: [
      { id: "c8", userName: "Amelia", body: "Cup Day plus live entertainment is a full-day plan.", createdAt: "2026-04-24T16:30:00Z" }
    ]
  },
  {
    id: "evt_mit_impact_t1_2026",
    organizerId: "org_mit_melbourne",
    title: "MIT Experience the Future: Trimester 1 2026 Impact",
    description:
      "Melbourne Institute of Technology's Impact industry event showcasing high-impact student projects from the School of Business and the School of IT and Engineering.",
    image: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1200&q=80",
    category: "Tech",
    tags: ["mit", "impact", "student projects", "industry", "cyber security", "iot", "cloud computing"],
    startsAt: "2026-06-04T12:00:00+10:00",
    endsAt: "2026-06-04T14:30:00+10:00",
    city: "Melbourne",
    address: "Level 2 Exhibition Hall, MIT Melbourne Campus, 288 La Trobe Street",
    lat: -37.8104,
    lng: 144.9605,
    price: 0,
    capacity: 180,
    booked: 116,
    interested: 540,
    views: 6200,
    clicks: 1180,
    visibility: "public",
    sourceUrl: "https://www.mit.edu.au/events/2610",
    officialDetails: [
      "Official MIT event date is Thursday 4 June 2026.",
      "The listed event time is 12:00pm to 2:30pm.",
      "Location is Level 2, Exhibition Hall.",
      "IMPACT has run since 2015 as a biannual event for innovative, high-impact student projects.",
      "Selected final year capstone projects come from the School of Business and the School of IT and Engineering.",
      "Project areas listed by MIT include Cyber Security, IOT, Cloud Computing, Network Design, Smart Technologies and Social Media Campaigns."
    ],
    refundPolicy: "Free campus event. Attendance conditions follow Melbourne Institute of Technology event guidance.",
    comments: [
      { id: "c9", userName: "Nina", body: "Great event for seeing capstone projects before graduation.", createdAt: "2026-04-27T01:20:00Z" }
    ]
  },
  {
    id: "evt_mit_exam_prep_may_2026",
    organizerId: "org_mit_melbourne",
    title: "MIT Examination Preparation Workshop",
    description:
      "A Melbourne campus workshop by Academic Services, Centre of Learning and Counselling Services with practical exam preparation and test-anxiety strategies.",
    image: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=80",
    category: "Wellness",
    tags: ["mit", "exams", "study", "student support", "wellness", "workshop"],
    startsAt: "2026-05-21T12:00:00+10:00",
    endsAt: "2026-05-21T13:00:00+10:00",
    city: "Melbourne",
    address: "Level 2 Room 2.15, MIT Melbourne Campus, 288 La Trobe Street",
    lat: -37.8104,
    lng: 144.9605,
    price: 0,
    capacity: 60,
    booked: 33,
    interested: 150,
    views: 2100,
    clicks: 390,
    visibility: "public",
    sourceUrl: "https://www.mit.edu.au/events/2666",
    officialDetails: [
      "MIT lists Examination Preparation Workshops on 23 January, 21 May and 17 September 2026.",
      "The 21 May 2026 Melbourne session is listed from 12:00pm to 1:00pm.",
      "Location is Level 2, Room 2.15, Melbourne Campus.",
      "Topics include creating a study schedule, effective study techniques, time management during exams and reducing test anxiety.",
      "The presentation is conducted by Academic Services, Centre of Learning (COL) and Counselling Services."
    ],
    refundPolicy: "Free student support workshop. Attendance is subject to MIT campus event arrangements.",
    comments: [
      { id: "c10", userName: "Arun", body: "Useful before final exams, especially the time-management section.", createdAt: "2026-04-27T01:25:00Z" }
    ]
  },
  {
    id: "evt_mit_chess_2026",
    organizerId: "org_mit_melbourne",
    title: "MIT Melbourne Chess Competition",
    description:
      "A Melbourne campus chess competition listed on MIT's official Melbourne events calendar for students looking for a social and strategic lunchtime challenge.",
    image: "https://images.unsplash.com/photo-1529699211952-734e80c4d42b?auto=format&fit=crop&w=1200&q=80",
    category: "Community",
    tags: ["mit", "chess", "competition", "student life", "games"],
    startsAt: "2026-07-23T13:00:00+10:00",
    endsAt: "2026-07-23T14:00:00+10:00",
    city: "Melbourne",
    address: "MIT Melbourne Campus, 288 La Trobe Street",
    lat: -37.8104,
    lng: 144.9605,
    price: 0,
    capacity: 48,
    booked: 22,
    interested: 96,
    views: 1450,
    clicks: 260,
    visibility: "public",
    sourceUrl: "https://www.mit.edu.au/events/UpcomingEventsMelbourne",
    officialDetails: [
      "MIT's Melbourne events calendar lists MIT Melbourne Chess competition.",
      "The listed date is Thursday 23 July 2026.",
      "The listed time is 1:00pm to 2:00pm.",
      "The event is listed under Melbourne campus events."
    ],
    refundPolicy: "Free campus community event.",
    comments: [
      { id: "c11", userName: "Leo", body: "Good low-pressure campus activity between classes.", createdAt: "2026-04-27T01:30:00Z" }
    ]
  },
  {
    id: "evt_mit_impact_t2_2026",
    organizerId: "org_mit_melbourne",
    title: "MIT Experience the Future: Trimester 2 2026 Impact",
    description:
      "The Trimester 2 edition of MIT's Impact industry event featuring finalist student project presentations and industry judging.",
    image: "https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=1200&q=80",
    category: "Tech",
    tags: ["mit", "impact", "capstone", "industry judges", "business", "it engineering"],
    startsAt: "2026-09-29T12:00:00+10:00",
    endsAt: "2026-09-29T14:30:00+10:00",
    city: "Melbourne",
    address: "Level 2 Exhibition Hall, MIT Melbourne Campus, 288 La Trobe Street",
    lat: -37.8104,
    lng: 144.9605,
    price: 0,
    capacity: 180,
    booked: 74,
    interested: 410,
    views: 4800,
    clicks: 910,
    visibility: "public",
    sourceUrl: "https://www.mit.edu.au/events/2637",
    officialDetails: [
      "Official MIT event date is Tuesday 29 September 2026.",
      "The listed event time is 12:00pm to 2:30pm.",
      "Location is Level 2, Exhibition Hall.",
      "MIT describes IMPACT as a biannual industry event that has inspired high-impact student projects since 2015.",
      "Finalist teams are selected from capstone projects across Business and IT and Engineering programs.",
      "Projects are further adjudicated by industry judges."
    ],
    refundPolicy: "Free campus event. Attendance conditions follow Melbourne Institute of Technology event guidance.",
    comments: [
      { id: "c12", userName: "Maya", body: "The industry judging makes this more useful than a normal showcase.", createdAt: "2026-04-27T01:35:00Z" }
    ]
  }
];

export const tickets: Ticket[] = [
  {
    id: "tkt_1001",
    eventId: "evt_rooftop_food",
    userId: "usr_ava",
    status: "joined",
    qrPayload: "evento:tkt_1001:usr_ava:evt_rooftop_food",
    createdAt: "2026-04-16T07:30:00Z"
  }
];

export const organizerTrend: AnalyticsPoint[] = [
  { label: "Mon", views: 4200, clicks: 610, joins: 78, revenue: 3812 },
  { label: "Tue", views: 5400, clicks: 890, joins: 104, revenue: 5210 },
  { label: "Wed", views: 7600, clicks: 1210, joins: 160, revenue: 8640 },
  { label: "Thu", views: 6900, clicks: 1180, joins: 142, revenue: 7280 },
  { label: "Fri", views: 9100, clicks: 1640, joins: 214, revenue: 11340 },
  { label: "Sat", views: 12800, clicks: 2410, joins: 340, revenue: 18420 },
  { label: "Sun", views: 10100, clicks: 1940, joins: 291, revenue: 15120 }
];

export function getOrganizer(id: string) {
  return organizers.find((organizer) => organizer.id === id);
}

export function getEvent(id: string) {
  return events.find((event) => event.id === id);
}
