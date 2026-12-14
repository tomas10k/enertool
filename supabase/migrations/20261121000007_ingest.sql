-- Enertool v2, migration 7: ingest bookkeeping (Phase 1).

-- Gmail message ids are unique per mailbox, not globally.
alter table public.raw_messages add column account text not null default 'personal';
alter table public.raw_messages alter column account drop default;
alter table public.raw_messages drop constraint raw_messages_gmail_message_id_key;
alter table public.raw_messages add constraint raw_messages_account_message_key unique (account, gmail_message_id);

-- Only items whose links resolved to a clean article URL can reach the public digest
-- (newsletter tracking links can carry subscriber specific tokens).
alter table public.items add column link_status text not null default 'resolved'
  check (link_status in ('resolved', 'unresolved', 'failed'));
alter table public.items add column source_kind text not null default 'rss' check (source_kind in ('rss', 'email'));
create index items_created_idx on public.items (created_at desc);
create index items_source_created_idx on public.items (source_id, created_at desc);
create index dead_letters_item_idx on public.dead_letters (item_id) where resolved_at is null;
