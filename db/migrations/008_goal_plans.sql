-- TeamPulse database, step 8: the yearly growth plan. One row per person per year, and a note of each plan email sent.
create table if not exists goal_plans (
  user_id uuid not null references users(id) on delete cascade,
  team_id uuid not null references teams(id) on delete cascade,
  year int not null,
  downloaded_at timestamptz,
  submitted_at timestamptz,
  file_name text,
  file_type text,
  file bytea,                                -- the filled plan the member uploaded (at most 4 MB)
  data jsonb not null default '{}'::jsonb,   -- the goals read from the file or typed in the form
  updated_at timestamptz not null default now(),
  primary key (user_id, year)
);
create index if not exists goal_plans_team_idx on goal_plans (team_id, year);

create table if not exists goal_mail (
  user_id uuid not null references users(id) on delete cascade,
  year int not null,
  kind text not null,                        -- started, r1..r4, saved, m01..m12
  sent_at timestamptz not null default now(),
  primary key (user_id, year, kind)
);

alter table goal_plans enable row level security;
alter table goal_mail enable row level security;
