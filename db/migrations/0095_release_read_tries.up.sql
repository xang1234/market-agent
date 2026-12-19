-- How many reads of an Item 2.02 claim's release failed on the model's reply
-- (extract:earnings-releases, #948), and the run that made the last one. Zero
-- and null until one fails, so releases never tried are read first, and each
-- failed one waits longer before its next try. A transport error is no try.
alter table claims add column if not exists figures_tries integer not null default 0;
alter table claims add column if not exists figures_tried_at timestamptz;
alter table claims drop constraint if exists claims_figures_tries_pair;
alter table claims add constraint claims_figures_tries_pair
  check (figures_tries >= 0 and (figures_tries = 0) = (figures_tried_at is null));
