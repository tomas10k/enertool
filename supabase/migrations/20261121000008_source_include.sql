-- One sender often sends many newsletters (ft@newsletters.ft.com, nytdirect@nytimes.com).
-- include_match: optional "A|B|C" list; an email is used only if its sender name or
-- subject contains one of them (case insensitive). Null means every issue is used.
alter table public.sources add column include_match text;
