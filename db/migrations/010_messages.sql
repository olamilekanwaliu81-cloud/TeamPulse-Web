-- TeamPulse database, step 10: messages between a team leader and a member. One conversation per member.
create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams(id) on delete cascade,
  member_id uuid not null references users(id) on delete cascade,  -- whose conversation this is
  sender_id uuid not null references users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  read_at timestamptz,                                            -- when the other side opened it
  created_at timestamptz not null default now()
);
create index if not exists messages_thread_idx on messages (team_id, member_id, created_at);

alter table messages enable row level security;
