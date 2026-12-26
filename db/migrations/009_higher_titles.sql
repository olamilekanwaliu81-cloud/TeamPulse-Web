-- TeamPulse database, step 9: titles above Director (Emerald, Sapphire, Ruby 1-5, Diamond 1-5).
alter table applications drop constraint if exists applications_claimed_rank_check;
alter table applications add constraint applications_claimed_rank_check check (claimed_rank between 0 and 16);
