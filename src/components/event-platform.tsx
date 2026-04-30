"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import {
  Bell,
  Bot,
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  CreditCard,
  Heart,
  LogIn,
  MapPin,
  Users,
  Plus,
  QrCode,
  ExternalLink,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Ticket,
  UserPlus,
  UserRound,
  WandSparkles
} from "lucide-react";
import type { CrowdPrediction, EventCategory, EventItem, Organizer, Recommendation, Ticket as TicketType, UserProfile } from "@/lib/types";
import { distanceKm, formatDistance } from "@/lib/geo";
import { generateOrganizerAssistant, predictCrowd, rankEvents, searchEvents } from "@/lib/ai";

type Props = {
  user: UserProfile;
  users: UserProfile[];
  events: EventItem[];
  organizers: Organizer[];
  similar: Recommendation[];
  prediction: CrowdPrediction;
  tickets: TicketType[];
};

type AppNotification = {
  id: string;
  type: "recommendation" | "nearby" | "reminder" | "ticket" | "friend" | "organizer" | "admin";
  title: string;
  body: string;
  time: string;
};

const categories: Array<EventCategory | "All"> = ["All", "Music", "Tech", "Sports", "Food", "Arts", "Business", "Wellness", "Community"];
const chartColors = ["#0f766e", "#7c3aed", "#b42318", "#2563eb"];
const onboardingCategories: EventCategory[] = ["Music", "Tech", "Sports", "Food", "Arts", "Business", "Wellness", "Community"];
const onboardingEventTypes = [
  "live",
  "festival",
  "conference",
  "workshop",
  "networking",
  "nightlife",
  "family",
  "outdoor",
  "stadium",
  "campus",
  "free",
  "premium",
  "food market",
  "career",
  "gaming",
  "fitness",
  "date-night",
  "volunteering",
  "culture",
  "startup"
];
type CityLocation = { city: string; lat: number; lng: number; label?: string };
type TimelineFilter = "nearby" | "trending" | "friends" | "recommended" | "weekend";

export function EventPlatform({ user, users, events, organizers, similar, prediction, tickets }: Props) {
  const [mode, setMode] = useState<"customer" | "organizer">("customer");
  const [guestUser, setGuestUser] = useState(user);
  const [activeUser, setActiveUser] = useState<UserProfile | null>(null);
  const [availableUsers, setAvailableUsers] = useState(users);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "create">("login");
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);
  const [activeView, setActiveView] = useState<"timeline" | "map" | "tickets" | "analytics" | "chat" | "admin">("timeline");
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [category, setCategory] = useState<EventCategory | "All">("All");
  const [price, setPrice] = useState<"All" | "Free" | "Paid">("All");
  const [query, setQuery] = useState("");
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [bookedIds, setBookedIds] = useState<string[]>([]);
  const [friendIds, setFriendIds] = useState<string[]>([]);
  const [sentFriendRequestIds, setSentFriendRequestIds] = useState<string[]>([]);
  const [incomingFriendRequestIds, setIncomingFriendRequestIds] = useState<string[]>(["usr_zoe"]);
  const [locationNotice, setLocationNotice] = useState("");
  const [activeFilters, setActiveFilters] = useState<TimelineFilter[]>([]);
  const [chatInput, setChatInput] = useState("What should I attend this weekend?");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<Array<{ role: "user" | "assistant"; text: string }>>([
    { role: "assistant", text: "Ask me for events, weather, tickets, time, profile insights, or organizer launch advice." }
  ]);

  const viewer = activeUser ?? guestUser;
  const viewerWithState = useMemo(() => ({ ...viewer, friendIds, savedEventIds: savedIds, bookedEventIds: bookedIds }), [bookedIds, friendIds, savedIds, viewer]);
  const personalizedRecommendations = useMemo(() => rankEvents(viewerWithState, events), [events, viewerWithState]);
  const filteredRecommendations = useMemo(() => {
    const source = query.trim() ? searchEvents(query, viewerWithState) : personalizedRecommendations;
    return source.filter(({ event, score, model }) => {
      const categoryMatch = category === "All" || event.category === category;
      const priceMatch = price === "All" || (price === "Free" ? isFreeEvent(event) : !isFreeEvent(event));
      const nearbyMatch = !activeFilters.includes("nearby") || distanceKm(viewerWithState.location, event) <= 25;
      const trendingMatch = !activeFilters.includes("trending") || event.interested > 1000 || event.views > 25000;
      const recommendedMatch = !activeFilters.includes("recommended") || score >= 70 || model === "collaborative";
      const weekendMatch = !activeFilters.includes("weekend") || isWeekend(event.startsAt);
      const friendsMatch = !activeFilters.includes("friends") || friendsAttending(event.id, availableUsers, friendIds).length > 0;
      return categoryMatch && priceMatch && nearbyMatch && trendingMatch && recommendedMatch && weekendMatch && friendsMatch;
    });
  }, [activeFilters, availableUsers, category, friendIds, personalizedRecommendations, price, query, viewerWithState]);
  const selectedEvent = selectedEventId ? events.find((event) => event.id === selectedEventId) : undefined;
  const selectedOrganizer = selectedEvent ? (organizers.find((organizer) => organizer.id === selectedEvent.organizerId) ?? organizers[0]) : undefined;
  const selectedPrediction = useMemo(() => (selectedEvent ? predictCrowd(selectedEvent) : undefined), [selectedEvent]);
  const organizerEvents = events.filter((event) => event.organizerId === "org_nova");
  const totals = useMemo(() => {
    const views = organizerEvents.reduce((sum, event) => sum + event.views, 0);
    const clicks = organizerEvents.reduce((sum, event) => sum + event.clicks, 0);
    const joins = organizerEvents.reduce((sum, event) => sum + event.booked, 0);
    const revenue = organizerEvents.reduce((sum, event) => sum + event.booked * event.price, 0);
    return { views, clicks, joins, revenue, conversion: `${Math.round((joins / clicks) * 100)}%` };
  }, [organizerEvents]);

  const assistant = generateOrganizerAssistant({ category: "Tech", city: user.location.city, price: 49 });
  const notifications = useMemo(
    () => buildNotifications(viewerWithState, personalizedRecommendations, events, availableUsers, friendIds),
    [availableUsers, events, friendIds, personalizedRecommendations, viewerWithState]
  );
  const unreadCount = notifications.filter((notification) => !readNotificationIds.includes(notification.id)).length;

  function joinEvent(event: EventItem) {
    setBookedIds((ids) => (ids.includes(event.id) ? ids : [...ids, event.id]));
  }

  function toggleSave(event: EventItem) {
    setSavedIds((ids) => (ids.includes(event.id) ? ids.filter((id) => id !== event.id) : [...ids, event.id]));
  }

  async function sendChat(prompt = chatInput) {
    const trimmed = prompt.trim();
    if (!trimmed || chatLoading) return;
    setChatMessages((messages) => [...messages, { role: "user", text: trimmed }]);
    setChatInput("");
    setChatLoading(true);
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed, user: viewerWithState })
      });
      if (!response.ok) throw new Error("Chat request failed");
      const data = (await response.json()) as { answer?: string; events?: Array<{ title: string; score: number }> };
      const eventList = data.events?.length ? `\n\nMatches: ${data.events.map((event) => `${event.title} (${event.score}%)`).join(", ")}` : "";
      setChatMessages((messages) => [...messages, { role: "assistant", text: `${data.answer ?? "I can help with that."}${eventList}` }]);
    } catch {
      setChatMessages((messages) => [
        ...messages,
        {
          role: "assistant",
          text: "I could not reach the assistant service. Please try again in a moment."
        }
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  function loginAs(nextUser: UserProfile) {
    setActiveUser(nextUser);
    setSavedIds(nextUser.savedEventIds);
    setBookedIds(nextUser.bookedEventIds);
    setFriendIds(nextUser.friendIds ?? []);
    setSelectedEventId(null);
    setAuthOpen(false);
    setAccountMenuOpen(false);
  }

  function logout() {
    setActiveUser(null);
    setSavedIds([]);
    setBookedIds([]);
    setFriendIds([]);
    setMode("customer");
    setActiveView("timeline");
    setSelectedEventId(null);
    setAccountMenuOpen(false);
  }

  function createAccount(formData: FormData) {
    const name = String(formData.get("name") || "New User");
    const email = String(formData.get("email") || `${Date.now()}@example.com`);
    const selectedInterests = formData.getAll("interests").map(String) as EventCategory[];
    const selectedEventTypes = formData.getAll("eventTypes").map(String);
    const interests: EventCategory[] = selectedInterests.length ? selectedInterests : ["Music"];
    const city = String(formData.get("city") || "Melbourne");
    const budget = String(formData.get("budget") || "Under $100") as UserProfile["budget"];
    const nextUser: UserProfile = {
      id: `usr_${Date.now()}`,
      name,
      email,
      avatar: initials(name),
      location: city.toLowerCase().includes("sydney")
        ? { city: "Sydney", lat: -33.8688, lng: 151.2093 }
        : { city: "Melbourne", lat: -37.8136, lng: 144.9631 },
      interests,
      ageRange: "25-34",
      budget,
      eventTypePreferences: selectedEventTypes.length ? selectedEventTypes : ["live", "recommended"],
      followingOrganizerIds: [],
      friendIds: [],
      savedEventIds: [],
      bookedEventIds: [],
      searchHistory: []
    };
    setAvailableUsers((items) => [...items, nextUser]);
    loginAs(nextUser);
  }

  function updateLocation(location: UserProfile["location"], notice: string) {
    const updated = { ...viewerWithState, location };
    if (activeUser) setActiveUser(updated);
    else setGuestUser(updated);
    setAvailableUsers((items) => items.map((item) => (item.id === updated.id ? updated : item)));
    setLocationNotice(notice);
    setActiveFilters((filters) => (filters.includes("nearby") ? filters : ["nearby", ...filters]));
    setSelectedEventId(null);
  }

  function useBrowserLocation() {
    if (!navigator.geolocation) {
      setLocationNotice("Browser location is not available. Choose a city manually.");
      return;
    }
    setLocationNotice("Reading browser location...");
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const location = {
          city: "Current location",
          lat: position.coords.latitude,
          lng: position.coords.longitude
        };
        try {
          const response = await fetch(`/api/locations/reverse?lat=${position.coords.latitude}&lng=${position.coords.longitude}`);
          if (!response.ok) throw new Error("Reverse lookup failed");
          const data = (await response.json()) as CityLocation;
          updateLocation(data, `Detected ${data.label ?? data.city} from your browser location.`);
        } catch {
          updateLocation(location, "Using your browser coordinates for nearby recommendations.");
        }
      },
      () => setLocationNotice("Location permission was blocked. Choose a city manually.")
    );
  }

  function toggleFilter(filter: TimelineFilter) {
    setActiveFilters((filters) => (filters.includes(filter) ? filters.filter((item) => item !== filter) : [...filters, filter]));
  }

  return (
    <main className="min-h-screen">
      <TopBar
        mode={mode}
        setMode={setMode}
        user={activeUser}
        accountMenuOpen={accountMenuOpen}
        setAccountMenuOpen={setAccountMenuOpen}
        notifications={notifications}
        notificationsOpen={notificationsOpen}
        friendsOpen={friendsOpen}
        unreadCount={unreadCount}
        readNotificationIds={readNotificationIds}
        users={availableUsers}
        viewer={viewerWithState}
        friendIds={friendIds}
        sentFriendRequestIds={sentFriendRequestIds}
        incomingFriendRequestIds={incomingFriendRequestIds}
        setNotificationsOpen={setNotificationsOpen}
        setFriendsOpen={setFriendsOpen}
        markNotificationRead={(id) => setReadNotificationIds((ids) => (ids.includes(id) ? ids : [...ids, id]))}
        markAllNotificationsRead={() => setReadNotificationIds(notifications.map((notification) => notification.id))}
        sendFriendRequest={(id) => setSentFriendRequestIds((ids) => (ids.includes(id) ? ids : [...ids, id]))}
        acceptFriendRequest={(id) => {
          setFriendIds((ids) => (ids.includes(id) ? ids : [...ids, id]));
          setIncomingFriendRequestIds((ids) => ids.filter((item) => item !== id));
        }}
        removeFriend={(id) => setFriendIds((ids) => ids.filter((item) => item !== id))}
        onLogout={logout}
        onOpenAuth={(nextMode) => {
          setAuthMode(nextMode);
          setAuthOpen(true);
        }}
      />
      <div className={`mx-auto grid max-w-[1500px] gap-5 px-3 pb-28 pt-4 sm:px-4 sm:py-5 lg:pb-5 ${
        selectedEvent ? "lg:grid-cols-[248px_minmax(0,1fr)_368px]" : "lg:grid-cols-[248px_minmax(0,1fr)]"
      }`}>
        <Sidebar activeView={activeView} setActiveView={setActiveView} mode={mode} />

        <section className="min-w-0">
          {mode === "customer" && activeView === "timeline" && (
            <TimelineView
              user={viewerWithState}
              recommendations={filteredRecommendations}
              selectedEventId={selectedEventId}
              setSelectedEventId={setSelectedEventId}
              category={category}
              setCategory={setCategory}
              price={price}
              setPrice={setPrice}
              query={query}
              setQuery={setQuery}
              savedIds={savedIds}
              bookedIds={bookedIds}
              onSave={toggleSave}
              onJoin={joinEvent}
              activeFilters={activeFilters}
              toggleFilter={toggleFilter}
              locationNotice={locationNotice}
              onUseBrowserLocation={useBrowserLocation}
              onManualLocation={(location) => updateLocation(location, `Using ${location.label ?? location.city} for nearby recommendations.`)}
              users={availableUsers}
              friendIds={friendIds}
            />
          )}
          {mode === "customer" && activeView === "map" && <MapView events={events} user={viewerWithState} setSelectedEventId={setSelectedEventId} />}
          {mode === "customer" && activeView === "tickets" && <TicketWallet tickets={tickets} events={events} bookedIds={bookedIds} />}
          {mode === "customer" && activeView === "analytics" && <CustomerAnalytics user={viewerWithState} events={events} />}
          {mode === "organizer" && activeView !== "chat" && activeView !== "admin" && (
            <OrganizerDashboard events={organizerEvents} totals={totals} prediction={prediction} assistant={assistant} />
          )}
          {activeView === "chat" && <Chatbot messages={chatMessages} input={chatInput} setInput={setChatInput} send={sendChat} mode={mode} loading={chatLoading} />}
          {activeView === "admin" && <AdminPanel events={events} organizers={organizers} />}
        </section>

        {selectedEvent && selectedOrganizer && selectedPrediction ? (
          <EventDetail
            event={selectedEvent}
            organizer={selectedOrganizer}
            users={availableUsers}
            user={viewerWithState}
            similar={similar}
            prediction={selectedPrediction}
            saved={savedIds.includes(selectedEvent.id)}
            booked={bookedIds.includes(selectedEvent.id)}
            onSave={() => toggleSave(selectedEvent)}
            onJoin={() => joinEvent(selectedEvent)}
            onClose={() => setSelectedEventId(null)}
          />
        ) : null}
      </div>
      {authOpen && (
        <AuthDialog
          mode={authMode}
          setMode={setAuthMode}
          users={availableUsers}
          activeUser={activeUser}
          onLogin={loginAs}
          onCreate={createAccount}
          onClose={() => setAuthOpen(false)}
        />
      )}
      <MobileNav activeView={activeView} setActiveView={setActiveView} mode={mode} />
    </main>
  );
}

function MobileNav({
  activeView,
  setActiveView,
  mode
}: {
  activeView: "timeline" | "map" | "tickets" | "analytics" | "chat" | "admin";
  setActiveView: (view: "timeline" | "map" | "tickets" | "analytics" | "chat" | "admin") => void;
  mode: "customer" | "organizer";
}) {
  const items = [
    { id: "timeline", label: mode === "customer" ? "Feed" : "Create", icon: CalendarDays },
    { id: "map", label: "Map", icon: MapPin },
    { id: "tickets", label: "Tickets", icon: Ticket },
    { id: "analytics", label: "Stats", icon: ChartNoAxesCombined },
    { id: "chat", label: "AI", icon: Bot }
  ] as const;

  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/92 px-2 pt-2 shadow-[0_-18px_44px_rgba(15,23,42,0.10)] backdrop-blur-xl lg:hidden">
      <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setActiveView(item.id)}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-md text-[11px] font-semibold ${
                activeView === item.id ? "bg-slate-950 text-white shadow-sm" : "text-slate-500"
              }`}
            >
              <Icon size={18} />
              {item.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function TopBar({
  mode,
  setMode,
  user,
  accountMenuOpen,
  setAccountMenuOpen,
  notifications,
  notificationsOpen,
  friendsOpen,
  unreadCount,
  readNotificationIds,
  users,
  viewer,
  friendIds,
  sentFriendRequestIds,
  incomingFriendRequestIds,
  setNotificationsOpen,
  setFriendsOpen,
  markNotificationRead,
  markAllNotificationsRead,
  sendFriendRequest,
  acceptFriendRequest,
  removeFriend,
  onLogout,
  onOpenAuth
}: {
  mode: "customer" | "organizer";
  setMode: (mode: "customer" | "organizer") => void;
  user: UserProfile | null;
  accountMenuOpen: boolean;
  setAccountMenuOpen: (open: boolean) => void;
  notifications: AppNotification[];
  notificationsOpen: boolean;
  friendsOpen: boolean;
  unreadCount: number;
  readNotificationIds: string[];
  users: UserProfile[];
  viewer: UserProfile;
  friendIds: string[];
  sentFriendRequestIds: string[];
  incomingFriendRequestIds: string[];
  setNotificationsOpen: (open: boolean) => void;
  setFriendsOpen: (open: boolean) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  sendFriendRequest: (id: string) => void;
  acceptFriendRequest: (id: string) => void;
  removeFriend: (id: string) => void;
  onLogout: () => void;
  onOpenAuth: (mode: "login" | "create") => void;
}) {
  return (
    <header className="safe-top sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1500px] items-center gap-2 px-3 py-3 sm:gap-3 sm:px-4 sm:py-3.5">
        <div className="premium-ring flex h-10 w-10 items-center justify-center rounded-md bg-slate-950 text-white shadow-sm">
          <Sparkles size={20} />
        </div>
        <div className="mr-auto min-w-0">
          <h1 className="text-lg font-semibold tracking-normal">Evento AI</h1>
          <p className="hidden text-xs text-slate-500 sm:block">Personalized discovery, ticketing, and organizer intelligence</p>
        </div>
        <div className="hidden rounded-md border border-slate-200 bg-slate-100/70 p-1 shadow-inner sm:flex">
          <button
            className={`rounded px-3 py-1.5 text-sm font-medium ${mode === "customer" ? "bg-white text-slate-950 shadow-sm" : "text-slate-600 hover:text-slate-950"}`}
            onClick={() => setMode("customer")}
          >
            Customer
          </button>
          <button
            className={`rounded px-3 py-1.5 text-sm font-medium ${mode === "organizer" ? "bg-white text-slate-950 shadow-sm" : "text-slate-600 hover:text-slate-950"}`}
            onClick={() => setMode("organizer")}
          >
            Organizer
          </button>
        </div>
        <div className="relative">
          <button
            onClick={() => {
              setFriendsOpen(!friendsOpen);
              setNotificationsOpen(false);
            }}
            className="relative flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 bg-white shadow-sm hover:-translate-y-0.5 hover:border-teal-300"
            aria-label="Friends"
          >
            <Users size={18} />
            {incomingFriendRequestIds.length ? (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-teal-700 px-1 text-[10px] font-semibold text-white">
                {incomingFriendRequestIds.length}
              </span>
            ) : null}
          </button>
          {friendsOpen ? (
            <FriendsPanel
              users={users}
              viewer={viewer}
              friendIds={friendIds}
              sentFriendRequestIds={sentFriendRequestIds}
              incomingFriendRequestIds={incomingFriendRequestIds}
              sendFriendRequest={sendFriendRequest}
              acceptFriendRequest={acceptFriendRequest}
              removeFriend={removeFriend}
            />
          ) : null}
        </div>
        <div className="relative">
          <button
            onClick={() => {
              setNotificationsOpen(!notificationsOpen);
              setFriendsOpen(false);
            }}
            className="relative flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 bg-white shadow-sm hover:-translate-y-0.5 hover:border-teal-300"
            aria-label="Notifications"
          >
            <Bell size={18} />
            {unreadCount ? (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
                {unreadCount}
              </span>
            ) : null}
          </button>
          {notificationsOpen ? (
            <div className="panel fixed inset-x-3 top-[72px] max-h-[75dvh] overflow-hidden rounded-md sm:absolute sm:inset-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[min(92vw,380px)]">
              <div className="flex items-center justify-between border-b border-slate-100 p-3">
                <div>
                  <p className="font-semibold">Notifications</p>
                  <p className="text-xs text-slate-500">{unreadCount} unread updates</p>
                </div>
                <button onClick={markAllNotificationsRead} className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600">
                  Mark all read
                </button>
              </div>
              <div className="max-h-[calc(75dvh-64px)] overflow-y-auto p-2 sm:max-h-[460px]">
                {notifications.map((notification) => {
                  const unread = !readNotificationIds.includes(notification.id);
                  return (
                    <button
                      key={notification.id}
                      onClick={() => markNotificationRead(notification.id)}
                      className={`mb-2 w-full rounded-md border p-3 text-left ${
                        unread ? "border-teal-200 bg-teal-50" : "border-slate-100 bg-white hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${unread ? "bg-teal-700" : "bg-slate-300"}`} />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium">{notification.title}</p>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-slate-500">{notification.type}</span>
                          </div>
                          <p className="mt-1 text-sm text-slate-600">{notification.body}</p>
                          <p className="mt-2 text-xs text-slate-400">{notification.time}</p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
        {user ? (
          <div className="relative">
            <button onClick={() => setAccountMenuOpen(!accountMenuOpen)} className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2 py-1 shadow-sm hover:-translate-y-0.5 hover:border-teal-300">
              <div className="flex h-8 w-8 items-center justify-center rounded bg-slate-900 text-xs font-semibold text-white">{user.avatar}</div>
              <span className="hidden text-sm font-medium sm:inline">{user.name}</span>
            </button>
            {accountMenuOpen ? (
              <div className="panel absolute right-0 mt-2 w-64 rounded-md p-2">
                <div className="border-b border-slate-100 px-2 py-2">
                  <p className="font-medium">{user.name}</p>
                  <p className="text-xs text-slate-500">{user.email}</p>
                </div>
                {["Profile", "Saved events", "Ticket wallet", "Account settings"].map((item) => (
                  <button key={item} className="mt-1 flex w-full items-center justify-between rounded px-2 py-2 text-left text-sm hover:bg-slate-50">
                    {item}
                    <ChevronSmall />
                  </button>
                ))}
                <button onClick={onLogout} className="mt-2 flex w-full items-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white">
                  <LogIn size={16} />
                  Logout
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <>
            <button onClick={() => onOpenAuth("login")} className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-medium shadow-sm hover:-translate-y-0.5 hover:border-teal-300">
              <LogIn size={16} />
              Login
            </button>
            <button onClick={() => onOpenAuth("create")} className="premium-ring hidden items-center gap-2 rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white sm:flex hover:-translate-y-0.5">
              <UserPlus size={16} />
              Create account
            </button>
          </>
        )}
      </div>
    </header>
  );
}

function FriendsPanel({
  users,
  viewer,
  friendIds,
  sentFriendRequestIds,
  incomingFriendRequestIds,
  sendFriendRequest,
  acceptFriendRequest,
  removeFriend
}: {
  users: UserProfile[];
  viewer: UserProfile;
  friendIds: string[];
  sentFriendRequestIds: string[];
  incomingFriendRequestIds: string[];
  sendFriendRequest: (id: string) => void;
  acceptFriendRequest: (id: string) => void;
  removeFriend: (id: string) => void;
}) {
  const friends = users.filter((user) => friendIds.includes(user.id));
  const incoming = users.filter((user) => incomingFriendRequestIds.includes(user.id));
  const suggestions = users.filter(
    (user) =>
      user.id !== viewer.id &&
      !friendIds.includes(user.id) &&
      !sentFriendRequestIds.includes(user.id) &&
      !incomingFriendRequestIds.includes(user.id)
  );

  return (
    <div className="panel fixed inset-x-3 top-[72px] max-h-[75dvh] overflow-hidden rounded-md sm:absolute sm:inset-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[min(92vw,420px)]">
      <div className="border-b border-slate-100 p-3">
        <p className="font-semibold">Friends</p>
        <p className="text-xs text-slate-500">Manage requests, suggestions, and friends attending events.</p>
      </div>
      <div className="max-h-[calc(75dvh-64px)] overflow-y-auto p-3 sm:max-h-[520px]">
        <FriendSection title="Friend requests" empty="No pending requests.">
          {incoming.map((person) => (
            <FriendRow key={person.id} person={person} meta={`${person.location.city} · ${person.interests.join(", ")}`}>
              <button onClick={() => acceptFriendRequest(person.id)} className="rounded-md bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white">
                Accept
              </button>
            </FriendRow>
          ))}
        </FriendSection>

        <FriendSection title="Your friends" empty="No friends added yet.">
          {friends.map((person) => (
            <FriendRow key={person.id} person={person} meta={`${person.savedEventIds.length + person.bookedEventIds.length} event signals`}>
              <button onClick={() => removeFriend(person.id)} className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600">
                Remove
              </button>
            </FriendRow>
          ))}
        </FriendSection>

        <FriendSection title="People you may know" empty="No new suggestions right now.">
          {suggestions.map((person) => (
            <FriendRow key={person.id} person={person} meta={`${person.location.city} · ${person.interests.join(", ")}`}>
              <button
                onClick={() => sendFriendRequest(person.id)}
                className="rounded-md border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800"
              >
                Add
              </button>
            </FriendRow>
          ))}
        </FriendSection>

        {sentFriendRequestIds.length ? (
          <FriendSection title="Sent requests" empty="">
            {users
              .filter((person) => sentFriendRequestIds.includes(person.id))
              .map((person) => (
                <FriendRow key={person.id} person={person} meta="Request sent">
                  <span className="rounded-md bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-500">Pending</span>
                </FriendRow>
              ))}
          </FriendSection>
        ) : null}
      </div>
    </div>
  );
}

function FriendSection({ title, empty, children }: { title: string; empty: string; children: React.ReactNode }) {
  const hasChildren = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <section className="mb-4 last:mb-0">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
      {hasChildren ? children : <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-500">{empty}</p>}
    </section>
  );
}

function FriendRow({ person, meta, children }: { person: UserProfile; meta: string; children: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center gap-3 rounded-md border border-slate-100 bg-white p-2 last:mb-0">
      <div className="flex h-10 w-10 items-center justify-center rounded bg-slate-950 text-xs font-semibold text-white">{person.avatar}</div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{person.name}</p>
        <p className="truncate text-xs text-slate-500">{meta}</p>
      </div>
      {children}
    </div>
  );
}

function PreferenceGroup({
  title,
  subtitle,
  name,
  options,
  defaultSelected
}: {
  title: string;
  subtitle: string;
  name: string;
  options: string[];
  defaultSelected: string[];
}) {
  return (
    <fieldset className="rounded-md border border-slate-200 bg-slate-50/70 p-3">
      <legend className="px-1 text-sm font-semibold text-slate-800">{title}</legend>
      <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((option) => (
          <label key={option} className="group cursor-pointer">
            <input name={name} value={option} type="checkbox" defaultChecked={defaultSelected.includes(option)} className="peer sr-only" />
            <span className="block rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 shadow-sm peer-checked:border-slate-950 peer-checked:bg-slate-950 peer-checked:text-white group-hover:-translate-y-0.5 group-hover:border-teal-300">
              {option}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function AuthDialog({
  mode,
  setMode,
  users,
  activeUser,
  onLogin,
  onCreate,
  onClose
}: {
  mode: "login" | "create";
  setMode: (mode: "login" | "create") => void;
  users: UserProfile[];
  activeUser: UserProfile | null;
  onLogin: (user: UserProfile) => void;
  onCreate: (formData: FormData) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/45 px-4 backdrop-blur-sm">
      <div className="panel max-h-[92dvh] w-full max-w-3xl overflow-hidden rounded-md">
        <div className="flex items-center justify-between border-b border-slate-200 p-4">
          <div>
            <h2 className="text-lg font-semibold">{mode === "login" ? "Login" : "Create account"}</h2>
            <p className="text-sm text-slate-500">Collaborative filtering updates after login based on the active profile.</p>
          </div>
          <button onClick={onClose} className="rounded-md border border-slate-200 px-3 py-1 text-sm">
            Close
          </button>
        </div>

        <div className="border-b border-slate-100 p-2">
          <div className="grid grid-cols-2 gap-2 rounded-md bg-slate-50 p-1">
            <button onClick={() => setMode("login")} className={`rounded px-3 py-2 text-sm font-medium ${mode === "login" ? "bg-white shadow-sm" : "text-slate-600"}`}>
              Login
            </button>
            <button onClick={() => setMode("create")} className={`rounded px-3 py-2 text-sm font-medium ${mode === "create" ? "bg-white shadow-sm" : "text-slate-600"}`}>
              Create
            </button>
          </div>
        </div>

        {mode === "login" ? (
          <div className="p-4">
            <p className="text-sm font-medium text-slate-700">Choose a demo account</p>
            <div className="mt-3 space-y-2">
              {users.map((user) => (
                <button
                  key={user.id}
                  onClick={() => onLogin(user)}
                  className={`flex w-full items-center gap-3 rounded-md border p-3 text-left ${
                    activeUser?.id === user.id ? "border-teal-700 bg-teal-50" : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded bg-slate-900 text-sm font-semibold text-white">{user.avatar}</div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{user.name}</p>
                    <p className="text-sm text-slate-500">{user.email} · {user.location.city} · {user.interests.join(", ")}</p>
                  </div>
                  {activeUser?.id === user.id ? <Check size={18} className="text-teal-700" /> : null}
                </button>
              ))}
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <button className="rounded-md border border-slate-200 px-3 py-2 text-sm font-medium">Continue with Google</button>
              <button className="rounded-md border border-slate-200 px-3 py-2 text-sm font-medium">Continue with Apple</button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              onCreate(new FormData(event.currentTarget));
            }}
            className="max-h-[calc(92dvh-116px)] space-y-4 overflow-y-auto p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700">
                Name
                <input name="name" required placeholder="Your name" className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-base outline-none focus:border-teal-700 sm:text-sm" />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Email
                <input name="email" type="email" required placeholder="you@example.com" className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-base outline-none focus:border-teal-700 sm:text-sm" />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                City
                <select name="city" className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-base outline-none focus:border-teal-700 sm:text-sm">
                  <option>Melbourne</option>
                  <option>Sydney</option>
                </select>
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Budget
                <select name="budget" className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-base outline-none focus:border-teal-700 sm:text-sm">
                  {["Free", "Under $30", "Under $100", "Premium"].map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
            </div>

            <PreferenceGroup
              title="Pick your event interests"
              subtitle="Choose as many as you like. These shape your first recommendations."
              name="interests"
              options={onboardingCategories}
              defaultSelected={["Music", "Tech", "Sports"]}
            />

            <PreferenceGroup
              title="Choose your event vibe"
              subtitle="This helps collaborative filtering find people with similar behavior."
              name="eventTypes"
              options={onboardingEventTypes}
              defaultSelected={["live", "networking", "outdoor", "free"]}
            />

            <p className="rounded-md bg-slate-50 p-3 text-xs text-slate-600">
              Your first feed uses location + these selected interests. As you save, book, search, add friends, and follow organizers, collaborative filtering gradually takes over.
            </p>
            <button className="premium-ring min-h-11 w-full rounded-md bg-slate-950 px-4 py-2 text-sm font-semibold text-white">Create account</button>
          </form>
        )}
      </div>
    </div>
  );
}

function ChevronSmall() {
  return <span className="text-slate-400">{">"}</span>;
}

function Sidebar({
  activeView,
  setActiveView,
  mode
}: {
  activeView: string;
  setActiveView: (view: "timeline" | "map" | "tickets" | "analytics" | "chat" | "admin") => void;
  mode: "customer" | "organizer";
}) {
  const items = [
    { id: "timeline", label: mode === "customer" ? "Timeline" : "Create", icon: CalendarDays },
    { id: "map", label: "Map", icon: MapPin },
    { id: "tickets", label: "Tickets", icon: Ticket },
    { id: "analytics", label: "Analytics", icon: ChartNoAxesCombined },
    { id: "chat", label: "AI Chat", icon: Bot },
    { id: "admin", label: "Admin", icon: ShieldCheck }
  ] as const;

  return (
    <aside className="hidden lg:sticky lg:top-[82px] lg:block lg:h-[calc(100vh-98px)]">
      <nav className="panel flex gap-2 overflow-x-auto rounded-md p-2 lg:flex-col">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setActiveView(item.id)}
              className={`flex min-w-fit items-center gap-2 rounded-md px-3 py-2 text-sm font-medium ${
                activeView === item.id ? "premium-ring bg-slate-950 text-white" : "text-slate-600 hover:-translate-y-0.5 hover:bg-slate-100 hover:text-slate-950"
              }`}
            >
              <Icon size={17} />
              {item.label}
            </button>
          );
        })}
      </nav>
    </aside>
  );
}

function TimelineView({
  user,
  recommendations,
  selectedEventId,
  setSelectedEventId,
  category,
  setCategory,
  price,
  setPrice,
  query,
  setQuery,
  savedIds,
  bookedIds,
  onSave,
  onJoin,
  activeFilters,
  toggleFilter,
  locationNotice,
  onUseBrowserLocation,
  onManualLocation,
  users,
  friendIds
}: {
  user: UserProfile;
  recommendations: Recommendation[];
  selectedEventId: string | null;
  setSelectedEventId: (id: string) => void;
  category: EventCategory | "All";
  setCategory: (category: EventCategory | "All") => void;
  price: "All" | "Free" | "Paid";
  setPrice: (price: "All" | "Free" | "Paid") => void;
  query: string;
  setQuery: (query: string) => void;
  savedIds: string[];
  bookedIds: string[];
  onSave: (event: EventItem) => void;
  onJoin: (event: EventItem) => void;
  activeFilters: TimelineFilter[];
  toggleFilter: (filter: TimelineFilter) => void;
  locationNotice: string;
  onUseBrowserLocation: () => void;
  onManualLocation: (location: CityLocation) => void;
  users: UserProfile[];
  friendIds: string[];
}) {
  const [cityQuery, setCityQuery] = useState("");
  const [cityResults, setCityResults] = useState<CityLocation[]>([]);
  const [cityLoading, setCityLoading] = useState(false);
  const filterChips: Array<{ id: TimelineFilter; label: string }> = [
    { id: "nearby", label: "Nearby" },
    { id: "trending", label: "Trending" },
    { id: "recommended", label: "AI Recommended" },
    { id: "weekend", label: "This weekend" },
    { id: "friends", label: "Friends attending" }
  ];

  async function searchCities(value: string) {
    setCityQuery(value);
    if (value.trim().length < 2) {
      setCityResults([]);
      return;
    }
    setCityLoading(true);
    try {
      const response = await fetch(`/api/locations/search?q=${encodeURIComponent(value)}`);
      if (!response.ok) throw new Error("City search failed");
      const data = (await response.json()) as { results?: CityLocation[] };
      setCityResults(data.results ?? []);
    } catch {
      setCityResults([]);
    } finally {
      setCityLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="panel rounded-md p-3 sm:p-4">
        <div className="flex flex-col gap-3 md:flex-row">
          <label className="relative flex-1">
            <Search className="absolute left-3 top-3 text-slate-400" size={18} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search naturally: events near me tonight, cheap music events, tech meetup tomorrow"
              className="h-12 w-full rounded-md border border-slate-200 bg-slate-50/80 pl-10 pr-3 text-base outline-none transition focus:border-teal-700 focus:bg-white sm:h-11 sm:text-sm"
            />
          </label>
          <select value={category} onChange={(event) => setCategory(event.target.value as EventCategory | "All")} className="h-12 rounded-md border border-slate-200 bg-white px-3 text-base outline-none focus:border-teal-700 sm:h-11 sm:text-sm">
            {categories.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select value={price} onChange={(event) => setPrice(event.target.value as "All" | "Free" | "Paid")} className="h-12 rounded-md border border-slate-200 bg-white px-3 text-base outline-none focus:border-teal-700 sm:h-11 sm:text-sm">
            {["All", "Free", "Paid"].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </div>
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
          {filterChips.map((filter) => (
            <button
              key={filter.id}
              onClick={() => toggleFilter(filter.id)}
              className={`min-h-9 shrink-0 rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                activeFilters.includes(filter.id) ? "border-slate-950 bg-slate-950 text-white shadow-sm" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>
        <div className="mt-4 border-t border-slate-100 pt-4">
          <div className="rounded-md bg-slate-50/80 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={onUseBrowserLocation} className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-medium shadow-sm">
                <MapPin size={16} />
                Use my location
              </button>
              <label className="relative min-w-[220px] flex-1">
                <Search className="absolute left-3 top-3 text-slate-400" size={16} />
                <input
                  value={cityQuery}
                  onChange={(event) => searchCities(event.target.value)}
                  placeholder="Search any city worldwide"
                  className="h-11 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-base outline-none focus:border-teal-700 sm:text-sm"
                />
                {(cityResults.length > 0 || cityLoading) && (
                  <div className="panel absolute left-0 right-0 top-12 z-20 max-h-72 overflow-y-auto rounded-md p-1">
                    {cityLoading ? <p className="p-3 text-sm text-slate-500">Searching cities...</p> : null}
                    {cityResults.map((result) => (
                      <button
                        key={`${result.city}-${result.lat}-${result.lng}`}
                        onClick={() => {
                          onManualLocation(result);
                          setCityQuery(result.label ?? result.city);
                          setCityResults([]);
                        }}
                        className="w-full rounded px-3 py-2 text-left text-sm hover:bg-slate-50"
                      >
                        <span className="block font-medium text-slate-800">{result.city}</span>
                        <span className="block text-xs text-slate-500">{result.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </label>
            </div>
            <p className="mt-2 leading-5 text-xs text-slate-500">
              Current discovery location: {user.location.label ?? user.location.city}. Nearby + interest matches are ranked first. {locationNotice}
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {recommendations.length === 0 ? (
          <div className="panel rounded-md p-6 text-sm text-slate-600">
            No events match those filters yet. Try removing one filter or changing your location.
          </div>
        ) : null}
        {recommendations.map(({ event, score, reason, model }) => (
          <article
            key={event.id}
            className={`panel lift group overflow-hidden rounded-md ${
              selectedEventId === event.id ? "premium-ring border-teal-700" : ""
            }`}
          >
            <button className="grid w-full text-left md:grid-cols-[220px_minmax(0,1fr)]" onClick={() => setSelectedEventId(event.id)}>
              <div className="relative min-h-[204px] overflow-hidden">
                <Image src={event.image} alt={event.title} fill className="object-cover transition duration-500 group-hover:scale-105" sizes="(max-width: 768px) 100vw, 220px" />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/60 to-transparent p-3">
                  <span className="rounded-md bg-white/90 px-2 py-1 text-xs font-semibold text-slate-950 backdrop-blur">{displayPrice(event)}</span>
                </div>
              </div>
              <div className="p-3 sm:p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                  <span className="rounded-md bg-teal-50 px-2 py-1 text-teal-800">{event.category}</span>
                  <span className="rounded-md bg-indigo-50 px-2 py-1 text-indigo-800">{score}% AI match</span>
                  <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-600">{model}</span>
                </div>
                <h2 className="mt-3 text-lg font-semibold text-slate-950 sm:text-xl">{event.title}</h2>
                <p className="mt-2 line-clamp-2 text-sm text-slate-600">{event.description}</p>
                <div className="mt-4 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
                  <span className="flex items-center gap-2">
                    <CalendarDays size={16} /> {formatDate(event.startsAt)}
                  </span>
                  <span className="flex items-center gap-2">
                    <MapPin size={16} /> {formatDistance(distanceKm(user.location, event))}
                  </span>
                  <span className="flex items-center gap-2">
                    <CreditCard size={16} /> {displayPrice(event)}
                  </span>
                  <span className="flex items-center gap-2">
                    <UserRound size={16} /> {event.capacity - event.booked} spots left
                  </span>
                </div>
                <div className="mt-4 flex items-center gap-2 rounded-md bg-teal-50 px-3 py-2 text-sm text-teal-900">
                  <Sparkles size={16} className="text-teal-700" />
                  {reason}
                </div>
                <div className="mt-3">
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>{event.booked.toLocaleString()} booked</span>
                    <span>{Math.round((event.booked / event.capacity) * 100)}% full</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-teal-700" style={{ width: `${Math.min(100, Math.round((event.booked / event.capacity) * 100))}%` }} />
                  </div>
                </div>
                {friendsAttending(event.id, users, friendIds).length ? (
                  <p className="mt-2 text-sm text-slate-500">
                    Friends attending: {friendsAttending(event.id, users, friendIds).map((friend) => friend.name).join(", ")}
                  </p>
                ) : null}
              </div>
            </button>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-3 py-3 sm:px-4">
              <div className="flex items-center gap-4 text-sm text-slate-500">
                <span>{event.interested.toLocaleString()} interested</span>
                <span>{event.views.toLocaleString()} views</span>
              </div>
              <div className="flex gap-2">
                <button onClick={() => onSave(event)} className="flex min-h-11 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-medium shadow-sm hover:-translate-y-0.5 hover:border-rose-200">
                  <Heart size={16} className={savedIds.includes(event.id) ? "fill-rose-600 text-rose-600" : ""} />
                  Save
                </button>
                <button onClick={() => onJoin(event)} className="premium-ring flex min-h-11 items-center gap-2 rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white hover:-translate-y-0.5">
                  {bookedIds.includes(event.id) ? <Check size={16} /> : <Ticket size={16} />}
                  {isFreeEvent(event) ? "Join" : "Buy ticket"}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function EventDetail({
  event,
  organizer,
  users,
  user,
  similar,
  prediction,
  saved,
  booked,
  onSave,
  onJoin,
  onClose
}: {
  event: EventItem;
  organizer: Organizer;
  users: UserProfile[];
  user: UserProfile;
  similar: Recommendation[];
  prediction: CrowdPrediction;
  saved: boolean;
  booked: boolean;
  onSave: () => void;
  onJoin: () => void;
  onClose: () => void;
}) {
  const interestScore = rankEvents(user, [event])[0]?.score ?? 70;

  return (
    <aside className="space-y-4 lg:sticky lg:top-[82px] lg:h-[calc(100vh-98px)] lg:overflow-y-auto">
      <div className="panel lift overflow-hidden rounded-md">
        <div className="relative h-48 sm:h-52">
          <Image src={event.image} alt={event.title} fill className="object-cover" sizes="360px" />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/70 to-transparent p-4">
            <span className="rounded-md bg-white/90 px-2 py-1 text-xs font-semibold text-slate-950">{displayPrice(event)}</span>
          </div>
          <button
            onClick={onClose}
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-lg font-semibold text-slate-900 shadow-sm backdrop-blur hover:bg-white"
            aria-label="Close event details"
          >
            ×
          </button>
        </div>
        <div className="p-3 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="rounded bg-teal-50 px-2 py-1 text-xs font-semibold text-teal-800">{interestScore}% interest prediction</span>
            <button className="rounded-md border border-slate-200 bg-white p-2 shadow-sm hover:-translate-y-0.5 hover:border-teal-300" aria-label="Share event">
              <Share2 size={16} />
            </button>
          </div>
          <h2 className="mt-3 text-lg font-semibold text-slate-950 sm:text-xl">{event.title}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">{event.description}</p>
          <div className="mt-4 space-y-2 text-sm text-slate-700">
            <Info icon={CalendarDays} text={formatDate(event.startsAt)} />
            <Info icon={MapPin} text={`${event.address} · ${formatDistance(distanceKm(user.location, event))}`} />
            <Info icon={Ticket} text={`${event.capacity - event.booked} remaining of ${event.capacity}`} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button onClick={onSave} className="flex min-h-11 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-medium">
              <Heart size={16} className={saved ? "fill-rose-600 text-rose-600" : ""} />
              Save
            </button>
            <button onClick={onJoin} className="flex min-h-11 items-center justify-center gap-2 rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white">
              {booked ? <Check size={16} /> : <Ticket size={16} />}
              {isFreeEvent(event) ? "Join" : displayPrice(event)}
            </button>
          </div>
          <div className="mt-4 rounded-md bg-slate-50 p-3">
            <div className="flex justify-between text-xs text-slate-500">
              <span>Capacity progress</span>
              <span>{Math.round((event.booked / event.capacity) * 100)}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
              <div className="h-full rounded-full bg-teal-700" style={{ width: `${Math.min(100, Math.round((event.booked / event.capacity) * 100))}%` }} />
            </div>
          </div>
        </div>
      </div>

      <div className="panel lift rounded-md p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded bg-slate-950 text-white">{organizer.name.slice(0, 1)}</div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold">{organizer.name}</h3>
              {organizer.verified && <ShieldCheck size={16} className="text-teal-700" />}
            </div>
            <p className="text-sm text-slate-500">{organizer.handle} · {organizerFollowerCount(organizer.id, users).toLocaleString()} followers</p>
            <p className="mt-2 text-sm text-slate-600">{organizer.bio}</p>
          </div>
        </div>
      </div>

      {event.officialDetails?.length ? (
        <div className="panel lift rounded-md p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-semibold">Official event details</h3>
            {event.sourceUrl ? (
              <a
                href={event.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600"
              >
                Source <ExternalLink size={13} />
              </a>
            ) : null}
          </div>
          <ul className="mt-3 space-y-2 text-sm text-slate-700">
            {event.officialDetails.map((detail) => (
              <li key={detail} className="flex gap-2">
                <Check className="mt-0.5 shrink-0 text-teal-700" size={15} />
                <span>{detail}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="panel lift rounded-md p-4">
        <h3 className="font-semibold">AI Crowd Prediction</h3>
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <Metric label="Expected" value={prediction.expectedAttendance.toLocaleString()} />
          <Metric label="Peak arrivals" value={prediction.peakArrivalTime} />
          <Metric label="No-show est." value={`${Math.round(prediction.noShowProbability * 100)}%`} />
          <Metric label="Sellout est." value={`${Math.round(prediction.selloutProbability * 100)}%`} />
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Forecast uses official start times where available, venue scale, booking ratio, interest volume, click intent, price status, and event-type attendance patterns.
        </p>
        <div className="mt-4 h-32">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={prediction.heatmap}>
              <XAxis dataKey="zone" hide />
              <Tooltip />
              <Bar dataKey="intensity" fill="#0f766e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="panel lift rounded-md p-4">
        <h3 className="font-semibold">Similar events</h3>
        <div className="mt-3 space-y-3">
          {similar.map(({ event: item, reason }) => (
            <div key={item.id} className="flex gap-3">
              <div className="relative h-14 w-16 shrink-0 overflow-hidden rounded">
                <Image src={item.image} alt={item.title} fill className="object-cover" sizes="64px" />
              </div>
              <div>
                <p className="text-sm font-medium">{item.title}</p>
                <p className="line-clamp-1 text-xs text-slate-500">{reason}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}

function OrganizerDashboard({
  events,
  totals,
  prediction,
  assistant
}: {
  events: EventItem[];
  totals: { views: number; clicks: number; joins: number; revenue: number; conversion: string };
  prediction: CrowdPrediction;
  assistant: ReturnType<typeof generateOrganizerAssistant>;
}) {
  const demographic = [
    { label: "18-24", value: 19 },
    { label: "25-34", value: 42 },
    { label: "35-44", value: 25 },
    { label: "45+", value: 14 }
  ];

  return (
    <div className="space-y-4">
      <div className="panel rounded-md p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-semibold">Organizer command center</h2>
            <p className="text-sm text-slate-500">Create, manage, forecast, and optimize event performance.</p>
          </div>
          <button className="flex items-center justify-center gap-2 rounded-md bg-slate-950 px-4 py-2 text-sm font-semibold text-white">
            <Plus size={17} />
            Create event
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Total views" value={totals.views.toLocaleString()} />
        <Metric label="Clicks" value={totals.clicks.toLocaleString()} />
        <Metric label="Joins" value={totals.joins.toLocaleString()} />
        <Metric label="Revenue" value={`$${totals.revenue.toLocaleString()}`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <div className="panel rounded-md p-4">
          <h3 className="font-semibold">Demand forecast</h3>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={prediction.demandForecast}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="label" />
                <YAxis />
                <Tooltip />
                <Area type="monotone" dataKey="joins" stroke="#0f766e" fill="#ccfbf1" />
                <Area type="monotone" dataKey="revenue" stroke="#7c3aed" fill="#ede9fe" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="panel rounded-md p-4">
          <h3 className="font-semibold">Demographics</h3>
          <div className="mt-4 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={demographic} dataKey="value" nameKey="label" outerRadius={82} label>
                  {demographic.map((entry, index) => (
                    <Cell key={entry.label} fill={chartColors[index % chartColors.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="panel rounded-md p-4">
          <h3 className="font-semibold">Event management</h3>
          <div className="mt-3 divide-y divide-slate-100">
            {events.map((event) => (
              <div key={event.id} className="flex items-center gap-3 py-3">
                <div className="relative h-14 w-16 overflow-hidden rounded">
                  <Image src={event.image} alt={event.title} fill className="object-cover" sizes="64px" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{event.title}</p>
                  <p className="text-sm text-slate-500">{event.booked}/{event.capacity} booked · {displayPrice(event)}</p>
                </div>
                <button className="rounded-md border border-slate-200 p-2" aria-label="Edit event">
                  <Settings size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
        <div className="panel rounded-md p-4">
          <h3 className="flex items-center gap-2 font-semibold">
            <WandSparkles size={18} className="text-violet-700" />
            AI launch assistant
          </h3>
          <div className="mt-4 space-y-3 text-sm">
            <Suggestion label="Generated title" value={assistant.title} />
            <Suggestion label="Best time" value={assistant.bestTime} />
            <Suggestion label="Suggested price" value={`$${assistant.suggestedPrice}`} />
            <Suggestion label="Marketing text" value={assistant.marketingText} />
            <Suggestion label="Trust checks" value={`Spam risk ${Math.round(assistant.spamRisk * 100)}%, fake event risk ${Math.round(assistant.fakeEventRisk * 100)}%`} />
          </div>
        </div>
      </div>
    </div>
  );
}

function MapView({ events, user, setSelectedEventId }: { events: EventItem[]; user: UserProfile; setSelectedEventId: (id: string) => void }) {
  return (
    <div className="panel overflow-hidden rounded-md">
      <div className="relative min-h-[620px] bg-[#d9eee8]">
        <div className="absolute inset-0 opacity-70 [background-image:linear-gradient(#b7d7ce_1px,transparent_1px),linear-gradient(90deg,#b7d7ce_1px,transparent_1px)] [background-size:42px_42px]" />
        <div className="absolute left-[48%] top-[48%] rounded-full bg-slate-900 px-3 py-2 text-xs font-semibold text-white">You</div>
        {events.map((event, index) => (
          <button
            key={event.id}
            onClick={() => setSelectedEventId(event.id)}
            className="absolute rounded-md bg-white px-3 py-2 text-left text-xs shadow-md ring-1 ring-slate-200"
            style={{ left: `${18 + (index * 13) % 62}%`, top: `${18 + (index * 17) % 58}%` }}
          >
            <span className="block font-semibold">{event.title}</span>
            <span className="text-slate-500">{formatDistance(distanceKm(user.location, event))} · {displayPrice(event)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function TicketWallet({ tickets, events, bookedIds }: { tickets: TicketType[]; events: EventItem[]; bookedIds: string[] }) {
  const walletEvents = events.filter((event) => bookedIds.includes(event.id) || tickets.some((ticket) => ticket.eventId === event.id));
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {walletEvents.map((event) => (
        <div key={event.id} className="panel rounded-md p-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-teal-700">{isFreeEvent(event) ? "Joined" : "Ticketed"}</p>
              <h3 className="mt-1 text-lg font-semibold">{event.title}</h3>
              <p className="text-sm text-slate-500">{formatDate(event.startsAt)}</p>
            </div>
            <div className="flex h-20 w-20 items-center justify-center rounded-md border border-slate-200 bg-slate-50">
              <QrCode size={42} />
            </div>
          </div>
          <p className="mt-4 rounded bg-slate-50 p-3 text-xs text-slate-600">{event.refundPolicy}</p>
        </div>
      ))}
    </div>
  );
}

function CustomerAnalytics({ user, events }: { user: UserProfile; events: EventItem[] }) {
  const categoryData = categories
    .filter((item): item is EventCategory => item !== "All")
    .map((item) => ({ label: item, value: events.filter((event) => event.category === item).length + (user.interests.includes(item) ? 2 : 0) }));
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="panel rounded-md p-4">
        <h2 className="text-xl font-semibold">Interest profile</h2>
        <div className="mt-4 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categoryData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="label" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="value" fill="#0f766e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="panel rounded-md p-4">
        <h2 className="text-xl font-semibold">Recommendation graph</h2>
        <div className="mt-4 space-y-3">
          {rankEvents(user, events).slice(0, 5).map(({ event, score, reason }) => (
            <div key={event.id}>
              <div className="flex justify-between text-sm">
                <span>{event.title}</span>
                <span>{score}%</span>
              </div>
              <div className="mt-1 h-2 rounded bg-slate-100">
                <div className="h-2 rounded bg-teal-700" style={{ width: `${score}%` }} />
              </div>
              <p className="mt-1 text-xs text-slate-500">{reason}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Chatbot({
  messages,
  input,
  setInput,
  send,
  mode,
  loading
}: {
  messages: Array<{ role: "user" | "assistant"; text: string }>;
  input: string;
  setInput: (input: string) => void;
  send: (prompt?: string) => void;
  mode: "customer" | "organizer";
  loading: boolean;
}) {
  const prompts =
    mode === "customer"
      ? ["How much is Guns N' Roses?", "Where are saved events?", "Show my tickets", "When is Melbourne Cup?"]
      : ["How do I create an event?", "How should I price my event?", "Best time to host tech event", "Predict attendance"];

  return (
    <div className="panel rounded-md">
      <div className="border-b border-slate-200 p-4">
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <Bot size={21} />
          AI chatbot
        </h2>
        <p className="text-sm text-slate-500">{mode === "customer" ? "Event discovery with user-context RAG." : "Organizer strategy, pricing, timing, and demand support."}</p>
      </div>
      <div className="min-h-[470px] space-y-3 p-4">
        {messages.map((message, index) => (
          <div key={`${message.role}-${index}`} className={`max-w-[82%] whitespace-pre-line rounded-md p-3 text-sm ${message.role === "user" ? "ml-auto bg-slate-900 text-white" : "bg-slate-100 text-slate-800"}`}>
            {message.text}
          </div>
        ))}
        {loading && <div className="max-w-[82%] rounded-md bg-slate-100 p-3 text-sm text-slate-500">Thinking...</div>}
      </div>
      <div className="flex flex-wrap gap-2 border-t border-slate-100 px-4 py-3">
        {prompts.map((prompt) => (
          <button key={prompt} onClick={() => send(prompt)} className="rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50">
            {prompt}
          </button>
        ))}
      </div>
      <div className="flex gap-2 border-t border-slate-200 p-4">
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") send();
          }}
          className="h-11 flex-1 rounded-md border border-slate-200 px-3 text-sm outline-none focus:border-teal-700"
          placeholder="Ask for events, cheap tickets, forecasts, pricing, or marketing ideas"
        />
        <button onClick={() => send()} disabled={loading} className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60">
          {loading ? "..." : "Send"}
        </button>
      </div>
    </div>
  );
}

function AdminPanel({ events, organizers }: { events: EventItem[]; organizers: Organizer[] }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Metric label="Users" value="42,810" />
        <Metric label="Events" value={events.length.toString()} />
        <Metric label="Organizers" value={organizers.length.toString()} />
      </div>
      <div className="panel rounded-md p-4">
        <h2 className="text-xl font-semibold">Trust and safety queue</h2>
        <div className="mt-3 divide-y divide-slate-100">
          {events.slice(0, 4).map((event, index) => (
            <div key={event.id} className="flex items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">{event.title}</p>
                <p className="text-sm text-slate-500">Spam risk {index + 2}% · fake event risk {index + 1}% · visibility {event.visibility}</p>
              </div>
              <button className="rounded-md border border-slate-200 px-3 py-2 text-sm">Review</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="panel lift rounded-md p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
    </div>
  );
}

function Info({ icon: Icon, text }: { icon: typeof CalendarDays; text: string }) {
  return (
    <span className="flex items-start gap-2">
      <Icon className="mt-0.5 shrink-0" size={16} />
      <span>{text}</span>
    </span>
  );
}

function Suggestion({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-slate-50 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-slate-800">{value}</p>
    </div>
  );
}

function isFreeEvent(event: EventItem) {
  return event.price === 0 && !event.priceLabel;
}

function displayPrice(event: EventItem) {
  if (event.priceLabel) return event.priceLabel;
  return event.price === 0 ? "Free" : `$${event.price}`;
}

function isWeekend(value: string) {
  const day = new Date(value).getDay();
  return day === 0 || day === 6;
}

function friendsAttending(eventId: string, users: UserProfile[], friendIds: string[]) {
  return users.filter((user) => friendIds.includes(user.id) && (user.bookedEventIds.includes(eventId) || user.savedEventIds.includes(eventId)));
}

function organizerFollowerCount(organizerId: string, users: UserProfile[]) {
  return users.filter((user) => user.followingOrganizerIds.includes(organizerId)).length;
}

function buildNotifications(
  user: UserProfile,
  recommendations: Recommendation[],
  events: EventItem[],
  users: UserProfile[],
  friendIds: string[]
): AppNotification[] {
  const top = recommendations[0]?.event;
  const nearby = recommendations.find(({ event }) => distanceKm(user.location, event) <= 25)?.event;
  const savedSoon = events
    .filter((event) => user.savedEventIds.includes(event.id) || user.bookedEventIds.includes(event.id))
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0];
  const lowCapacity = events.find((event) => event.capacity - event.booked < event.capacity * 0.18);
  const friendActivity = events.find((event) => friendsAttending(event.id, users, friendIds).length > 0);
  const majorMelbourne = events.find((event) => event.id === "evt_gnr_marvel_2026");

  return [
    top
      ? {
          id: `rec-${top.id}`,
          type: "recommendation",
          title: "New AI recommendation",
          body: `${top.title} is ranked highly for your ${user.location.city} location and interest profile.`,
          time: "Just now"
        }
      : null,
    nearby
      ? {
          id: `nearby-${nearby.id}`,
          type: "nearby",
          title: "Event near your discovery area",
          body: `${nearby.title} is within ${formatDistance(distanceKm(user.location, nearby))} of ${user.location.city}.`,
          time: "5 min ago"
        }
      : null,
    savedSoon
      ? {
          id: `reminder-${savedSoon.id}`,
          type: "reminder",
          title: "Upcoming saved or booked event",
          body: `${savedSoon.title} is on ${formatDate(savedSoon.startsAt)}. Check your ticket wallet or saved list.`,
          time: "18 min ago"
        }
      : null,
    lowCapacity
      ? {
          id: `ticket-${lowCapacity.id}`,
          type: "ticket",
          title: "Limited spots left",
          body: `${lowCapacity.title} has ${Math.max(0, lowCapacity.capacity - lowCapacity.booked).toLocaleString()} spots left.`,
          time: "31 min ago"
        }
      : null,
    friendActivity
      ? {
          id: `friend-${friendActivity.id}`,
          type: "friend",
          title: "Friend activity",
          body: `${friendsAttending(friendActivity.id, users, friendIds).map((friend) => friend.name).join(", ")} saved or booked ${friendActivity.title}.`,
          time: "1 hr ago"
        }
      : null,
    majorMelbourne
      ? {
          id: "price-gnr",
          type: "ticket",
          title: "Major event ticket update",
          body: `${majorMelbourne.title} is listed as ${displayPrice(majorMelbourne)} at ${majorMelbourne.address}.`,
          time: "2 hrs ago"
        }
      : null,
    {
      id: "organizer-analytics",
      type: "organizer",
      title: "Organizer analytics ready",
      body: "Your dashboard has updated crowd prediction, conversion, revenue, and demographic breakdowns.",
      time: "Today"
    },
    {
      id: "trust-admin",
      type: "admin",
      title: "Trust queue clean",
      body: "No high-risk fake-event or spam alerts need urgent review right now.",
      time: "Today"
    }
  ].filter((notification): notification is AppNotification => Boolean(notification));
}

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-AU", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
}
