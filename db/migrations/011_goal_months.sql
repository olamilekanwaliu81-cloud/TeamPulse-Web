-- TeamPulse database, step 11: what the leader approved and sent for each goal month, and what the member reported back.
-- month 0 is the goal review; 1 to 12 are the monthly plans.
create table if not exists goal_months (
  user_id uuid not null references users(id) on delete cascade,
  team_id uuid not null references teams(id) on delete cascade,
  year int not null,
  month int not null check (month between 0 and 12),
  body jsonb,                -- the review or month plan as approved
  approved_at timestamptz,
  sent_at timestamptz,
  report jsonb,              -- the member's own report for that month
  reported_at timestamptz,
  primary key (user_id, year, month)
);
create index if not exists goal_months_team_idx on goal_months (team_id, year);
alter table goal_months enable row level security;
