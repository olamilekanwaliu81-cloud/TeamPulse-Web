-- TeamPulse database, step 12: goals a team leader was sent outside TeamPulse, and the advice letter written for each.
-- Only the team leader sees these. The uploaded file itself is not kept, only its text.
create table if not exists goal_reviews (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams(id) on delete cascade,
  user_id uuid references users(id) on delete cascade,  -- empty for someone who is not on TeamPulse
  name text not null,
  greeting text not null,        -- how the letter addresses them, such as "Mr Ridwan"
  email text,
  rank_now int not null,
  rank_want int,                 -- empty: as written in the goal
  notes text,                    -- what the leader knows about the person
  goal_text text not null,       -- empty when the file could not be read
  analysis text,                 -- the AI's notes, for the leader only
  letter text,
  answered_at timestamptz,       -- when the AI answer was last pasted
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists goal_reviews_team_idx on goal_reviews (team_id, created_at desc);
alter table goal_reviews enable row level security;
