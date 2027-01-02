-- TeamPulse database, step 13: the person's figures from NeoLife's Sales Performance Report, as JSON.
-- Only their own figures and those of their direct legs are kept. The uploaded file is not.
alter table goal_reviews add column if not exists figures text;
