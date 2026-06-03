"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import {
  Bell,
  Bot,
  CalendarDays,
  Check,
  ChevronLeft,
  CreditCard,
  LogIn,
  MapPin,
  MessageSquare,
  Minus,
  Moon,
  Users,
  Plus,
  ExternalLink,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Ticket,
  UserRound,
  WandSparkles
} from "lucide-react";
import type { CrowdPrediction, EventCategory, EventItem, Organizer, Recommendation, UserProfile } from "@/lib/types";
import { distanceKm, formatDistance } from "@/lib/geo";
import { generateOrganizerAssistant, predictCrowd, rankEvents } from "@/lib/ai";
import { getSupabaseBrowserClient } from "@/lib/supabase";

type Props = {
  user: UserProfile;
  users: UserProfile[];
  events: EventItem[];
  organizers: Organizer[];
  similar: Recommendation[];
  prediction: CrowdPrediction;
};

type AppNotification = {
  id: string;
  type: "recommendation" | "nearby" | "reminder" | "availability" | "friend" | "organizer" | "admin";
  title: string;
  body: string;
  time: string;
};

const categories: Array<EventCategory | "All"> = ["All", "Music", "Tech", "Sports", "Food", "Arts", "Business", "Wellness", "Community"];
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
type AppView = "timeline" | "messages" | "map" | "profile" | "mit" | "chat" | "admin";
type FriendMessage = {
  id: string;
  fromId: string;
  toId: string;
  text: string;
  createdAt: string;
};

type SupabaseFriendRequest = {
  id: string;
  from_id: string;
  to_id: string;
  status: "pending" | "accepted" | "declined";
  created_at: string;
};

type MitEvent = {
  id: string;
  title: string;
  date: string;
  location: string;
  url: string;
  source: "live" | "fallback";
};

type CityEventsResponse = {
  city: string;
  updatedAt: string;
  sourceCount: number;
  sources: Array<{ name: string; url: string; count: number; status: "live" | "empty" | "error" | "unsupported" }>;
  events: EventItem[];
};

const storageKey = "evento_device_state_v1";
const themeStorageKey = "evantor_ai_theme_v1";

type StoredAppState = {
  activeUserId: string | null;
  users: UserProfile[];
  events: EventItem[];
  mode: "customer" | "organizer";
  savedIds: string[];
  bookedIds: string[];
  friendIds: string[];
  messages: FriendMessage[];
  organizerEvents?: EventItem[];
};

export function EventPlatform({ user, users, events, organizers, similar, prediction }: Props) {
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);
  const anonymousUser = useMemo<UserProfile>(
    () => ({
      ...user,
      id: "anonymous",
      name: "Guest",
      email: "",
      avatar: "G",
      friendIds: [],
      savedEventIds: [],
      bookedEventIds: [],
      followingOrganizerIds: [],
      searchHistory: []
    }),
    [user]
  );
  const [mode, setMode] = useState<"customer" | "organizer">("customer");
  const [guestUser, setGuestUser] = useState(anonymousUser);
  const [activeUser, setActiveUser] = useState<UserProfile | null>(null);
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState("");
  const [availableUsers, setAvailableUsers] = useState<UserProfile[]>([]);
  const [appEvents, setAppEvents] = useState<EventItem[]>([]);
  const [friendMessages, setFriendMessages] = useState<FriendMessage[]>([]);
  const [organizerHistoryEvents, setOrganizerHistoryEvents] = useState<EventItem[]>([]);
  const [friendRequests, setFriendRequests] = useState<SupabaseFriendRequest[]>([]);
  const [mitEvents, setMitEvents] = useState<MitEvent[]>([]);
  const [mitLoading, setMitLoading] = useState(false);
  const [mitError, setMitError] = useState("");
  const [cityEventsLoading, setCityEventsLoading] = useState(false);
  const [cityEventsError, setCityEventsError] = useState("");
  const [citySourceCount, setCitySourceCount] = useState(0);
  const [storageHydrated, setStorageHydrated] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "create">("login");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);
  const [activeView, setActiveView] = useState<AppView>("timeline");
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [category, setCategory] = useState<EventCategory | "All">("All");
  const [price, setPrice] = useState<"All" | "Free" | "Paid">("All");
  const [query, setQuery] = useState("");
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [bookedIds, setBookedIds] = useState<string[]>([]);
  const [friendIds, setFriendIds] = useState<string[]>([]);
  const [sentFriendRequestIds, setSentFriendRequestIds] = useState<string[]>([]);
  const [incomingFriendRequestIds, setIncomingFriendRequestIds] = useState<string[]>([]);
  const [locationNotice, setLocationNotice] = useState("");
  const [activeFilters, setActiveFilters] = useState<TimelineFilter[]>([]);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<Array<{ role: "user" | "assistant"; text: string }>>([
    { role: "assistant", text: "Hi, I am e-vento. Ask me about anything, or use me for live events, app help, map guidance, profile questions, messages, and organizer planning." }
  ]);

  const viewer = activeUser ?? guestUser;
  const viewerWithState = useMemo(() => ({ ...viewer, friendIds, savedEventIds: savedIds, bookedEventIds: bookedIds }), [bookedIds, friendIds, savedIds, viewer]);
  const personalizedRecommendations = useMemo(() => rankEvents(viewerWithState, appEvents), [appEvents, viewerWithState]);
  const filteredRecommendations = useMemo(() => {
    const source = query.trim() ? searchLocalRecommendations(query, viewerWithState, appEvents) : personalizedRecommendations;
    return source.filter(({ event, score, model }) => {
      const categoryMatch = category === "All" || event.category === category;
      const priceMatch = price === "All" || (price === "Free" ? isFreeEvent(event) : !isFreeEvent(event));
      const nearbyMatch = !activeFilters.includes("nearby") || distanceKm(viewerWithState.location, event) <= 25;
      const trendingMatch = !activeFilters.includes("trending") || event.interested > 1000 || event.views > 25000;
      const recommendedMatch = !activeFilters.includes("recommended") || score >= 70 || model === "collaborative";
      const weekendMatch = !activeFilters.includes("weekend") || isWeekend(event.startsAt);
      const friendsMatch = !activeFilters.includes("friends") || friendsAttending(event.id, availableUsers, friendIds).length > 0;
      return categoryMatch && priceMatch && nearbyMatch && trendingMatch && recommendedMatch && weekendMatch && friendsMatch;
    }).sort((a, b) => Number(b.event.tags.includes("curated-showcase")) - Number(a.event.tags.includes("curated-showcase")));
  }, [activeFilters, appEvents, availableUsers, category, friendIds, personalizedRecommendations, price, query, viewerWithState]);
  const selectedEvent = selectedEventId ? appEvents.find((event) => event.id === selectedEventId) : undefined;
  const selectedOrganizer = selectedEvent ? (organizers.find((organizer) => organizer.id === selectedEvent.organizerId) ?? organizers[0]) : undefined;
  const selectedPrediction = useMemo(() => (selectedEvent ? predictCrowd(selectedEvent) : undefined), [selectedEvent]);
  const userOrganizerId = authUserId ?? organizerIdForUser(viewerWithState.id);
  const organizerEvents = organizerHistoryEvents.filter((event) => event.organizerId === userOrganizerId);
  const totals = useMemo(() => {
    const views = organizerEvents.reduce((sum, event) => sum + event.views, 0);
    const clicks = organizerEvents.reduce((sum, event) => sum + event.clicks, 0);
    const joins = organizerEvents.reduce((sum, event) => sum + event.booked, 0);
    const revenue = organizerEvents.reduce((sum, event) => sum + event.booked * event.price, 0);
    return { views, clicks, joins, revenue, conversion: clicks > 0 ? `${Math.round((joins / clicks) * 100)}%` : "0%" };
  }, [organizerEvents]);

  const assistant = generateOrganizerAssistant({ category: "Tech", city: user.location.city, price: 49 });
  const notifications = useMemo(
    () => (activeUser ? buildNotifications(viewerWithState, personalizedRecommendations, appEvents, availableUsers, friendIds) : []),
    [activeUser, availableUsers, appEvents, friendIds, personalizedRecommendations, viewerWithState]
  );
  const unreadCount = notifications.filter((notification) => !readNotificationIds.includes(notification.id)).length;

  useEffect(() => {
    const stored = window.localStorage.getItem(themeStorageKey);
    const nextTheme = stored === "dark" || stored === "light" ? stored : "light";
    window.setTimeout(() => setTheme(nextTheme), 0);
    document.documentElement.classList.toggle("dark", nextTheme === "dark");
    document.documentElement.style.colorScheme = nextTheme;
  }, []);

  function toggleTheme() {
    setTheme((current) => {
      const next = current === "dark" ? "light" : "dark";
      window.localStorage.setItem(themeStorageKey, next);
      document.documentElement.classList.toggle("dark", next === "dark");
      document.documentElement.style.colorScheme = next;
      return next;
    });
  }

  useEffect(() => {
    if (supabase) {
      window.localStorage.removeItem(storageKey);
      window.setTimeout(() => setStorageHydrated(true), 0);
      return;
    }
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) {
        window.setTimeout(() => setStorageHydrated(true), 0);
        return;
      }
      const stored = JSON.parse(raw) as Partial<StoredAppState>;
      window.setTimeout(() => {
        if (stored.users?.length) setAvailableUsers(stored.users);
        if (stored.mode === "customer" || stored.mode === "organizer") setMode(stored.mode);
        if (Array.isArray(stored.savedIds)) setSavedIds(stored.savedIds);
        if (Array.isArray(stored.bookedIds)) setBookedIds(stored.bookedIds);
        if (Array.isArray(stored.friendIds)) setFriendIds(stored.friendIds);
        if (Array.isArray(stored.messages)) setFriendMessages(stored.messages);
        if (Array.isArray(stored.organizerEvents)) setOrganizerHistoryEvents(stored.organizerEvents);
        if (stored.activeUserId && stored.users?.length) {
          const storedUser = stored.users.find((item) => item.id === stored.activeUserId);
          if (storedUser) setActiveUser(storedUser);
        }
      }, 0);
    } catch {
      window.localStorage.removeItem(storageKey);
    } finally {
      window.setTimeout(() => setStorageHydrated(true), 0);
    }
  }, [supabase]);

  useEffect(() => {
    if (!storageHydrated) return;
    if (authUserId) return;
    const state: StoredAppState = {
      activeUserId: activeUser?.id ?? null,
      users: availableUsers,
      events: appEvents,
      mode,
      savedIds,
      bookedIds,
      friendIds,
      messages: friendMessages,
      organizerEvents: organizerHistoryEvents
    };
    window.localStorage.setItem(storageKey, JSON.stringify(state));
  }, [activeUser?.id, appEvents, authUserId, availableUsers, bookedIds, friendIds, friendMessages, mode, organizerHistoryEvents, savedIds, storageHydrated]);

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      const sessionUser = data.session?.user;
      if (sessionUser) {
        setAuthUserId(sessionUser.id);
        loadSupabaseState(sessionUser.id);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      const sessionUser = session?.user;
      if (sessionUser) {
        setAuthUserId(sessionUser.id);
        loadSupabaseState(sessionUser.id);
      } else if (event === "SIGNED_OUT") {
        setAuthUserId(null);
        setActiveUser(null);
        setAvailableUsers([]);
        setAppEvents([]);
        setFriendMessages([]);
        setFriendRequests([]);
        setFriendIds([]);
        setSavedIds([]);
        setBookedIds([]);
        setIncomingFriendRequestIds([]);
        setSentFriendRequestIds([]);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, [events, supabase]);

  useEffect(() => {
    if (!supabase || !authUserId) return;

    const channel = supabase
      .channel(`evento-live-${authUserId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "friend_requests" }, () => loadSupabaseSocial(authUserId))
      .on("postgres_changes", { event: "*", schema: "public", table: "friendships" }, () => loadSupabaseSocial(authUserId))
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, () => loadSupabaseMessages(authUserId))
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, () => {
        loadSupabaseEvents(authUserId);
        loadCityEvents(viewerWithState.location, { silent: true });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [authUserId, supabase, viewerWithState.location.city, viewerWithState.location.lat, viewerWithState.location.lng]);

  useEffect(() => {
    if (activeView !== "mit" || mitEvents.length || mitLoading) return;
    loadMitEvents();
  }, [activeView, mitEvents.length, mitLoading]);

  useEffect(() => {
    if (!activeUser) return;
    loadCityEvents(activeUser.location);
  }, [activeUser?.id]);

  useEffect(() => {
    if (!activeUser) return;
    const interval = window.setInterval(() => {
      loadCityEvents(viewerWithState.location, { silent: true });
    }, 10 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [activeUser?.id, viewerWithState.location.city, viewerWithState.location.lat, viewerWithState.location.lng]);

  async function loadMitEvents() {
    setMitLoading(true);
    setMitError("");
    try {
      const response = await fetch("/api/mit-events");
      if (!response.ok) throw new Error("MIT events request failed");
      const data = (await response.json()) as { events?: MitEvent[] };
      setMitEvents(data.events?.length ? data.events : fallbackMitEvents(appEvents));
    } catch {
      setMitError("Could not reach MIT right now. Showing saved MIT events.");
      setMitEvents(fallbackMitEvents(appEvents));
    } finally {
      setMitLoading(false);
    }
  }

  async function loadSupabaseState(userId: string) {
    if (!supabase) return;
    try {
      const { data: authData } = await supabase.auth.getUser();
      const authUser = authData.user;
      if (!authUser) return;

      const { data: existingProfile, error: existingProfileError } = await supabase.from("profiles").select("id").eq("id", authUser.id).maybeSingle();
      if (existingProfileError) throw existingProfileError;
      if (!existingProfile) {
        const profile = profileFromAuthUser(authUser);
        const { error: profileError } = await supabase.from("profiles").insert(profile);
        if (profileError) throw profileError;
      }

      await Promise.all([loadSupabaseProfiles(userId), loadSupabaseEvents(userId), loadSupabaseSocial(userId), loadSupabaseMessages(userId), loadSupabaseSignals(userId)]);
      setAuthNotice("");
    } catch (error) {
      console.error(error);
      setAuthNotice("Supabase is connected, but the database tables are not ready yet. Run supabase-setup.sql in the Supabase SQL editor once.");
    }
  }

  async function loadSupabaseProfiles(userId: string) {
    if (!supabase) return;
    const { data, error } = await supabase.from("profiles").select("*").order("created_at", { ascending: true });
    if (error) throw error;
    const profiles = (data ?? []).map(profileRowToUser);
    const currentRow = (data ?? []).find((profile: { id: string }) => profile.id === userId) as { mode?: "customer" | "organizer" } | undefined;
    const current = profiles.find((profile) => profile.id === userId);
    if (profiles.length) setAvailableUsers(profiles);
    if (current) {
      setActiveUser(current);
      if (currentRow?.mode === "customer" || currentRow?.mode === "organizer") setMode(currentRow.mode);
    }
  }

  async function loadSupabaseEvents(userId: string) {
    if (!supabase) return;
    const { data, error } = await supabase.from("events").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    const remoteEvents = (data ?? []).map(eventRowToEvent);
    setOrganizerHistoryEvents(remoteEvents.filter((event) => event.organizerId === userId));
  }

  async function loadCityEvents(location: UserProfile["location"], options?: { silent?: boolean }) {
    if (!options?.silent) setCityEventsLoading(true);
    if (!options?.silent) setCityEventsError("");
    try {
      const params = new URLSearchParams({
        city: location.city,
        lat: String(location.lat),
        lng: String(location.lng)
      });
      const response = await fetch(`/api/city-events?${params.toString()}`);
      if (!response.ok) throw new Error("City event discovery failed");
      const data = (await response.json()) as CityEventsResponse;
      const uploadedEvents = await loadUploadedEventsForLocation(location);
      const activeEvents = mergeEvents(data.events ?? [], uploadedEvents);
      setCitySourceCount(data.sourceCount);
      setAppEvents(activeEvents);
      if (!options?.silent) {
        setLocationNotice(
          activeEvents.length
            ? `Loaded ${activeEvents.length} active event listing${activeEvents.length === 1 ? "" : "s"} from ${data.sourceCount} live source${data.sourceCount === 1 ? "" : "s"} and organizer uploads for ${data.city}. Expired events are removed automatically.`
            : `No active public event listings were found for ${data.city} yet. Try another city or check again later.`
        );
      }
    } catch {
      if (!options?.silent) {
        setCityEventsError("Could not load live city events right now. Try another city or refresh in a minute.");
        setAppEvents([]);
      }
    } finally {
      if (!options?.silent) setCityEventsLoading(false);
    }
  }

  async function loadUploadedEventsForLocation(location: UserProfile["location"]) {
    if (supabase && authUserId) {
      const { data, error } = await supabase.from("events").select("*").eq("visibility", "public").order("created_at", { ascending: false });
      if (error) throw error;
      const remoteEvents = (data ?? []).map(eventRowToEvent);
      setOrganizerHistoryEvents(remoteEvents.filter((event) => event.organizerId === authUserId));
      return activeCityEvents(remoteEvents, location);
    }
    return activeCityEvents(organizerHistoryEvents, location);
  }

  async function loadSupabaseSocial(userId: string) {
    if (!supabase) return;
    const [requestResult, friendshipResult] = await Promise.all([
      supabase.from("friend_requests").select("*").or(`from_id.eq.${userId},to_id.eq.${userId}`).order("created_at", { ascending: false }),
      supabase.from("friendships").select("*").or(`user_id.eq.${userId},friend_id.eq.${userId}`)
    ]);
    if (requestResult.error) throw requestResult.error;
    if (friendshipResult.error) throw friendshipResult.error;
    const requests = (requestResult.data ?? []) as SupabaseFriendRequest[];
    setFriendRequests(requests);
    setSentFriendRequestIds(requests.filter((request) => request.from_id === userId && request.status === "pending").map((request) => request.to_id));
    setIncomingFriendRequestIds(requests.filter((request) => request.to_id === userId && request.status === "pending").map((request) => request.from_id));
    const nextFriendIds = (friendshipResult.data ?? []).map((friendship: { user_id: string; friend_id: string }) =>
      friendship.user_id === userId ? friendship.friend_id : friendship.user_id
    );
    setFriendIds([...new Set(nextFriendIds)]);
  }

  async function loadSupabaseMessages(userId: string) {
    if (!supabase) return;
    const { data, error } = await supabase.from("messages").select("*").or(`from_id.eq.${userId},to_id.eq.${userId}`).order("created_at", { ascending: true });
    if (error) throw error;
    setFriendMessages(
      (data ?? []).map((message: { id: string; from_id: string; to_id: string; text: string; created_at: string }) => ({
        id: message.id,
        fromId: message.from_id,
        toId: message.to_id,
        text: message.text,
        createdAt: message.created_at
      }))
    );
  }

  async function loadSupabaseSignals(userId: string) {
    if (!supabase) return;
    const { data, error } = await supabase.from("user_event_signals").select("*").eq("user_id", userId);
    if (error) throw error;
    setSavedIds((data ?? []).filter((signal: { signal: string }) => signal.signal === "saved").map((signal: { event_id: string }) => signal.event_id));
    setBookedIds((data ?? []).filter((signal: { signal: string }) => signal.signal === "booked").map((signal: { event_id: string }) => signal.event_id));
  }

  async function sendChat(prompt = chatInput) {
    const trimmed = prompt.trim();
    if (!trimmed || chatLoading) return;
    const history = chatMessages;
    setChatMessages((messages) => [...messages, { role: "user", text: trimmed }]);
    setChatInput("");
    setChatLoading(true);
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed, user: viewerWithState, history: history.slice(-8) })
      });
      if (!response.ok) throw new Error("Chat request failed");
      const data = (await response.json()) as { answer?: string; events?: Array<{ title: string }> };
      const eventList = data.events?.length ? `\n\nMatches: ${data.events.map((event) => event.title).join(", ")}` : "";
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
  }

  async function logout() {
    if (supabase && authUserId) {
      await supabase.auth.signOut();
    }
    setActiveUser(null);
    setAuthUserId(null);
    setMode("customer");
    setActiveView("timeline");
    setSelectedEventId(null);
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

  async function createEvent(formData: FormData) {
    const title = String(formData.get("title") || "").trim();
    const category = String(formData.get("category") || "Community") as EventCategory;
    const city = String(formData.get("city") || viewerWithState.location.city).trim() || viewerWithState.location.city;
    const address = String(formData.get("address") || city).trim() || city;
    const date = String(formData.get("date") || "");
    const time = String(formData.get("time") || "18:00");
    const description = String(formData.get("description") || "").trim() || `${title} in ${city}.`;
    const capacity = Math.max(1, Number(formData.get("capacity") || 100));
    const price = Math.max(0, Number(formData.get("price") || 0));
    if (!title || !date) return;

    const cityLocation = locationForCity(city, viewerWithState.location);
    const publishLocation = { ...cityLocation, label: cityLocation.label ?? city };
    const startsAt = new Date(`${date}T${time}:00`).toISOString();
    const endsAt = new Date(new Date(startsAt).getTime() + 2 * 60 * 60 * 1000).toISOString();
    const organizerId = authUserId ?? userOrganizerId;
    const eventId = authUserId && typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `evt_${Date.now()}`;
    const eventItem: EventItem = {
      id: eventId,
      organizerId,
      title,
      description,
      image: imageForCategory(category),
      category,
      tags: ["organizer-upload", city.toLowerCase(), category.toLowerCase()],
      startsAt,
      endsAt,
      city: cityLocation.city,
      address,
      lat: cityLocation.lat,
      lng: cityLocation.lng,
      price,
      capacity,
      booked: 0,
      interested: Math.max(12, Math.round(capacity * 0.18)),
      views: Math.max(80, capacity * 3),
      clicks: Math.max(10, Math.round(capacity * 0.35)),
      visibility: "public",
      refundPolicy: "Contact the organizer for refund details.",
      officialDetails: ["Organizer-published event", `Visible in ${cityLocation.city} until the event date passes.`],
      comments: []
    };

    if (supabase && authUserId) {
      const { error } = await supabase.from("events").insert(eventToRow(eventItem, authUserId));
      if (error) {
        setAuthNotice(error.message);
        return;
      }
      await loadSupabaseEvents(authUserId);
    } else {
      setOrganizerHistoryEvents((items) => [eventItem, ...items]);
    }

    if (!isExpired(eventItem)) {
      setMode("customer");
      setActiveView("timeline");
      setQuery("");
      setCategory("All");
      setPrice("All");
      setActiveFilters([]);
      updateLocation(publishLocation, `${title} is now published in ${cityLocation.city}. The timeline has switched to that city so you can see it.`);
      setAppEvents((items) => mergeEvents([eventItem], items));
    }
    setAuthNotice(`${title} is published for ${cityLocation.city}. It will disappear from discovery after the event date, but stay in organizer history.`);
  }

  async function sendFriendMessage(friendId: string, text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (supabase && authUserId) {
      const { error } = await supabase.from("messages").insert({ from_id: authUserId, to_id: friendId, text: trimmed });
      if (error) setAuthNotice(error.message);
      else await loadSupabaseMessages(authUserId);
      return;
    }
    setFriendMessages((messages) => [
      ...messages,
      {
        id: `msg_${Date.now()}`,
        fromId: viewerWithState.id,
        toId: friendId,
        text: trimmed,
        createdAt: new Date().toISOString()
      }
    ]);
  }

  async function updateProfile(formData: FormData) {
    const name = String(formData.get("name") || viewerWithState.name).trim() || viewerWithState.name;
    const email = String(formData.get("email") || viewerWithState.email).trim() || viewerWithState.email;
    const city = String(formData.get("city") || viewerWithState.location.city).trim() || viewerWithState.location.city;
    const budget = String(formData.get("budget") || viewerWithState.budget) as UserProfile["budget"];
    const interests = formData.getAll("interests").map(String) as EventCategory[];
    const updated: UserProfile = {
      ...viewerWithState,
      name,
      email,
      avatar: initials(name),
      budget,
      interests: interests.length ? interests : viewerWithState.interests,
      location: {
        ...viewerWithState.location,
        city
      }
    };
    if (activeUser) setActiveUser(updated);
    else setGuestUser(updated);
    setAvailableUsers((items) => items.map((item) => (item.id === updated.id ? updated : item)));
    if (supabase && authUserId) {
      await supabase
        .from("profiles")
        .update({
          name,
          email,
          avatar: initials(name),
          city,
          budget,
          interests: updated.interests
        })
        .eq("id", authUserId);
      await loadSupabaseProfiles(authUserId);
    }
    loadCityEvents(updated.location);
  }

  function updateLocation(location: UserProfile["location"], notice: string) {
    const updated = { ...viewerWithState, location };
    if (activeUser) setActiveUser(updated);
    else setGuestUser(updated);
    setAvailableUsers((items) => items.map((item) => (item.id === updated.id ? updated : item)));
    setLocationNotice(notice);
    setActiveFilters((filters) => (filters.includes("nearby") ? filters : ["nearby", ...filters]));
    setSelectedEventId(null);
    loadCityEvents(location);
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

  async function sendFriendRequest(id: string) {
    if (supabase && authUserId) {
      const { error } = await supabase.from("friend_requests").insert({ from_id: authUserId, to_id: id, status: "pending" });
      if (error) setAuthNotice(error.message);
      else await loadSupabaseSocial(authUserId);
      return;
    }
    setSentFriendRequestIds((ids) => (ids.includes(id) ? ids : [...ids, id]));
  }

  async function acceptFriendRequest(id: string) {
    if (supabase && authUserId) {
      const request = friendRequests.find((item) => item.from_id === id && item.to_id === authUserId && item.status === "pending");
      if (request) await supabase.from("friend_requests").update({ status: "accepted" }).eq("id", request.id);
      await supabase.from("friendships").upsert([
        { user_id: authUserId, friend_id: id },
        { user_id: id, friend_id: authUserId }
      ]);
      await loadSupabaseSocial(authUserId);
      return;
    }
    setFriendIds((ids) => (ids.includes(id) ? ids : [...ids, id]));
    setIncomingFriendRequestIds((ids) => ids.filter((item) => item !== id));
  }

  async function removeFriend(id: string) {
    if (supabase && authUserId) {
      await supabase.from("friendships").delete().eq("user_id", authUserId).eq("friend_id", id);
      await supabase.from("friendships").delete().eq("user_id", id).eq("friend_id", authUserId);
      await loadSupabaseSocial(authUserId);
      return;
    }
    setFriendIds((ids) => ids.filter((item) => item !== id));
  }

  async function signInWithGoogle() {
    if (!supabase) {
      setAuthNotice("Supabase environment variables are missing.");
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin
      }
    });
    if (error) setAuthNotice(error.message);
  }

  function continueAsGuest() {
    setActiveUser(guestUser);
    setActiveView("timeline");
    setSelectedEventId(null);
    setAuthOpen(false);
    setAuthNotice("");
  }

  async function setAppMode(nextMode: "customer" | "organizer") {
    setMode(nextMode);
    if (supabase && authUserId) {
      await supabase.from("profiles").update({ mode: nextMode }).eq("id", authUserId);
    }
  }

  const appShellClasses =
    activeView === "chat"
      ? `mx-auto grid max-w-[1500px] gap-0 px-0 pb-0 pt-0 sm:gap-5 sm:px-4 sm:py-5 lg:gap-5 ${
          selectedEvent ? "lg:grid-cols-[256px_minmax(0,1fr)_368px]" : "lg:grid-cols-[256px_minmax(0,1fr)]"
        }`
      : `mx-auto grid max-w-[1500px] gap-5 px-3 pb-28 pt-4 sm:px-4 sm:py-5 lg:pb-5 ${
          selectedEvent ? "lg:grid-cols-[256px_minmax(0,1fr)_368px]" : "lg:grid-cols-[256px_minmax(0,1fr)]"
        }`;

  return (
    <main className="min-h-screen">
      <div className={activeView === "chat" ? "hidden lg:block" : ""}>
        <TopBar
          mode={mode}
          setMode={setAppMode}
          theme={theme}
          toggleTheme={toggleTheme}
          user={activeUser}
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
          sendFriendRequest={sendFriendRequest}
          acceptFriendRequest={acceptFriendRequest}
          removeFriend={removeFriend}
          onOpenProfile={() => {
            setActiveView("profile");
            setFriendsOpen(false);
          }}
          onOpenMit={() => {
            setActiveView("mit");
            setFriendsOpen(false);
            setNotificationsOpen(false);
          }}
          onOpenAuth={(nextMode) => {
            setAuthMode(nextMode);
            setAuthOpen(true);
          }}
        />
      </div>
      {!activeUser ? (
        <section className="mx-auto max-w-xl px-4 py-16 text-center sm:py-24">
          <div className="panel rounded-md p-6 sm:p-8">
            <Image src="/evento-logo.png" alt="Evantor AI logo" width={76} height={76} priority className="mx-auto h-20 w-20" />
            <h2 className="mt-5 text-2xl font-semibold tracking-tight">Sign in to Evantor AI</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Sign in with Google for a real profile, or continue as guest to explore the app experience.
            </p>
            {authNotice ? <p className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-800">{authNotice}</p> : null}
            <button onClick={signInWithGoogle} className="mt-6 w-full rounded-md bg-slate-950 px-4 py-3 text-sm font-semibold text-white">
              Continue with Google
            </button>
            <button onClick={continueAsGuest} className="mt-3 w-full rounded-md border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-slate-50">
              Continue as guest
            </button>
          </div>
        </section>
      ) : (
      <div className={appShellClasses}>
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
              activeFilters={activeFilters}
              toggleFilter={toggleFilter}
              locationNotice={locationNotice}
              cityEventsLoading={cityEventsLoading}
              cityEventsError={cityEventsError}
              citySourceCount={citySourceCount}
              onUseBrowserLocation={useBrowserLocation}
              onManualLocation={(location) => updateLocation(location, `Using ${location.label ?? location.city} for nearby recommendations.`)}
              users={availableUsers}
              friendIds={friendIds}
            />
          )}
          {mode === "customer" && activeView === "map" && <MapMeasureView events={appEvents} user={viewerWithState} setSelectedEventId={setSelectedEventId} />}
          {mode === "organizer" && activeView === "map" && (
            <OrganizerMapView events={appEvents} organizerEvents={organizerEvents} user={viewerWithState} setSelectedEventId={setSelectedEventId} />
          )}
          {activeView === "profile" && (
            <ProfileView
              user={viewerWithState}
              mode={mode}
              setMode={setAppMode}
              events={appEvents}
              users={availableUsers}
              friendIds={friendIds}
              messages={friendMessages}
              organizerEvents={organizerHistoryEvents.filter((event) => event.organizerId === userOrganizerId)}
              bookedCount={bookedIds.length}
              friendCount={friendIds.length}
              onSaveProfile={updateProfile}
              onLogout={logout}
            />
          )}
          {activeView === "messages" && (
            <MessagesView
              user={viewerWithState}
              users={availableUsers}
              friendIds={friendIds}
              messages={friendMessages}
              onSendFriendMessage={sendFriendMessage}
            />
          )}
          {activeView === "mit" && (
            <MitEventsView
              events={mitEvents}
              loading={mitLoading}
              error={mitError}
              onRefresh={() => {
                setMitEvents([]);
                loadMitEvents();
              }}
            />
          )}
          {mode === "organizer" && activeView !== "chat" && activeView !== "admin" && activeView !== "profile" && activeView !== "messages" && activeView !== "mit" && activeView !== "map" && (
            <OrganizerDashboard events={organizerEvents} totals={totals} prediction={prediction} assistant={assistant} onCreateEvent={createEvent} />
          )}
          {activeView === "chat" && (
            <Chatbot
              messages={chatMessages}
              input={chatInput}
              setInput={setChatInput}
              send={sendChat}
              mode={mode}
              loading={chatLoading}
              onBack={() => setActiveView("timeline")}
            />
          )}
          {activeView === "admin" && <AdminPanel events={appEvents} organizers={organizers} />}
        </section>

        {selectedEvent && selectedOrganizer && selectedPrediction ? (
          <EventDetail
            event={selectedEvent}
            organizer={selectedOrganizer}
            users={availableUsers}
            user={viewerWithState}
            similar={similar}
            prediction={selectedPrediction}
            onClose={() => setSelectedEventId(null)}
          />
        ) : null}
      </div>
      )}
      {authOpen && (
        <RealAuthDialog
          mode={authMode}
          setMode={setAuthMode}
          users={availableUsers}
          activeUser={activeUser}
          onLogin={loginAs}
          onCreate={createAccount}
          onGoogleLogin={signInWithGoogle}
          onGuest={continueAsGuest}
          authNotice={authNotice}
          onClose={() => setAuthOpen(false)}
        />
      )}
      {activeUser && activeView !== "chat" ? <FloatingChatButton active={false} mode={mode} onClick={() => setActiveView("chat")} /> : null}
      {activeUser && activeView !== "chat" ? <MobileNav activeView={activeView} setActiveView={setActiveView} mode={mode} /> : null}
    </main>
  );
}

function MobileNav({
  activeView,
  setActiveView,
  mode
}: {
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  mode: "customer" | "organizer";
}) {
  const activeClasses = mode === "customer" ? "bg-[#0095f6] text-white shadow-sm" : "bg-violet-600 text-white shadow-sm";
  const items = [
    { id: "timeline", label: mode === "customer" ? "Feed" : "Create", icon: CalendarDays },
    { id: "messages", label: "Messages", icon: MessageSquare },
    { id: "map", label: "Map", icon: MapPin },
    { id: "profile", label: "Profile", icon: UserRound }
  ] as const;

  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-2 pt-2 shadow-[0_-18px_44px_rgba(15,23,42,0.10)] backdrop-blur-xl lg:hidden">
      <div className="mx-auto grid h-16 max-w-md grid-cols-4 gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setActiveView(item.id)}
              className={`flex h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-md px-1 text-[11px] font-semibold leading-none ${activeView === item.id ? activeClasses : "text-slate-500"}`}
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center">
                <Icon size={18} />
              </span>
              <span className="block w-full truncate text-center">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function FloatingChatButton({
  active,
  mode,
  onClick
}: {
  active: boolean;
  mode: "customer" | "organizer";
  onClick: () => void;
}) {
  const color = mode === "customer" ? "bg-[#0095f6]" : "bg-violet-600";

  return (
    <button
      onClick={onClick}
      className={`fixed bottom-24 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full text-white shadow-[0_12px_34px_rgba(15,23,42,0.28)] transition hover:-translate-y-0.5 sm:bottom-6 sm:right-6 ${
        active ? color : "bg-slate-950"
      }`}
      aria-label="Open AI chat"
      title="AI chat"
    >
      <Bot size={24} />
      <span className="absolute -right-1 -top-1 h-4 w-4 rounded-full border-2 border-white bg-emerald-400" />
    </button>
  );
}

function DismissibleLayer({
  children,
  onDismiss,
  ignoreRefs = []
}: {
  children: React.ReactNode;
  onDismiss: () => void;
  ignoreRefs?: Array<React.RefObject<HTMLElement | null>>;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (!ref.current || ref.current.contains(target) || ignoreRefs.some((ignoreRef) => ignoreRef.current?.contains(target))) return;
      onDismiss();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onDismiss();
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [ignoreRefs, onDismiss]);

  return <div ref={ref}>{children}</div>;
}

function TopBar({
  mode,
  setMode,
  theme,
  toggleTheme,
  user,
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
  onOpenProfile,
  onOpenMit,
  onOpenAuth
}: {
  mode: "customer" | "organizer";
  setMode: (mode: "customer" | "organizer") => void;
  theme: "light" | "dark";
  toggleTheme: () => void;
  user: UserProfile | null;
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
  onOpenProfile: () => void;
  onOpenMit: () => void;
  onOpenAuth: (mode: "login" | "create") => void;
}) {
  const friendsButtonRef = useRef<HTMLButtonElement>(null);
  const notificationsButtonRef = useRef<HTMLButtonElement>(null);
  const modeAccent =
    mode === "customer"
      ? {
          active: "bg-[#0095f6] text-white shadow-sm",
          inactive: "text-slate-600 hover:text-[#0095f6]",
          shell: "border-[#0095f6]/20 bg-sky-50/70"
        }
      : {
          active: "bg-violet-600 text-white shadow-sm",
          inactive: "text-slate-600 hover:text-violet-700",
          shell: "border-violet-200 bg-violet-50/70"
        };

  return (
    <header className={`safe-top sticky top-0 z-20 border-b bg-white/95 backdrop-blur-xl ${mode === "organizer" ? "border-violet-200" : "border-slate-200"}`}>
      <div className="mx-auto flex max-w-[1500px] items-center gap-2 px-3 py-3 sm:gap-3 sm:px-4 sm:py-3.5">
        <div className="mr-auto min-w-0">
            <div className="flex min-w-0 items-center gap-2.5">
              <Image src="/evento-logo.png" alt="Evantor AI logo" width={42} height={42} priority className="h-10 w-10 shrink-0" />
              <div className="min-w-0 leading-tight">
                <h1 className="bg-gradient-to-tr from-[#f58529] via-[#dd2a7b] to-[#515bd4] bg-clip-text text-xl font-semibold tracking-tight text-transparent sm:text-2xl">
                  Evantor AI
                </h1>
                <p className="hidden text-[11px] font-medium text-slate-500 sm:block">Real-time events</p>
              </div>
            </div>
        </div>
        {user ? <div className={`hidden rounded-md border p-1 sm:flex ${modeAccent.shell}`}>
          <button
            className={`rounded px-3 py-1.5 text-sm font-medium ${mode === "customer" ? modeAccent.active : modeAccent.inactive}`}
            onClick={() => setMode("customer")}
          >
            Customer
          </button>
          <button
            className={`rounded px-3 py-1.5 text-sm font-medium ${mode === "organizer" ? modeAccent.active : modeAccent.inactive}`}
            onClick={() => setMode("organizer")}
          >
            Organizer
          </button>
        </div> : null}
        {user ? (
          <button
            onClick={onOpenMit}
            className="flex h-10 items-center justify-center rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-950 shadow-sm hover:bg-slate-50"
            aria-label="Open Melbourne Institute of Technology events"
          >
            MIT
          </button>
        ) : null}
        <button
          onClick={toggleTheme}
          className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 bg-white shadow-sm hover:-translate-y-0.5 hover:border-teal-300"
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to OLED dark mode"}
          title={theme === "dark" ? "Light mode" : "OLED dark mode"}
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <div className="relative">
          <button
            ref={friendsButtonRef}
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
            <DismissibleLayer onDismiss={() => setFriendsOpen(false)} ignoreRefs={[friendsButtonRef]}>
              <FriendsPanel
                users={users}
                viewer={viewer}
                friendIds={friendIds}
                sentFriendRequestIds={sentFriendRequestIds}
                incomingFriendRequestIds={incomingFriendRequestIds}
                sendFriendRequest={sendFriendRequest}
                acceptFriendRequest={acceptFriendRequest}
                removeFriend={removeFriend}
                onOpenProfile={onOpenProfile}
              />
            </DismissibleLayer>
          ) : null}
        </div>
        <div className="relative">
          <button
            ref={notificationsButtonRef}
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
            <DismissibleLayer onDismiss={() => setNotificationsOpen(false)} ignoreRefs={[notificationsButtonRef]}>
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
            </DismissibleLayer>
          ) : null}
        </div>
        {!user ? (
          <button onClick={() => onOpenAuth("login")} className="flex items-center gap-2 rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white shadow-sm">
              <LogIn size={16} />
              Sign in
            </button>
        ) : null}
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
  removeFriend,
  onOpenProfile
}: {
  users: UserProfile[];
  viewer: UserProfile;
  friendIds: string[];
  sentFriendRequestIds: string[];
  incomingFriendRequestIds: string[];
  sendFriendRequest: (id: string) => void;
  acceptFriendRequest: (id: string) => void;
  removeFriend: (id: string) => void;
  onOpenProfile: () => void;
}) {
  const [friendSearch, setFriendSearch] = useState("");
  const friends = users.filter((user) => friendIds.includes(user.id));
  const incoming = users.filter((user) => incomingFriendRequestIds.includes(user.id));
  const normalizedSearch = friendSearch.trim().toLowerCase();
  const suggestions = users.filter(
    (user) => {
      const searchableText = `${user.name} ${user.email} ${user.location.city} ${user.interests.join(" ")}`.toLowerCase();
      return (
        user.id !== viewer.id &&
        !friendIds.includes(user.id) &&
        !sentFriendRequestIds.includes(user.id) &&
        !incomingFriendRequestIds.includes(user.id) &&
        (!normalizedSearch || searchableText.includes(normalizedSearch))
      );
    }
  );

  return (
    <div className="panel fixed inset-x-3 top-[72px] max-h-[75dvh] overflow-hidden rounded-md sm:absolute sm:inset-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[min(92vw,420px)]">
      <div className="border-b border-slate-100 p-3">
        <p className="font-semibold">Connections</p>
        <p className="text-xs text-slate-500">Follow real profiles, approve requests, and message people.</p>
        <label className="relative mt-3 block">
          <Search className="absolute left-3 top-2.5 text-slate-400" size={14} />
          <input
            value={friendSearch}
            onChange={(event) => setFriendSearch(event.target.value)}
            placeholder="Search friends"
            className="h-9 w-full rounded-full border border-slate-200 bg-slate-50 pl-8 pr-3 text-[13px] outline-none placeholder:text-slate-400 focus:border-slate-300 focus:bg-white"
          />
        </label>
      </div>
      <div className="max-h-[calc(75dvh-64px)] overflow-y-auto p-3 sm:max-h-[520px]">
        <FriendSection title="Follow requests" empty="No pending requests.">
          {incoming.map((person) => (
            <FriendRow key={person.id} person={person} meta={`${person.location.city} · ${person.interests.join(", ")}`}>
              <button onClick={() => acceptFriendRequest(person.id)} className="rounded-md bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white">
                Accept
              </button>
            </FriendRow>
          ))}
        </FriendSection>

        <FriendSection title="Following" empty="No connections yet.">
          {friends.map((person) => (
            <FriendRow key={person.id} person={person} meta={`${person.savedEventIds.length + person.bookedEventIds.length} event signals`}>
              <button onClick={onOpenProfile} className="rounded-md border border-slate-200 p-2 text-slate-600" aria-label={`Message ${person.name}`}>
                <MessageSquare size={15} />
              </button>
              <button onClick={() => removeFriend(person.id)} className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600">
                Remove
              </button>
            </FriendRow>
          ))}
        </FriendSection>

        <FriendSection title={normalizedSearch ? "Search results" : "People on Evantor AI"} empty={normalizedSearch ? "No real profiles match that search." : "Real profiles will appear here after they sign in."}>
          {suggestions.map((person) => (
            <FriendRow key={person.id} person={person} meta={`${person.location.city} · ${person.interests.join(", ")}`}>
              <button
                onClick={() => sendFriendRequest(person.id)}
                className="rounded-md border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800"
              >
                Follow
              </button>
            </FriendRow>
          ))}
        </FriendSection>

        {sentFriendRequestIds.length ? (
          <FriendSection title="Requested" empty="">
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

function RealAuthDialog({
  onGoogleLogin,
  onGuest,
  authNotice,
  onClose
}: {
  mode: "login" | "create";
  setMode: (mode: "login" | "create") => void;
  users: UserProfile[];
  activeUser: UserProfile | null;
  onLogin: (user: UserProfile) => void;
  onCreate: (formData: FormData) => void;
  onGoogleLogin: () => void;
  onGuest: () => void;
  authNotice: string;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/45 px-4 backdrop-blur-sm">
      <div className="panel max-h-[92dvh] w-full max-w-md overflow-hidden rounded-md">
        <div className="flex items-center justify-between border-b border-slate-200 p-4">
          <div>
            <h2 className="text-lg font-semibold">Sign in</h2>
            <p className="text-sm text-slate-500">Only real Google profiles are supported.</p>
          </div>
          <button onClick={onClose} className="rounded-md border border-slate-200 px-3 py-1 text-sm">
            Close
          </button>
        </div>
        <div className="p-4 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-[#f58529] via-[#dd2a7b] to-[#515bd4] text-xl font-semibold text-white">
            E
          </div>
          <p className="mt-4 text-sm text-slate-600">Sign in with Google to create your profile, follow people, and receive live messages.</p>
          {authNotice ? <p className="mt-3 rounded-md bg-amber-50 p-3 text-sm text-amber-800">{authNotice}</p> : null}
          <button onClick={onGoogleLogin} className="mt-5 flex w-full items-center justify-center gap-2 rounded-md bg-slate-950 px-3 py-3 text-sm font-semibold text-white">
            <LogIn size={16} />
            Continue with Google
          </button>
          <button onClick={onGuest} className="mt-3 w-full rounded-md border border-slate-200 bg-white px-3 py-3 text-sm font-semibold text-slate-950 hover:bg-slate-50">
            Continue as guest
          </button>
        </div>
      </div>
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
  onGoogleLogin,
  authNotice,
  onClose
}: {
  mode: "login" | "create";
  setMode: (mode: "login" | "create") => void;
  users: UserProfile[];
  activeUser: UserProfile | null;
  onLogin: (user: UserProfile) => void;
  onCreate: (formData: FormData) => void;
  onGoogleLogin: () => void;
  authNotice: string;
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
            <p className="text-sm font-medium text-slate-700">Sign in with your real account</p>
            {authNotice ? <p className="mt-2 rounded-md bg-amber-50 p-3 text-sm text-amber-800">{authNotice}</p> : null}
            <button onClick={onGoogleLogin} className="mt-3 flex w-full items-center justify-center gap-2 rounded-md bg-slate-950 px-3 py-3 text-sm font-semibold text-white">
              <LogIn size={16} />
              Continue with Google
            </button>
            {!authNotice ? null : <p className="mt-3 text-xs text-slate-500">Local sample profiles are only shown when Supabase auth is not ready.</p>}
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
              Your first feed uses location + these selected interests. As you book, search, add friends, and follow organizers, collaborative filtering gradually takes over.
            </p>
            <button className="premium-ring min-h-11 w-full rounded-md bg-slate-950 px-4 py-2 text-sm font-semibold text-white">Create account</button>
          </form>
        )}
      </div>
    </div>
  );
}

function Sidebar({
  activeView,
  setActiveView,
  mode
}: {
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  mode: "customer" | "organizer";
}) {
  const activeClasses = mode === "customer" ? "bg-[#0095f6] text-white" : "bg-violet-600 text-white";
  const inactiveClasses = mode === "customer" ? "text-slate-600 hover:bg-sky-50 hover:text-[#0095f6]" : "text-slate-600 hover:bg-violet-50 hover:text-violet-700";
  const items = [
    { id: "timeline", label: mode === "customer" ? "Timeline" : "Create", icon: CalendarDays },
    { id: "messages", label: "Messages", icon: MessageSquare },
    { id: "map", label: "Map", icon: MapPin },
    { id: "profile", label: "Profile", icon: UserRound },
    { id: "mit", label: "MIT Events", icon: CalendarDays },
    { id: "admin", label: "Admin", icon: ShieldCheck }
  ] as const;

  return (
    <aside className="hidden lg:sticky lg:top-[82px] lg:block lg:h-[calc(100vh-98px)]">
      <nav className="group/sidebar relative z-30 flex h-full w-20 flex-col gap-2 overflow-hidden bg-transparent p-2 transition-[width] duration-200 ease-out hover:w-64 focus-within:w-64">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setActiveView(item.id)}
              className={`flex min-h-12 w-full items-center gap-4 overflow-hidden rounded-md px-3 text-sm font-semibold ${
                activeView === item.id ? activeClasses : inactiveClasses
              }`}
              aria-label={item.label}
            >
              <Icon className="shrink-0" size={22} />
              <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-200 group-hover/sidebar:max-w-40 group-hover/sidebar:opacity-100 group-focus-within/sidebar:max-w-40 group-focus-within/sidebar:opacity-100">
                {item.label}
              </span>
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
  activeFilters,
  toggleFilter,
  locationNotice,
  cityEventsLoading,
  cityEventsError,
  citySourceCount,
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
  activeFilters: TimelineFilter[];
  toggleFilter: (filter: TimelineFilter) => void;
  locationNotice: string;
  cityEventsLoading: boolean;
  cityEventsError: string;
  citySourceCount: number;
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
    <div className="mx-auto max-w-[760px] space-y-4">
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
              Current discovery location: {user.location.label ?? user.location.city}. Real listings are refreshed automatically and AI-ranked by your profile. {locationNotice}
            </p>
            <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-medium">
              <span className="rounded-full bg-white px-2 py-1 text-slate-500">
                {cityEventsLoading ? "Refreshing live sources..." : `${citySourceCount} live source${citySourceCount === 1 ? "" : "s"}`}
              </span>
              {cityEventsError ? <span className="rounded-full bg-amber-50 px-2 py-1 text-amber-800">{cityEventsError}</span> : null}
            </div>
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
                  <span className="rounded-md bg-indigo-50 px-2 py-1 text-indigo-800">AI ranked</span>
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
                    <UserRound size={16} /> {event.capacity > 0 ? `${event.capacity - event.booked} spots left` : "Capacity not reported"}
                  </span>
                </div>
                <div className="mt-4 flex items-center gap-2 rounded-md bg-teal-50 px-3 py-2 text-sm text-teal-900">
                  <Sparkles size={16} className="text-teal-700" />
                  {reason}
                </div>
                {event.capacity > 0 ? (
                  <div className="mt-3">
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>{event.booked.toLocaleString()} booked</span>
                      <span>{Math.round((event.booked / event.capacity) * 100)}% full</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-teal-700" style={{ width: `${Math.min(100, Math.round((event.booked / event.capacity) * 100))}%` }} />
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-slate-500">Attendance and capacity numbers are not published by this source.</p>
                )}
                {friendsAttending(event.id, users, friendIds).length ? (
                  <p className="mt-2 text-sm text-slate-500">
                    Friends attending: {friendsAttending(event.id, users, friendIds).map((friend) => friend.name).join(", ")}
                  </p>
                ) : null}
              </div>
            </button>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-3 py-3 sm:px-4">
              <div className="flex items-center gap-4 text-sm text-slate-500">
                <span>{event.sourceUrl ? "Verified source URL" : "Source URL unavailable"}</span>
                <span>{event.views > 0 ? `${event.views.toLocaleString()} source views` : "Views not reported"}</span>
              </div>
              {event.sourceUrl ? (
                <a href={event.sourceUrl} target="_blank" rel="noreferrer" className="premium-ring flex min-h-11 items-center gap-2 rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white hover:-translate-y-0.5">
                  <ExternalLink size={16} />
                  Official source
                </a>
              ) : null}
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
  onClose
}: {
  event: EventItem;
  organizer: Organizer;
  users: UserProfile[];
  user: UserProfile;
  similar: Recommendation[];
  prediction: CrowdPrediction;
  onClose: () => void;
}) {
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
            <span className="rounded bg-teal-50 px-2 py-1 text-xs font-semibold text-teal-800">Live source listing</span>
            <button className="rounded-md border border-slate-200 bg-white p-2 shadow-sm hover:-translate-y-0.5 hover:border-teal-300" aria-label="Share event">
              <Share2 size={16} />
            </button>
          </div>
          <h2 className="mt-3 text-lg font-semibold text-slate-950 sm:text-xl">{event.title}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">{event.description}</p>
          <div className="mt-4 space-y-2 text-sm text-slate-700">
            <Info icon={CalendarDays} text={formatDate(event.startsAt)} />
            <Info icon={MapPin} text={`${event.address} · ${formatDistance(distanceKm(user.location, event))}`} />
            <Info icon={Ticket} text={event.capacity > 0 ? `${event.capacity - event.booked} remaining of ${event.capacity}` : "Capacity not reported by source"} />
          </div>
          <div className="mt-4 grid gap-2">
            {event.sourceUrl ? (
              <a href={event.sourceUrl} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-center gap-2 rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white">
                <ExternalLink size={16} />
                Official source
              </a>
            ) : null}
          </div>
          {event.capacity > 0 ? <div className="mt-4 rounded-md bg-slate-50 p-3">
            <div className="flex justify-between text-xs text-slate-500">
              <span>Capacity progress</span>
              <span>{Math.round((event.booked / event.capacity) * 100)}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
              <div className="h-full rounded-full bg-teal-700" style={{ width: `${Math.min(100, Math.round((event.booked / event.capacity) * 100))}%` }} />
            </div>
          </div> : <p className="mt-4 rounded-md bg-slate-50 p-3 text-sm text-slate-500">This source does not publish capacity, booked, views, or interest counts.</p>}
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
            <p className="text-sm text-slate-500">{organizer.handle} · verified source profile</p>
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

      {event.capacity > 0 ? (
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
        <div className="mt-4 aspect-[16/9] min-h-40 overflow-hidden rounded-md border border-slate-100 bg-gradient-to-br from-slate-50 to-teal-50/50 p-3">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={prediction.heatmap} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#dbeafe" strokeDasharray="4 4" />
              <XAxis dataKey="zone" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} />
              <YAxis hide domain={[0, 100]} />
              <Tooltip cursor={{ fill: "rgba(15, 118, 110, 0.08)" }} contentStyle={{ borderRadius: 8, borderColor: "#dbeafe", fontSize: 12 }} />
              <Bar dataKey="intensity" fill="#0f766e" radius={[6, 6, 2, 2]} barSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      ) : (
        <div className="panel lift rounded-md p-4">
          <h3 className="font-semibold">Crowd data</h3>
          <p className="mt-2 text-sm text-slate-500">This source does not publish real attendance, capacity, demographic, view, or booking numbers.</p>
        </div>
      )}
    </aside>
  );
}

function OrganizerDashboard({
  events,
  totals,
  prediction,
  assistant,
  onCreateEvent
}: {
  events: EventItem[];
  totals: { views: number; clicks: number; joins: number; revenue: number; conversion: string };
  prediction: CrowdPrediction;
  assistant: ReturnType<typeof generateOrganizerAssistant>;
  onCreateEvent: (formData: FormData) => void;
}) {
  const hasSourceAnalytics = totals.views > 0 || totals.clicks > 0 || totals.joins > 0 || totals.revenue > 0;

  return (
    <div className="space-y-4">
      <div className="panel rounded-md p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-semibold">Organizer command center</h2>
            <p className="text-sm text-slate-500">Publish city events, track active listings, and keep history after dates pass.</p>
          </div>
          <button
            onClick={() => document.getElementById("create-event-form")?.scrollIntoView({ behavior: "smooth", block: "start" })}
            className="flex items-center justify-center gap-2 rounded-md bg-slate-950 px-4 py-2 text-sm font-semibold text-white"
          >
            <Plus size={17} />
            Create event
          </button>
        </div>
      </div>

      <form
        id="create-event-form"
        className="panel rounded-md p-4"
        onSubmit={(event) => {
          event.preventDefault();
          onCreateEvent(new FormData(event.currentTarget));
          event.currentTarget.reset();
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold">Create event</h3>
            <p className="text-sm text-slate-500">Uploaded events appear in the selected city until the event date passes, then move to organizer history.</p>
          </div>
          <button className="hidden rounded-md bg-slate-950 px-4 py-2 text-sm font-semibold text-white sm:block">Publish</button>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="block text-sm font-medium text-slate-700">
            Event title
            <input name="title" required placeholder="Community startup night" className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-base outline-none focus:border-teal-700 sm:text-sm" />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Category
            <select name="category" className="mt-1 h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-base outline-none focus:border-teal-700 sm:text-sm">
              {categories.filter((item): item is EventCategory => item !== "All").map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-slate-700">
            City
            <input name="city" required defaultValue="Melbourne" placeholder="Melbourne" className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-base outline-none focus:border-teal-700 sm:text-sm" />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Venue / address
            <input name="address" required placeholder="Main hall" className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-base outline-none focus:border-teal-700 sm:text-sm" />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Date
            <input name="date" type="date" required className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-base outline-none focus:border-teal-700 sm:text-sm" />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Time
            <input name="time" type="time" required className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-base outline-none focus:border-teal-700 sm:text-sm" />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Capacity
            <input name="capacity" type="number" min="1" defaultValue="100" className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-base outline-none focus:border-teal-700 sm:text-sm" />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Price
            <input name="price" type="number" min="0" step="1" defaultValue="0" className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-base outline-none focus:border-teal-700 sm:text-sm" />
          </label>
        </div>
        <label className="mt-3 block text-sm font-medium text-slate-700">
          Description
          <textarea name="description" rows={3} placeholder="Tell people what to expect." className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-base outline-none focus:border-teal-700 sm:text-sm" />
        </label>
        <button className="mt-4 w-full rounded-md bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white sm:hidden">Publish event</button>
      </form>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Total views" value={totals.views.toLocaleString()} />
        <Metric label="Clicks" value={totals.clicks.toLocaleString()} />
        <Metric label="Joins" value={totals.joins.toLocaleString()} />
        <Metric label="Revenue" value={`$${totals.revenue.toLocaleString()}`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <div className="panel rounded-md p-4">
          <h3 className="font-semibold">Demand forecast</h3>
          {hasSourceAnalytics ? (
            <div className="mt-4 aspect-[16/9] min-h-72 overflow-hidden rounded-md border border-slate-100 bg-gradient-to-br from-slate-50 via-white to-violet-50/60 p-3">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={prediction.demandForecast} margin={{ top: 12, right: 18, left: 0, bottom: 4 }}>
                  <defs>
                    <linearGradient id="joinsFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0f766e" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#0f766e" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.24} />
                      <stop offset="95%" stopColor="#7c3aed" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64748b" }} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64748b" }} width={44} />
                  <Tooltip contentStyle={{ borderRadius: 8, borderColor: "#e2e8f0", fontSize: 12 }} />
                  <Area type="monotone" dataKey="joins" stroke="#0f766e" strokeWidth={3} fill="url(#joinsFill)" dot={{ r: 3 }} activeDot={{ r: 5 }} />
                  <Area type="monotone" dataKey="revenue" stroke="#7c3aed" strokeWidth={3} fill="url(#revenueFill)" dot={{ r: 3 }} activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="mt-4 rounded-md bg-slate-50 p-4 text-sm text-slate-500">No verified source analytics are connected for these events yet.</div>
          )}
        </div>
        <div className="panel rounded-md p-4">
          <h3 className="font-semibold">Demographics</h3>
          <div className="mt-4 rounded-md bg-slate-50 p-4 text-sm text-slate-500">No real demographic data is available from the connected public sources.</div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="panel rounded-md p-4">
          <h3 className="font-semibold">Event management</h3>
          <div className="mt-3 divide-y divide-slate-100">
            {events.length ? events.map((event) => (
              <div key={event.id} className="flex items-center gap-3 py-3">
                <div className="relative h-14 w-16 overflow-hidden rounded">
                  <Image src={event.image} alt={event.title} fill className="object-cover" sizes="64px" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{event.title}</p>
                  <p className="text-sm text-slate-500">{event.capacity > 0 ? `${event.booked}/${event.capacity} booked` : "Capacity not reported"} · {displayPrice(event)}</p>
                </div>
                <button className="rounded-md border border-slate-200 p-2" aria-label="Edit event">
                  <Settings size={16} />
                </button>
              </div>
            )) : <p className="rounded-md bg-slate-50 p-4 text-sm text-slate-500">Create an event to publish it into city discovery.</p>}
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
            <Suggestion label="Source checks" value="No verified moderation score is connected yet." />
          </div>
        </div>
      </div>
    </div>
  );
}

function MapMeasureView({ events, user, setSelectedEventId }: { events: EventItem[]; user: UserProfile; setSelectedEventId: (id: string) => void }) {
  const [zoom, setZoom] = useState(1);
  const rankedEvents = useMemo(() => rankEvents(user, events), [events, user]);
  const measuredEvents = useMemo(
    () =>
      rankedEvents
        .map(({ event, score, reason }) => ({ event, score, reason, distance: distanceKm(user.location, event) }))
        .sort((a, b) => a.distance - b.distance),
    [rankedEvents, user.location]
  );
  const [selectedMeasureId, setSelectedMeasureId] = useState(measuredEvents[0]?.event.id ?? "");
  const selected = measuredEvents.find(({ event }) => event.id === selectedMeasureId) ?? measuredEvents[0];
  const topRanked = rankedEvents.slice(0, 8);
  const bounds = useMemo(() => {
    const points = [{ lat: user.location.lat, lng: user.location.lng }, ...events.map((event) => ({ lat: event.lat, lng: event.lng }))];
    return {
      minLat: Math.min(...points.map((point) => point.lat)),
      maxLat: Math.max(...points.map((point) => point.lat)),
      minLng: Math.min(...points.map((point) => point.lng)),
      maxLng: Math.max(...points.map((point) => point.lng))
    };
  }, [events, user.location.lat, user.location.lng]);

  function positionFor(point: { lat: number; lng: number }) {
    const latRange = Math.max(0.01, bounds.maxLat - bounds.minLat);
    const lngRange = Math.max(0.01, bounds.maxLng - bounds.minLng);
    const left = 12 + ((point.lng - bounds.minLng) / lngRange) * 76;
    const top = 88 - (12 + ((point.lat - bounds.minLat) / latRange) * 76);
    return { left: `${Math.min(88, Math.max(12, left))}%`, top: `${Math.min(88, Math.max(12, top))}%` };
  }

  const userPosition = positionFor(user.location);
  const selectedPosition = selected ? positionFor(selected.event) : null;
  const walkingMinutes = selected ? Math.max(4, Math.round((selected.distance / 4.8) * 60)) : 0;
  const drivingMinutes = selected ? Math.max(3, Math.round((selected.distance / 35) * 60)) : 0;
  const visibleEvents = measuredEvents.slice(0, 18);

  return (
    <div className="space-y-4">
      <div className="panel rounded-md p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#0095f6]">Customer map</p>
            <h2 className="mt-1 text-2xl font-semibold">Ranked nearby events</h2>
            <p className="mt-1 text-sm text-slate-500">Numbered pins match the AI ranking list, so you can see what is best and where it is.</p>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center sm:min-w-[360px]">
            <Metric label="Visible" value={visibleEvents.length.toString()} />
            <Metric label="Nearest" value={selected ? formatDistance(measuredEvents[0]?.distance ?? 0) : "-"} />
            <Metric label="City" value={user.location.label ?? user.location.city} />
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)_340px]">
        <aside className="panel rounded-md p-3">
          <p className="px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">AI ranking</p>
          <div className="space-y-2">
            {topRanked.length ? (
              topRanked.map(({ event, score, reason }, index) => {
                const distance = distanceKm(user.location, event);
                const active = selected?.event.id === event.id;
                return (
                  <button
                    key={event.id}
                    onClick={() => setSelectedMeasureId(event.id)}
                    className={`w-full rounded-md border p-3 text-left transition ${
                      active ? "border-[#0095f6] bg-sky-50 shadow-sm" : "border-slate-100 bg-white hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${active ? "bg-[#0095f6] text-white" : "bg-slate-950 text-white"}`}>
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-950">{event.title}</span>
                        <span className="mt-1 flex flex-wrap gap-1 text-[11px] font-semibold">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">{score}% match</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">{formatDistance(distance)}</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">{displayPrice(event)}</span>
                        </span>
                        <span className="mt-2 line-clamp-2 text-xs leading-5 text-slate-500">{reason}</span>
                      </span>
                    </div>
                  </button>
                );
              })
            ) : (
              <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-500">Events will appear here after live city sources load.</p>
            )}
          </div>
        </aside>

        <div className="panel overflow-hidden rounded-none border-x-0 sm:rounded-md sm:border-x">
          <div className="relative min-h-[calc(100dvh-236px)] overflow-hidden bg-[#e8f3ef] sm:min-h-[620px]">
          <div
            className="absolute inset-[-10%] transition-transform duration-200 ease-out"
            style={{ transform: `scale(${zoom})`, transformOrigin: "center" }}
          >
            <div className="absolute inset-0 opacity-75 [background-image:linear-gradient(#c8ddd6_1px,transparent_1px),linear-gradient(90deg,#c8ddd6_1px,transparent_1px)] [background-size:44px_44px]" />
            <div className="absolute left-[8%] top-[24%] h-24 w-[122%] -rotate-12 rounded-full border-y-[18px] border-white/75" />
            <div className="absolute -left-[14%] top-[58%] h-20 w-[132%] rotate-[18deg] rounded-full border-y-[14px] border-white/75" />
            <div className="absolute left-[54%] top-[-8%] h-[120%] w-24 rotate-[8deg] rounded-full border-x-[14px] border-white/55" />
            {selectedPosition ? (
              <div
                className="absolute h-[3px] origin-left rounded-full bg-[#0095f6]/50"
                style={{
                  left: userPosition.left,
                  top: userPosition.top,
                  width: "34%",
                  transform: `rotate(${Number.parseFloat(selectedPosition.top) > Number.parseFloat(userPosition.top) ? 24 : -24}deg)`
                }}
              />
            ) : null}
            <div className="absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-950 px-4 py-2 text-xs font-semibold text-white shadow-md ring-4 ring-white" style={userPosition}>
              You
            </div>
            {visibleEvents.map(({ event, distance, score }) => {
              const active = selected?.event.id === event.id;
              const rank = topRanked.findIndex((item) => item.event.id === event.id) + 1;
              return (
                <button
                  key={event.id}
                  onClick={() => setSelectedMeasureId(event.id)}
                  className={`absolute z-10 -translate-x-1/2 -translate-y-1/2 text-left shadow-md transition ${
                    active ? "scale-110" : "hover:scale-105"
                  }`}
                  style={positionFor(event)}
                  aria-label={`${event.title}, ${formatDistance(distance)} away`}
                >
                  <span className={`grid h-11 w-11 place-items-center rounded-full text-sm font-bold ring-4 ring-white sm:hidden ${active ? "bg-[#0095f6] text-white" : "bg-white text-[#0095f6]"}`}>
                    {rank > 0 && rank <= 9 ? rank : <MapPin size={20} fill="currentColor" strokeWidth={2.5} />}
                  </span>
                  <span
                    className={`hidden max-w-[210px] rounded-md px-3 py-2 text-xs ring-1 sm:block ${
                      active ? "bg-[#0095f6] text-white ring-[#0095f6]" : "bg-white text-slate-800 ring-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${active ? "bg-white text-[#0095f6]" : "bg-slate-950 text-white"}`}>
                        {rank > 0 && rank <= 9 ? rank : "•"}
                      </span>
                      <span className="truncate font-semibold">{event.title}</span>
                    </span>
                    <span className={active ? "mt-1 block text-white/80" : "mt-1 block text-slate-500"}>{score}% match · {formatDistance(distance)}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="absolute left-3 top-3 rounded-md bg-white/95 px-3 py-2 shadow-sm ring-1 ring-slate-200 backdrop-blur sm:hidden">
            <p className="text-xs font-semibold text-slate-950">{user.location.label ?? user.location.city}</p>
            <p className="text-[11px] text-slate-500">{visibleEvents.length} nearby events</p>
          </div>
          <div className="absolute right-3 top-3 overflow-hidden rounded-md bg-white shadow-md ring-1 ring-slate-200">
            <button
              onClick={() => setZoom((value) => Math.min(1.65, Number((value + 0.15).toFixed(2))))}
              className="grid h-11 w-11 place-items-center border-b border-slate-100 text-slate-950"
              aria-label="Zoom in"
            >
              <Plus size={18} />
            </button>
            <button
              onClick={() => setZoom((value) => Math.max(0.85, Number((value - 0.15).toFixed(2))))}
              className="grid h-11 w-11 place-items-center text-slate-950"
              aria-label="Zoom out"
            >
              <Minus size={18} />
            </button>
          </div>

          {selected ? (
            <div className="absolute inset-x-3 bottom-3 rounded-md bg-white/96 p-3 shadow-xl ring-1 ring-slate-200 backdrop-blur sm:hidden">
              <div className="flex items-start gap-3">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#0095f6] text-white">
                  <MapPin size={21} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-950">{selected.event.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{formatDistance(selected.distance)} away | {drivingMinutes} min drive | {displayPrice(selected.event)}</p>
                </div>
              </div>
              <button onClick={() => setSelectedEventId(selected.event.id)} className="mt-3 h-10 w-full rounded-md bg-slate-950 px-3 text-sm font-semibold text-white">
                Open event details
              </button>
            </div>
          ) : null}

          <div className="no-scrollbar absolute inset-x-0 bottom-[112px] flex gap-2 overflow-x-auto px-3 pb-1 sm:hidden">
            {topRanked.map(({ event, score }, index) => (
              <button
                key={event.id}
                onClick={() => setSelectedMeasureId(event.id)}
                className={`min-w-[178px] rounded-md px-3 py-2 text-left text-xs shadow-md ring-1 ${
                  selected?.event.id === event.id ? "bg-[#0095f6] text-white ring-[#0095f6]" : "bg-white text-slate-800 ring-slate-200"
                }`}
              >
                <span className="block truncate font-semibold">#{index + 1} {event.title}</span>
                <span className={selected?.event.id === event.id ? "text-white/80" : "text-slate-500"}>{score}% match · {formatDistance(distanceKm(user.location, event))}</span>
              </button>
            ))}
          </div>
          </div>
        </div>

        <aside className="hidden space-y-4 xl:block">
        <div className="panel rounded-md p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Selected event</p>
          {selected ? (
            <>
              <h3 className="mt-2 text-lg font-semibold">{selected.event.title}</h3>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Metric label="AI match" value={`${selected.score}%`} />
                <Metric label="Distance" value={formatDistance(selected.distance)} />
                <Metric label="Drive est." value={`${drivingMinutes} min`} />
                <Metric label="Price" value={displayPrice(selected.event)} />
              </div>
              <div className="mt-4 rounded-md bg-sky-50 p-3 text-sm text-sky-950">{selected.reason}</div>
              <div className="mt-4 space-y-2 text-sm text-slate-600">
                <Info icon={MapPin} text={selected.event.address} />
                <Info icon={CalendarDays} text={formatDate(selected.event.startsAt)} />
                <Info icon={UserRound} text={`${walkingMinutes} min walk estimate`} />
              </div>
              <button onClick={() => setSelectedEventId(selected.event.id)} className="mt-4 w-full rounded-md bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white">
                Open event details
              </button>
            </>
          ) : (
            <p className="mt-2 text-sm text-slate-500">No events are available to measure yet.</p>
          )}
        </div>
        <div className="panel rounded-md p-3">
          <p className="px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Nearest events</p>
          <div className="max-h-[360px] space-y-1 overflow-y-auto">
            {measuredEvents.slice(0, 10).map(({ event, distance }) => (
              <button
                key={event.id}
                onClick={() => setSelectedMeasureId(event.id)}
                className={`w-full rounded-md px-3 py-2 text-left text-sm ${
                  selected?.event.id === event.id ? "bg-[#0095f6] text-white" : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span className="block truncate font-semibold">{event.title}</span>
                <span className={selected?.event.id === event.id ? "text-white/75" : "text-slate-500"}>{formatDistance(distance)} away</span>
              </button>
            ))}
          </div>
        </div>
        </aside>
      </div>
    </div>
  );
}

function OrganizerMapView({
  events,
  organizerEvents,
  user,
  setSelectedEventId
}: {
  events: EventItem[];
  organizerEvents: EventItem[];
  user: UserProfile;
  setSelectedEventId: (id: string) => void;
}) {
  const sourceEvents = organizerEvents.length ? organizerEvents : events;
  const rankedHotspots = useMemo(
    () =>
      [...sourceEvents]
        .map((event) => ({
          event,
          demand: Math.round(event.views * 0.35 + event.clicks * 0.9 + event.booked * 2 + (event.capacity ? (event.booked / event.capacity) * 100 : 0)),
          distance: distanceKm(user.location, event)
        }))
        .sort((a, b) => b.demand - a.demand)
        .slice(0, 12),
    [sourceEvents, user.location]
  );
  const bounds = useMemo(() => {
    const points = [{ lat: user.location.lat, lng: user.location.lng }, ...sourceEvents.map((event) => ({ lat: event.lat, lng: event.lng }))];
    return {
      minLat: Math.min(...points.map((point) => point.lat)),
      maxLat: Math.max(...points.map((point) => point.lat)),
      minLng: Math.min(...points.map((point) => point.lng)),
      maxLng: Math.max(...points.map((point) => point.lng))
    };
  }, [sourceEvents, user.location.lat, user.location.lng]);

  function positionFor(point: { lat: number; lng: number }) {
    const latRange = Math.max(0.01, bounds.maxLat - bounds.minLat);
    const lngRange = Math.max(0.01, bounds.maxLng - bounds.minLng);
    const left = 12 + ((point.lng - bounds.minLng) / lngRange) * 76;
    const top = 88 - (12 + ((point.lat - bounds.minLat) / latRange) * 76);
    return { left: `${Math.min(88, Math.max(12, left))}%`, top: `${Math.min(88, Math.max(12, top))}%` };
  }

  const top = rankedHotspots[0];
  const totalDemand = rankedHotspots.reduce((sum, item) => sum + item.demand, 0);
  const ownedLabel = organizerEvents.length ? "Your event locations" : "City demand preview";

  return (
    <div className="space-y-4">
      <div className="panel rounded-md p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">Organizer map</p>
            <h2 className="mt-1 text-2xl font-semibold">Demand hotspots</h2>
            <p className="mt-1 text-sm text-slate-500">{ownedLabel}. Bigger pins mean stronger demand from views, clicks, bookings, and capacity pressure.</p>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center sm:min-w-[420px]">
            <Metric label="Mapped events" value={rankedHotspots.length.toString()} />
            <Metric label="Demand index" value={totalDemand.toLocaleString()} />
            <Metric label="Top area" value={top?.event.city ?? user.location.city} />
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="panel overflow-hidden rounded-md">
          <div className="relative min-h-[620px] overflow-hidden bg-[#f1ecff]">
            <div className="absolute inset-0 opacity-75 [background-image:linear-gradient(#ddd6fe_1px,transparent_1px),linear-gradient(90deg,#ddd6fe_1px,transparent_1px)] [background-size:44px_44px]" />
            <div className="absolute left-[5%] top-[24%] h-24 w-[124%] -rotate-12 rounded-full border-y-[18px] border-white/70" />
            <div className="absolute -left-[8%] top-[58%] h-24 w-[125%] rotate-[16deg] rounded-full border-y-[16px] border-white/70" />
            <div className="absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-950 px-4 py-2 text-xs font-semibold text-white shadow-md ring-4 ring-white" style={positionFor(user.location)}>
              Base
            </div>
            {rankedHotspots.map(({ event, demand }, index) => {
              const size = Math.min(86, Math.max(42, 36 + demand / Math.max(1, (top?.demand ?? demand)) * 46));
              return (
                <button
                  key={event.id}
                  onClick={() => setSelectedEventId(event.id)}
                  className="absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-600 text-white shadow-xl ring-4 ring-white transition hover:scale-105"
                  style={{ ...positionFor(event), width: size, height: size }}
                  aria-label={`Open ${event.title}`}
                >
                  <span className="block text-sm font-bold">#{index + 1}</span>
                  <span className="block text-[10px] font-semibold">{demand}</span>
                </button>
              );
            })}
          </div>
        </div>

        <aside className="space-y-4">
          <div className="panel rounded-md p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Best hotspot</p>
            {top ? (
              <>
                <h3 className="mt-2 text-lg font-semibold">{top.event.title}</h3>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <Metric label="Demand" value={top.demand.toLocaleString()} />
                  <Metric label="Distance" value={formatDistance(top.distance)} />
                  <Metric label="Booked" value={top.event.booked.toLocaleString()} />
                  <Metric label="Views" value={top.event.views.toLocaleString()} />
                </div>
                <button onClick={() => setSelectedEventId(top.event.id)} className="mt-4 w-full rounded-md bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white">
                  Open event details
                </button>
              </>
            ) : (
              <p className="mt-2 rounded-md bg-slate-50 p-3 text-sm text-slate-500">Create an event or load city listings to populate the organizer map.</p>
            )}
          </div>
          <div className="panel rounded-md p-3">
            <p className="px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Hotspot ranking</p>
            <div className="max-h-[420px] space-y-2 overflow-y-auto">
              {rankedHotspots.map(({ event, demand, distance }, index) => (
                <button key={event.id} onClick={() => setSelectedEventId(event.id)} className="w-full rounded-md border border-slate-100 bg-white p-3 text-left hover:border-violet-200 hover:bg-violet-50">
                  <div className="flex items-start gap-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-violet-600 text-xs font-bold text-white">{index + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-950">{event.title}</span>
                      <span className="mt-1 block text-xs text-slate-500">{formatDistance(distance)} · {event.booked.toLocaleString()} booked · demand {demand}</span>
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </aside>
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

function MessagesView({
  user,
  users,
  friendIds,
  messages,
  onSendFriendMessage
}: {
  user: UserProfile;
  users: UserProfile[];
  friendIds: string[];
  messages: FriendMessage[];
  onSendFriendMessage: (friendId: string, text: string) => void;
}) {
  const friends = users.filter((person) => friendIds.includes(person.id));
  const [selectedFriendId, setSelectedFriendId] = useState(friends[0]?.id ?? "");
  const selectedFriend = friends.find((person) => person.id === selectedFriendId) ?? friends[0];
  const selectedFriendMessages = selectedFriend
    ? messages.filter((message) => message.fromId === selectedFriend.id || message.toId === selectedFriend.id)
    : [];
  const conversation = selectedFriend
    ? messages.filter(
        (message) =>
          (message.fromId === user.id && message.toId === selectedFriend.id) ||
          (message.fromId === selectedFriend.id && message.toId === user.id)
      )
    : [];

  return (
    <div className="mx-auto max-w-[960px] space-y-4">
      <div className="panel rounded-md p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-md bg-[#0095f6] text-white">
            <MessageSquare size={20} />
          </div>
          <div>
            <h2 className="text-2xl font-semibold">Messages</h2>
            <p className="text-sm text-slate-500">Select a profile, then keep the conversation open here.</p>
          </div>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="panel rounded-md p-3">
          <p className="px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Profiles</p>
          <div className="space-y-1">
            {friends.length ? (
              friends.map((friend) => {
                const isSelected = selectedFriend?.id === friend.id;
                const count = messages.filter((message) => message.fromId === friend.id || message.toId === friend.id).length;
                return (
                  <button
                    key={friend.id}
                    onClick={() => setSelectedFriendId(friend.id)}
                    className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left ${
                      isSelected ? "bg-[#0095f6] text-white" : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-sm font-semibold ${isSelected ? "bg-white/20" : "bg-slate-950 text-white"}`}>
                      {friend.avatar}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{friend.name}</span>
                      <span className={`block truncate text-xs ${isSelected ? "text-white/75" : "text-slate-500"}`}>
                        {count ? `${count} message${count === 1 ? "" : "s"}` : friend.location.city}
                      </span>
                    </span>
                  </button>
                );
              })
            ) : (
              <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-500">Add friends first, then profiles will show here.</p>
            )}
          </div>
        </div>
        <div className="space-y-4">
          {selectedFriend ? (
            <div className="panel rounded-md p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-md bg-slate-950 text-sm font-semibold text-white">{selectedFriend.avatar}</div>
                <div className="min-w-0">
                  <h3 className="truncate text-lg font-semibold">{selectedFriend.name}</h3>
                  <p className="text-sm text-slate-500">
                    {selectedFriend.location.city} | {selectedFriend.interests.slice(0, 3).join(", ")} | {selectedFriendMessages.length} message{selectedFriendMessages.length === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
            </div>
          ) : null}
          <FriendChat
            user={user}
            friends={friends}
            selectedFriend={selectedFriend}
            selectedFriendId={selectedFriend?.id ?? ""}
            setSelectedFriendId={setSelectedFriendId}
            conversation={conversation}
            onSend={onSendFriendMessage}
            showFriendPicker={false}
          />
        </div>
      </div>
    </div>
  );
}

function MitEventsView({
  events,
  loading,
  error,
  onRefresh
}: {
  events: MitEvent[];
  loading: boolean;
  error: string;
  onRefresh: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="panel rounded-md p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#0095f6]">Melbourne Institute of Technology</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight">MIT events</h2>
            <p className="mt-1 text-sm text-slate-500">Pulled from the MIT Melbourne events page with daily refresh caching.</p>
          </div>
          <button onClick={onRefresh} className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Refresh
          </button>
        </div>
        {error ? <p className="mt-3 rounded-md bg-amber-50 p-3 text-sm text-amber-800">{error}</p> : null}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {loading ? (
          <div className="panel rounded-md p-5 text-sm text-slate-500">Loading MIT events...</div>
        ) : null}
        {!loading && events.length === 0 ? (
          <div className="panel rounded-md p-5 text-sm text-slate-500">No MIT events are available right now.</div>
        ) : null}
        {events.map((event) => (
          <article key={event.id} className="panel lift rounded-md p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{event.location || "Melbourne"}</p>
                <h3 className="mt-1 text-lg font-semibold text-slate-950">{event.title}</h3>
                <p className="mt-2 flex items-center gap-2 text-sm text-slate-600">
                  <CalendarDays size={16} />
                  {event.date}
                </p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${event.source === "live" ? "bg-blue-50 text-[#0095f6]" : "bg-slate-100 text-slate-500"}`}>
                {event.source === "live" ? "Live" : "Saved"}
              </span>
            </div>
            <a href={event.url} target="_blank" rel="noreferrer" className="mt-4 inline-flex text-sm font-semibold text-[#0095f6]">
              View on MIT
            </a>
          </article>
        ))}
      </div>
    </div>
  );
}

function ProfileView({
  user,
  mode,
  setMode,
  events,
  users,
  friendIds,
  messages,
  organizerEvents,
  bookedCount,
  friendCount,
  onSaveProfile,
  onLogout
}: {
  user: UserProfile;
  mode: "customer" | "organizer";
  setMode: (mode: "customer" | "organizer") => void;
  events: EventItem[];
  users: UserProfile[];
  friendIds: string[];
  messages: FriendMessage[];
  organizerEvents: EventItem[];
  bookedCount: number;
  friendCount: number;
  onSaveProfile: (formData: FormData) => void;
  onLogout: () => void;
}) {
  const friends = users.filter((person) => friendIds.includes(person.id));
  const topRecommendations = rankEvents(user, events).slice(0, 3);
  const strongestCategory = categories
    .filter((item): item is EventCategory => item !== "All")
    .map((item) => ({ label: item, value: events.filter((event) => event.category === item).length + (user.interests.includes(item) ? 2 : 0) }))
    .sort((a, b) => b.value - a.value)[0];
  const modeAccent =
    mode === "customer"
      ? {
          shell: "border-[#0095f6]/20 bg-sky-50/70",
          customer: "bg-[#0095f6] text-white shadow-sm",
          organizer: "text-slate-600"
        }
      : {
          shell: "border-violet-200 bg-violet-50/70",
          customer: "text-slate-600",
          organizer: "bg-violet-600 text-white shadow-sm"
        };
  const messageCount = messages.filter((message) => message.fromId === user.id || message.toId === user.id).length;

  return (
    <div className="mx-auto max-w-[760px] space-y-4 lg:max-w-[1180px]">
      <div className="panel rounded-md p-4 lg:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-md bg-slate-950 text-lg font-semibold text-white lg:h-16 lg:w-16">{user.avatar}</div>
            <div>
              <h2 className="text-2xl font-semibold lg:text-3xl">Profile</h2>
              <p className="text-sm text-slate-500">Manage your details, app mode, and personal stats.</p>
            </div>
          </div>
          <div className={`rounded-md border p-1 shadow-inner ${modeAccent.shell}`}>
            <div className="grid grid-cols-2 gap-1">
              <button
                className={`rounded px-3 py-2 text-sm font-semibold ${modeAccent.customer}`}
                onClick={() => setMode("customer")}
              >
                Customer
              </button>
              <button
                className={`rounded px-3 py-2 text-sm font-semibold ${modeAccent.organizer}`}
                onClick={() => setMode("organizer")}
              >
                Organizer
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 lg:gap-4">
        <Metric label="Booked events" value={bookedCount.toString()} />
        <Metric label="Friends" value={friendCount.toString()} />
        <Metric label="Mode" value={mode === "customer" ? "Customer" : "Organizer"} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_460px]">
        <form
          className="panel rounded-md p-4 lg:p-6"
          onSubmit={(event) => {
            event.preventDefault();
            onSaveProfile(new FormData(event.currentTarget));
          }}
        >
          <div>
            <h3 className="text-lg font-semibold">Personal details</h3>
            <p className="mt-1 text-sm text-slate-500">Keep your profile clean so recommendations can stay personal.</p>
          </div>
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Name</span>
              <input name="name" defaultValue={user.name} className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-sm outline-none focus:border-teal-700" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Email</span>
              <input name="email" type="email" defaultValue={user.email} className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-sm outline-none focus:border-teal-700" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">City</span>
              <input name="city" defaultValue={user.location.label ?? user.location.city} className="mt-1 h-11 w-full rounded-md border border-slate-200 px-3 text-sm outline-none focus:border-teal-700" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Budget</span>
              <select name="budget" defaultValue={user.budget} className="mt-1 h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:border-teal-700">
                {["Free", "Under $30", "Under $100", "Premium"].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="mt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Interests</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {onboardingCategories.map((item) => (
                <label key={item} className="cursor-pointer">
                  <input name="interests" value={item} type="checkbox" defaultChecked={user.interests.includes(item)} className="peer sr-only" />
                  <span className="block rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 peer-checked:border-slate-950 peer-checked:bg-slate-950 peer-checked:text-white">
                    {item}
                  </span>
                </label>
              ))}
            </div>
          </div>
          <button className="mt-6 w-full rounded-md bg-slate-950 px-4 py-3 text-sm font-semibold text-white lg:max-w-sm">Save profile</button>

          <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
            <div className="rounded-md border border-slate-200 bg-slate-50/80 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h4 className="font-semibold">Recommendation memory</h4>
                  <p className="mt-1 text-sm text-slate-500">These saved profile signals drive the event ranking until you edit and save again.</p>
                </div>
                <ShieldCheck className="hidden shrink-0 text-teal-700 sm:block" size={22} />
              </div>
              <div className="mt-4 grid gap-2 text-sm text-slate-600 sm:grid-cols-3">
                <div className="rounded bg-white p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Location</p>
                  <p className="mt-1 font-semibold text-slate-900">{user.location.label ?? user.location.city}</p>
                </div>
                <div className="rounded bg-white p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Budget</p>
                  <p className="mt-1 font-semibold text-slate-900">{user.budget}</p>
                </div>
                <div className="rounded bg-white p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Top signal</p>
                  <p className="mt-1 font-semibold text-slate-900">{strongestCategory?.label ?? user.interests[0] ?? "Events"}</p>
                </div>
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Best matches</p>
              <div className="mt-3 space-y-3">
                {topRecommendations.length ? (
                  topRecommendations.map(({ event, score }) => (
                    <div key={event.id}>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="min-w-0 truncate font-semibold text-slate-700">{event.title}</span>
                        <span className="shrink-0 text-slate-500">{score}%</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200">
                        <div className="h-full rounded-full bg-teal-700" style={{ width: `${score}%` }} />
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-slate-500">Matches appear once live events load for your city.</p>
                )}
              </div>
            </div>
          </div>
        </form>

        <div className="space-y-4">
          <div className="panel rounded-md p-4 lg:p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold">Account summary</h3>
                <p className="mt-1 text-xs text-slate-500">Current profile signals</p>
              </div>
              <button onClick={onLogout} className="flex items-center gap-2 rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white">
                <LogIn size={16} />
                Logout
              </button>
            </div>
            <div className="mt-4 grid gap-3 text-sm text-slate-600 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              <Info icon={MapPin} text={user.location.label ?? user.location.city} />
              <Info icon={UserRound} text={user.ageRange} />
              <Info icon={Ticket} text={user.budget} />
              <Info icon={Sparkles} text={`${user.interests.join(", ")} interests`} />
              <Info icon={MessageSquare} text={`${messageCount} message${messageCount === 1 ? "" : "s"} in Messages`} />
              <Info icon={Users} text={`${friends.length} friend${friends.length === 1 ? "" : "s"}`} />
            </div>
          </div>
          <CustomerAnalytics user={user} events={events} />
          {mode === "organizer" ? <OrganizerHistory events={organizerEvents} /> : null}
        </div>
      </div>
    </div>
  );
}

function FriendChat({
  user,
  friends,
  selectedFriend,
  selectedFriendId,
  setSelectedFriendId,
  conversation,
  onSend,
  showFriendPicker = true
}: {
  user: UserProfile;
  friends: UserProfile[];
  selectedFriend?: UserProfile;
  selectedFriendId: string;
  setSelectedFriendId: (id: string) => void;
  conversation: FriendMessage[];
  onSend: (friendId: string, text: string) => void;
  showFriendPicker?: boolean;
}) {
  const [message, setMessage] = useState("");

  function submit() {
    if (!selectedFriendId) return;
    onSend(selectedFriendId, message);
    setMessage("");
  }

  return (
    <div className="panel rounded-md">
      <div className="border-b border-slate-100 p-4">
        <h3 className="flex items-center gap-2 font-semibold">
          <MessageSquare size={18} />
          Friend chat
        </h3>
        <p className="text-sm text-slate-500">Messages are saved on this device and appear when either profile is active.</p>
      </div>
      {friends.length ? (
        <>
          {showFriendPicker ? (
            <div className="no-scrollbar flex gap-2 overflow-x-auto border-b border-slate-100 p-3">
              {friends.map((friend) => (
                <button
                  key={friend.id}
                  onClick={() => setSelectedFriendId(friend.id)}
                  className={`flex shrink-0 items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium ${
                    selectedFriendId === friend.id ? "border-slate-950 bg-slate-950 text-white" : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded bg-white/15 text-xs">{friend.avatar}</span>
                  {friend.name}
                </button>
              ))}
            </div>
          ) : null}
          <div className="min-h-[220px] space-y-2 p-4">
            {conversation.length ? (
              conversation.map((item) => {
                const mine = item.fromId === user.id;
                return (
                  <div key={item.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[82%] rounded-md px-3 py-2 text-sm ${mine ? "bg-slate-950 text-white" : "bg-slate-100 text-slate-800"}`}>
                      <p>{item.text}</p>
                      <p className={`mt-1 text-[10px] ${mine ? "text-slate-300" : "text-slate-400"}`}>{new Date(item.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="flex min-h-[180px] items-center justify-center rounded-md bg-slate-50 p-4 text-center text-sm text-slate-500">
                {selectedFriend ? `Start a chat with ${selectedFriend.name}.` : "Choose a friend to start chatting."}
              </div>
            )}
          </div>
          <div className="flex gap-2 border-t border-slate-100 p-4">
            <input
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") submit();
              }}
              placeholder={selectedFriend ? `Message ${selectedFriend.name}` : "Message a friend"}
              className="h-11 flex-1 rounded-md border border-slate-200 px-3 text-base outline-none focus:border-teal-700 sm:text-sm"
            />
            <button onClick={submit} className="rounded-md bg-slate-950 px-4 py-2 text-sm font-semibold text-white">
              Send
            </button>
          </div>
        </>
      ) : (
        <div className="p-4 text-sm text-slate-500">Add friends first, then chats will show here.</div>
      )}
    </div>
  );
}

function CustomerAnalytics({ user, events }: { user: UserProfile; events: EventItem[] }) {
  const categoryData = categories
    .filter((item): item is EventCategory => item !== "All")
    .map((item) => ({ label: item, value: events.filter((event) => event.category === item).length + (user.interests.includes(item) ? 2 : 0) }));
  const recommendations = rankEvents(user, events).slice(0, 5);

  return (
    <div className="grid gap-4">
      <div className="panel rounded-md p-4 lg:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Interest profile</h2>
            <p className="mt-1 text-sm text-slate-500">Weighted by your saved interests and matching live events.</p>
          </div>
          <Sparkles size={20} className="mt-1 shrink-0 text-violet-700" />
        </div>
        <div className="mt-4 h-[300px] overflow-hidden rounded-md border border-slate-100 bg-gradient-to-br from-slate-50 via-white to-teal-50/70 p-3">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categoryData} layout="vertical" margin={{ top: 8, right: 20, left: 12, bottom: 8 }}>
              <CartesianGrid horizontal={false} strokeDasharray="4 4" stroke="#e2e8f0" />
              <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64748b" }} />
              <YAxis type="category" dataKey="label" width={86} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#334155", fontWeight: 600 }} />
              <Tooltip cursor={{ fill: "rgba(15, 118, 110, 0.08)" }} contentStyle={{ borderRadius: 8, borderColor: "#e2e8f0", fontSize: 12 }} />
              <Bar dataKey="value" fill="#0f766e" radius={[0, 8, 8, 0]} barSize={18} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="panel rounded-md p-4 lg:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Recommendation graph</h2>
            <p className="mt-1 text-sm text-slate-500">Match strength across the highest-ranked events.</p>
          </div>
          <Bot size={20} className="mt-1 shrink-0 text-teal-700" />
        </div>
        <div className="mt-4 min-h-[300px] rounded-md border border-slate-100 bg-gradient-to-br from-slate-50 via-white to-blue-50/60 p-4">
          {recommendations.length ? (
            <div className="flex h-full flex-col justify-between gap-3">
              {recommendations.map(({ event, score, reason }) => (
                <div key={event.id} className="rounded-md bg-white/85 p-3 shadow-sm">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate font-semibold text-slate-800">{event.title}</span>
                    <span className="shrink-0 rounded-full bg-slate-950 px-2 py-0.5 text-xs font-semibold text-white">{score}%</span>
                  </div>
                  <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#0095f6] via-[#0f766e] to-[#7c3aed]" style={{ width: `${score}%` }} />
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-500">{reason}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid h-full place-items-center rounded-md bg-white/70 p-4 text-center text-sm text-slate-500">
              Live events will appear here once a city source returns matches.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function OrganizerHistory({ events }: { events: EventItem[] }) {
  const sortedEvents = [...events].sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());
  const pastEvents = sortedEvents.filter(isExpired);
  const activeEvents = sortedEvents.filter((event) => !isExpired(event));
  const categoryData = categories
    .filter((item): item is EventCategory => item !== "All")
    .map((item) => ({ label: item, value: events.filter((event) => event.category === item).length }))
    .filter((item) => item.value > 0);
  const performanceData = sortedEvents.slice(0, 8).map((event) => ({
    label: event.title.length > 14 ? `${event.title.slice(0, 14)}...` : event.title,
    views: event.views,
    joins: event.booked,
    revenue: event.booked * event.price
  }));

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Metric label="Active uploads" value={activeEvents.length.toString()} />
        <Metric label="Past events" value={pastEvents.length.toString()} />
        <Metric label="Total revenue" value={`$${events.reduce((sum, event) => sum + event.booked * event.price, 0).toLocaleString()}`} />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="panel rounded-md p-4">
          <h2 className="text-xl font-semibold">Organizer history</h2>
          <p className="mt-1 text-sm text-slate-500">Expired events leave discovery automatically and stay here for the same account.</p>
          <div className="mt-4 max-h-[360px] divide-y divide-slate-100 overflow-y-auto">
            {sortedEvents.length ? (
              sortedEvents.map((event) => (
                <div key={event.id} className="flex items-center gap-3 py-3">
                  <div className="relative h-14 w-16 shrink-0 overflow-hidden rounded">
                    <Image src={event.image} alt={event.title} fill className="object-cover" sizes="64px" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{event.title}</p>
                    <p className="text-sm text-slate-500">{event.city} | {formatDate(event.startsAt)} | {isExpired(event) ? "History" : "Live in discovery"}</p>
                  </div>
                  <span className={`rounded-full px-2 py-1 text-xs font-semibold ${isExpired(event) ? "bg-slate-100 text-slate-600" : "bg-emerald-50 text-emerald-700"}`}>
                    {isExpired(event) ? "Past" : "Active"}
                  </span>
                </div>
              ))
            ) : (
              <p className="rounded-md bg-slate-50 p-4 text-sm text-slate-500">Published organizer events will appear here.</p>
            )}
          </div>
        </div>
        <div className="panel rounded-md p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">Event data science</h2>
              <p className="mt-1 text-sm text-slate-500">Views and joins across the latest organizer uploads.</p>
            </div>
            <BarChartIcon />
          </div>
          <div className="mt-4 aspect-[16/10] min-h-72 overflow-hidden rounded-md border border-slate-100 bg-gradient-to-br from-slate-50 via-white to-sky-50/70 p-3">
            {performanceData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={performanceData} margin={{ top: 10, right: 18, left: 0, bottom: 42 }}>
                  <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} interval={0} angle={-25} textAnchor="end" tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64748b" }} width={44} />
                  <Tooltip cursor={{ fill: "rgba(0, 149, 246, 0.08)" }} contentStyle={{ borderRadius: 8, borderColor: "#e2e8f0", fontSize: 12 }} />
                  <Bar dataKey="views" fill="#0095f6" radius={[6, 6, 2, 2]} barSize={18} />
                  <Bar dataKey="joins" fill="#0f766e" radius={[6, 6, 2, 2]} barSize={18} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center rounded-md bg-slate-50 p-4 text-center text-sm text-slate-500">Create an event to start building organizer analytics.</div>
            )}
          </div>
          {categoryData.length ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {categoryData.map((item) => (
                <span key={item.label} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{item.label}: {item.value}</span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function BarChartIcon() {
  return (
    <div className="flex h-9 w-9 shrink-0 items-end gap-1 rounded-md bg-slate-950 p-2 text-white" aria-hidden="true">
      <span className="h-3 w-1.5 rounded-full bg-sky-300" />
      <span className="h-5 w-1.5 rounded-full bg-teal-300" />
      <span className="h-4 w-1.5 rounded-full bg-violet-300" />
    </div>
  );
}

function Chatbot({
  messages,
  input,
  setInput,
  send,
  mode,
  loading,
  onBack
}: {
  messages: Array<{ role: "user" | "assistant"; text: string }>;
  input: string;
  setInput: (input: string) => void;
  send: (prompt?: string) => void;
  mode: "customer" | "organizer";
  loading: boolean;
  onBack: () => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const prompts =
    mode === "customer"
      ? ["When is the next Metallica concert?", "Explain quantum computing simply", "What's on in Melbourne this weekend?", "How do I use the map?"]
      : ["How do live sources work?", "Write marketing copy", "Predict attendance", "How should I price an event?"];
  const capabilities =
    mode === "customer"
      ? ["General questions", "Live event discovery", "App navigation", "Map, profile, and messages help"]
      : ["General questions", "Organizer strategy", "Demand prediction", "Marketing copy"];

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  return (
    <div className="mx-auto grid h-dvh max-h-dvh w-full max-w-[1180px] overflow-hidden bg-[#05080d] text-white shadow-2xl sm:h-[calc(100dvh-118px)] sm:max-h-[calc(100dvh-118px)] sm:rounded-[28px] lg:grid-cols-[minmax(0,1fr)_330px]">
      <div className="flex min-h-0 flex-col">
        <div className="safe-top flex items-center gap-3 border-b border-white/5 bg-[#0b0f16] px-3 py-3 sm:px-4 sm:py-4 lg:px-6">
          <button onClick={onBack} className="flex h-10 w-10 items-center justify-center rounded-full text-[#0a84ff] hover:bg-white/5 lg:hidden" aria-label="Back to home">
            <ChevronLeft size={28} />
          </button>
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white">
            <div className="grid h-10 w-10 place-items-center rounded-full bg-[conic-gradient(from_30deg,#8b5cf6,#ec4899,#38bdf8,#8b5cf6)]">
              <Bot className="text-white drop-shadow" size={22} />
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-lg font-semibold">e-vento</h2>
              <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-[#0a84ff]">
                <Check size={13} strokeWidth={3} />
              </span>
            </div>
            <p className="truncate text-xs text-zinc-400">{mode === "customer" ? "Personal event assistant" : "Organizer strategy assistant"}</p>
          </div>
          <button className="grid h-10 w-10 place-items-center rounded-full text-[#0a84ff] hover:bg-white/5" aria-label="Chat tools">
            <span className="grid grid-cols-2 gap-1">
              <span className="h-2 w-2 rounded-[3px] bg-current" />
              <span className="h-2 w-2 rounded-[3px] bg-current" />
              <span className="h-2 w-2 rounded-[3px] bg-current" />
              <span className="h-2 w-2 rounded-[3px] bg-current" />
            </span>
          </button>
        </div>
        <div className="no-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-3 py-5 lg:px-8">
          <p className="text-center text-xs font-medium uppercase tracking-wide text-zinc-500">e-vento assistant</p>
          {messages.map((message, index) => {
            const mine = message.role === "user";
            return (
              <div key={`${message.role}-${index}`} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[88%] whitespace-pre-line px-4 py-3 text-[15px] leading-5 lg:max-w-[68%] ${
                    mine ? "rounded-[22px] bg-[#1d4dff] text-white" : "rounded-[22px] rounded-bl-md bg-[#30333d] text-zinc-50"
                  }`}
                >
                  {message.text}
                </div>
              </div>
            );
          })}
          {loading ? (
            <div className="flex justify-start">
              <div className="rounded-[22px] bg-[#30333d] px-4 py-3 text-[15px] text-zinc-400">Generating...</div>
            </div>
          ) : null}
          <div ref={scrollRef} className="h-1" />
        </div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto border-t border-white/5 px-3 py-3 lg:hidden">
          {prompts.map((prompt) => (
            <button key={prompt} onClick={() => send(prompt)} className="shrink-0 rounded-full bg-[#272a31] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-[#343842]">
              {prompt}
            </button>
          ))}
        </div>
        <div className="safe-bottom flex items-center gap-2 bg-[#05080d] px-3 pb-3 pt-2 sm:gap-3 sm:pb-5 lg:px-6">
          <button className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-4xl font-light leading-none text-zinc-300 hover:bg-white/5" aria-label="Add attachment">
            +
          </button>
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") send();
            }}
            className="h-14 min-w-0 flex-1 rounded-full border-0 bg-[#333333] px-5 text-base text-white outline-none placeholder:text-zinc-400"
            placeholder="Ask anything..."
          />
          <button onClick={() => send()} disabled={loading} className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[#0a84ff] text-white disabled:cursor-not-allowed disabled:opacity-60" aria-label="Send message">
            <span className="flex items-end gap-1">
              <span className="h-5 w-1.5 rounded-full bg-white" />
              <span className="h-8 w-1.5 rounded-full bg-white" />
              <span className="h-4 w-1.5 rounded-full bg-white" />
            </span>
          </button>
        </div>
      </div>
      <aside className="hidden min-h-0 overflow-y-auto border-l border-white/5 bg-[#0b0f16] p-5 lg:block">
          <div className="flex flex-col items-center text-center">
          <div className="grid h-24 w-24 place-items-center rounded-full bg-white">
            <div className="grid h-20 w-20 place-items-center rounded-full bg-[conic-gradient(from_30deg,#8b5cf6,#ec4899,#38bdf8,#8b5cf6)]">
              <Bot className="text-white drop-shadow" size={34} />
            </div>
          </div>
          <h3 className="mt-4 text-xl font-semibold">e-vento</h3>
          <p className="mt-1 text-sm text-zinc-400">Ask anything, search live events, or get help using the app.</p>
        </div>
        <div className="mt-6 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Can help with</p>
          {capabilities.map((item) => (
            <div key={item} className="rounded-2xl bg-[#161a22] px-4 py-3 text-sm text-zinc-200">
              {item}
            </div>
          ))}
        </div>
        <div className="mt-6 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Quick prompts</p>
          {prompts.map((prompt) => (
            <button key={prompt} onClick={() => send(prompt)} className="w-full rounded-2xl bg-[#272a31] px-4 py-3 text-left text-sm font-medium text-zinc-100 hover:bg-[#343842]">
              {prompt}
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}

function AdminPanel({ events, organizers }: { events: EventItem[]; organizers: Organizer[] }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Metric label="Users" value="0" />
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
                <p className="text-sm text-slate-500">Source: {event.sourceUrl ? "verified URL" : "not reported"} · visibility {event.visibility}</p>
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

function isExpired(event: EventItem) {
  return new Date(event.endsAt).getTime() < Date.now();
}

function isSameCity(a: string, b: string) {
  const first = normalizeCity(a);
  const second = normalizeCity(b);
  return first === second || first.includes(second) || second.includes(first);
}

function activeCityEvents(events: EventItem[], location: UserProfile["location"]) {
  return events.filter((event) => event.visibility === "public" && !isExpired(event) && (isSameCity(event.city, location.city) || Boolean(location.label && isSameCity(event.city, location.label))));
}

function mergeEvents(primary: EventItem[], secondary: EventItem[]) {
  const seen = new Set<string>();
  return [...primary, ...secondary].filter((event) => {
    if (seen.has(event.id)) return false;
    seen.add(event.id);
    return true;
  });
}

function locationForCity(city: string, fallback: UserProfile["location"]) {
  const normalized = city.toLowerCase();
  if (normalized.includes("sydney")) return { city: "Sydney", lat: -33.8688, lng: 151.2093, label: city };
  if (normalized.includes("melbourne")) return { city: "Melbourne", lat: -37.8136, lng: 144.9631, label: city };
  return { city, lat: fallback.lat, lng: fallback.lng, label: city };
}

function normalizeCity(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function eventToRow(event: EventItem, organizerId: string) {
  return {
    id: event.id,
    organizer_id: organizerId,
    title: event.title,
    description: event.description,
    image: event.image,
    category: event.category,
    tags: event.tags,
    starts_at: event.startsAt,
    ends_at: event.endsAt,
    city: event.city,
    address: event.address,
    lat: event.lat,
    lng: event.lng,
    price: event.price,
    capacity: event.capacity,
    booked: event.booked,
    interested: event.interested,
    views: event.views,
    clicks: event.clicks,
    visibility: event.visibility,
    refund_policy: event.refundPolicy
  };
}

function profileFromAuthUser(authUser: { id: string; email?: string; user_metadata?: Record<string, unknown> }) {
  const name = String(authUser.user_metadata?.full_name || authUser.user_metadata?.name || authUser.email?.split("@")[0] || "New User");
  return {
    id: authUser.id,
    name,
    email: authUser.email ?? `${authUser.id}@example.com`,
    avatar: initials(name),
    city: "Melbourne",
    lat: -37.8136,
    lng: 144.9631,
    interests: ["Music", "Tech"],
    budget: "Under $100",
    mode: "customer"
  };
}

function profileRowToUser(row: {
  id: string;
  name: string;
  email: string;
  avatar: string;
  city: string;
  lat: number;
  lng: number;
  interests: EventCategory[];
  budget: UserProfile["budget"];
}): UserProfile {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    avatar: row.avatar,
    location: { city: row.city, lat: row.lat, lng: row.lng },
    interests: row.interests ?? ["Music"],
    ageRange: "25-34",
    budget: row.budget ?? "Under $100",
    eventTypePreferences: ["live", "recommended"],
    followingOrganizerIds: [],
    friendIds: [],
    savedEventIds: [],
    bookedEventIds: [],
    searchHistory: []
  };
}

function eventRowToEvent(row: {
  id: string;
  organizer_id: string;
  title: string;
  description: string;
  image: string;
  category: EventCategory;
  tags: string[];
  starts_at: string;
  ends_at: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  price: number;
  capacity: number;
  booked: number;
  interested: number;
  views: number;
  clicks: number;
  visibility: "public" | "private";
  refund_policy: string;
}): EventItem {
  return {
    id: row.id,
    organizerId: row.organizer_id,
    title: row.title,
    description: row.description,
    image: row.image,
    category: row.category,
    tags: row.tags ?? [],
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    city: row.city,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    price: Number(row.price),
    capacity: row.capacity,
    booked: row.booked,
    interested: row.interested,
    views: row.views,
    clicks: row.clicks,
    visibility: row.visibility,
    refundPolicy: row.refund_policy,
    comments: []
  };
}

function friendsAttending(eventId: string, users: UserProfile[], friendIds: string[]) {
  return users.filter((user) => friendIds.includes(user.id) && (user.bookedEventIds.includes(eventId) || user.savedEventIds.includes(eventId)));
}

function organizerFollowerCount(organizerId: string, users: UserProfile[]) {
  return users.filter((user) => user.followingOrganizerIds.includes(organizerId)).length;
}

function organizerIdForUser(userId: string) {
  return `org_user_${userId}`;
}

function imageForCategory(category: EventCategory) {
  const images: Record<EventCategory, string> = {
    Music: "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1200&q=80",
    Tech: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1200&q=80",
    Sports: "https://images.unsplash.com/photo-1579952363873-27f3bade9f55?auto=format&fit=crop&w=1200&q=80",
    Food: "https://images.unsplash.com/photo-1553621042-f6e147245754?auto=format&fit=crop&w=1200&q=80",
    Arts: "https://images.unsplash.com/photo-1547826039-bfc35e0f1ea8?auto=format&fit=crop&w=1200&q=80",
    Business: "https://images.unsplash.com/photo-1556761175-b413da4baf72?auto=format&fit=crop&w=1200&q=80",
    Wellness: "https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&w=1200&q=80",
    Community: "https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1200&q=80"
  };
  return images[category];
}

function fallbackMitEvents(events: EventItem[]): MitEvent[] {
  return events
    .filter((event) => event.organizerId === "org_mit_melbourne" || event.tags.some((tag) => tag.toLowerCase() === "mit"))
    .map((event) => ({
      id: event.id,
      title: event.title.replace(/^MIT\s+/i, ""),
      date: formatDate(event.startsAt),
      location: event.city,
      url: event.sourceUrl ?? "https://www.mit.edu.au/events/UpcomingEventsMelbourne",
      source: "fallback" as const
    }));
}

function searchLocalRecommendations(query: string, user: UserProfile, pool: EventItem[]) {
  const words = query.toLowerCase().split(/\s+/).filter((word) => word.length > 2);
  return rankEvents(user, pool)
    .filter(({ event }) => {
      const text = `${event.title} ${event.description} ${event.category} ${event.city} ${event.address} ${event.tags.join(" ")}`.toLowerCase();
      return words.length === 0 || words.some((word) => text.includes(word));
    })
    .sort((a, b) => localSearchScore(b.event, words) - localSearchScore(a.event, words));
}

function localSearchScore(event: EventItem, words: string[]) {
  const title = event.title.toLowerCase();
  const tags = event.tags.join(" ").toLowerCase();
  const description = event.description.toLowerCase();
  const locality = `${event.city} ${event.address}`.toLowerCase();
  return words.reduce((score, word) => {
    if (title.includes(word)) return score + 5;
    if (tags.includes(word)) return score + 4;
    if (locality.includes(word)) return score + 3;
    if (description.includes(word)) return score + 2;
    return score;
  }, 0);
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
  const lowCapacity = events.find((event) => event.capacity > 0 && event.capacity - event.booked < event.capacity * 0.18);
  const friendActivity = events.find((event) => friendsAttending(event.id, users, friendIds).length > 0);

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
          body: `${savedSoon.title} is on ${formatDate(savedSoon.startsAt)}. Check your saved list or the official source.`,
          time: "18 min ago"
        }
      : null,
    lowCapacity
      ? {
          id: `availability-${lowCapacity.id}`,
          type: "availability",
          title: "Limited availability",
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
