create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null unique,
  avatar text not null,
  city text not null default 'Melbourne',
  lat double precision not null default -37.8136,
  lng double precision not null default 144.9631,
  interests text[] not null default array['Music'],
  budget text not null default 'Under $100',
  mode text not null default 'customer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text not null,
  image text not null,
  category text not null,
  tags text[] not null default '{}',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  city text not null,
  address text not null,
  lat double precision not null default -37.8136,
  lng double precision not null default 144.9631,
  price numeric not null default 0,
  capacity integer not null default 0,
  booked integer not null default 0,
  interested integer not null default 0,
  views integer not null default 0,
  clicks integer not null default 0,
  visibility text not null default 'public',
  refund_policy text not null default 'Contact the organizer for refund details.',
  created_at timestamptz not null default now()
);

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.profiles(id) on delete cascade,
  to_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  unique (from_id, to_id)
);

create table if not exists public.friendships (
  user_id uuid not null references public.profiles(id) on delete cascade,
  friend_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.profiles(id) on delete cascade,
  to_id uuid not null references public.profiles(id) on delete cascade,
  text text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.user_event_signals (
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  signal text not null check (signal in ('saved', 'booked')),
  created_at timestamptz not null default now(),
  primary key (user_id, event_id, signal)
);

alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.messages enable row level security;
alter table public.user_event_signals enable row level security;

drop policy if exists "Profiles are visible to logged in users" on public.profiles;
create policy "Profiles are visible to logged in users"
on public.profiles for select
to authenticated
using (true);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
on public.profiles for insert
to authenticated
with check (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
on public.profiles for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

drop policy if exists "Events are visible to logged in users" on public.events;
drop policy if exists "Public events are visible" on public.events;
create policy "Public events are visible"
on public.events for select
to anon, authenticated
using (visibility = 'public');

drop policy if exists "Users can create events" on public.events;
create policy "Users can create events"
on public.events for insert
to authenticated
with check (auth.uid() = organizer_id);

drop policy if exists "Organizers can update their events" on public.events;
create policy "Organizers can update their events"
on public.events for update
to authenticated
using (auth.uid() = organizer_id)
with check (auth.uid() = organizer_id);

drop policy if exists "Organizers can delete their events" on public.events;
create policy "Organizers can delete their events"
on public.events for delete
to authenticated
using (auth.uid() = organizer_id);

drop policy if exists "Relevant friend requests visible" on public.friend_requests;
create policy "Relevant friend requests visible"
on public.friend_requests for select
to authenticated
using (auth.uid() = from_id or auth.uid() = to_id);

drop policy if exists "Users can send friend requests" on public.friend_requests;
create policy "Users can send friend requests"
on public.friend_requests for insert
to authenticated
with check (auth.uid() = from_id);

drop policy if exists "Recipients can update friend requests" on public.friend_requests;
create policy "Recipients can update friend requests"
on public.friend_requests for update
to authenticated
using (auth.uid() = to_id)
with check (auth.uid() = to_id);

drop policy if exists "Friendships visible to members" on public.friendships;
create policy "Friendships visible to members"
on public.friendships for select
to authenticated
using (auth.uid() = user_id or auth.uid() = friend_id);

drop policy if exists "Users can insert friendships involving themselves" on public.friendships;
create policy "Users can insert friendships involving themselves"
on public.friendships for insert
to authenticated
with check (auth.uid() = user_id or auth.uid() = friend_id);

drop policy if exists "Messages visible to participants" on public.messages;
create policy "Messages visible to participants"
on public.messages for select
to authenticated
using (auth.uid() = from_id or auth.uid() = to_id);

drop policy if exists "Users can send messages" on public.messages;
create policy "Users can send messages"
on public.messages for insert
to authenticated
with check (auth.uid() = from_id);

drop policy if exists "Signals visible to owner" on public.user_event_signals;
create policy "Signals visible to owner"
on public.user_event_signals for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can create their signals" on public.user_event_signals;
create policy "Users can create their signals"
on public.user_event_signals for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users can delete their signals" on public.user_event_signals;
create policy "Users can delete their signals"
on public.user_event_signals for delete
to authenticated
using (auth.uid() = user_id);

alter publication supabase_realtime add table public.friend_requests;
alter publication supabase_realtime add table public.friendships;
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.events;
