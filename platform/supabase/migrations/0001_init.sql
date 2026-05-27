-- Core schema: event spine (outbox, dispatched_events), inbox core (threads,
-- messages), demo domain tables, and the help-article knowledge base.
--
-- messages is NOT partitioned here: Postgres requires a partitioned table's
-- UNIQUE index to include the partition key, which would force the dedup key to
-- (dedup_key, created_at). Production partitions by month and does exactly that.

create table if not exists creators (
    id                 uuid primary key default gen_random_uuid(),
    handle             text not null,
    email              text not null,
    notification_prefs jsonb not null default '{"quiet_hours": null}'::jsonb,
    locale             text not null default 'en',
    timezone           text not null default 'UTC',
    created_at         timestamptz not null default now()
);

create table if not exists campaigns (
    id             uuid primary key default gen_random_uuid(),
    name           text not null,
    brief          text,
    platforms      text[] not null default '{}',
    content_format text,
    quota          int
);

create table if not exists posts (
    id               uuid primary key default gen_random_uuid(),
    creator_id       uuid not null references creators(id),
    campaign_id      uuid references campaigns(id),
    status           text not null default 'pending'
                       check (status in ('pending','approved','rejected')),
    rejection_reason text,
    created_at       timestamptz not null default now()
);

create table if not exists payments (
    id            uuid primary key default gen_random_uuid(),
    creator_id    uuid not null references creators(id),
    amount_cents  int not null,
    status        text not null default 'pending'
                    check (status in ('pending','scheduled','sent')),
    scheduled_for date,
    paid_at       timestamptz
);

-- Help articles are searched by the bot via Postgres FTS here; production
-- swaps to embeddings + pgvector behind the same tool contract.
create table if not exists help_articles (
    id    uuid primary key default gen_random_uuid(),
    slug  text unique not null,
    title text not null,
    body  text not null,
    tsv   tsvector generated always as (
              to_tsvector('english', coalesce(title,'') || ' ' || coalesce(body,''))
          ) stored
);

create index if not exists help_articles_tsv_idx on help_articles using gin (tsv);

-- Event spine ---------------------------------------------------------------

-- Written in the same transaction as the domain change. UNIQUE(dedup_key) is
-- idempotency Net 1.
create table if not exists outbox (
    id           bigserial primary key,
    event_type   text not null,
    dedup_key    text not null unique,
    payload      jsonb not null,
    created_at   timestamptz not null default now(),
    processed_at timestamptz
);

create index if not exists outbox_unprocessed_idx
    on outbox (id) where processed_at is null;

-- Composite PK is Net 2: an event+channel can never be sent twice.
create table if not exists dispatched_events (
    dedup_key     text not null,
    channel       text not null check (channel in ('inapp','email','push','sms')),
    dispatched_at timestamptz not null default now(),
    primary key (dedup_key, channel)
);

-- Inbox core ----------------------------------------------------------------

-- Denormalized last_msg_* + unread_count make the inbox a single indexed read
-- (not a per-user materialized view).
create table if not exists threads (
    id               uuid primary key default gen_random_uuid(),
    creator_id       uuid not null references creators(id),
    kind             text not null check (kind in ('system','support','brand')),
    peer_id          uuid,
    title            text,
    last_msg_at      timestamptz,
    last_msg_preview text,
    unread_count     int not null default 0,
    bot_paused_until timestamptz,
    created_at       timestamptz not null default now()
);

-- COALESCE so a NULL peer_id (system/support) still collapses to one row.
create unique index if not exists threads_creator_kind_peer_uk
    on threads (creator_id, kind, coalesce(peer_id, '00000000-0000-0000-0000-000000000000'::uuid));

create index if not exists threads_inbox_idx
    on threads (creator_id, last_msg_at desc);

-- One table, five senders; only sender_kind differs. creator_id is denormalized
-- so the Realtime trigger can target creator:<id>.
create table if not exists messages (
    id          uuid primary key default gen_random_uuid(),
    thread_id   uuid not null references threads(id) on delete cascade,
    creator_id  uuid not null references creators(id),
    sender_kind text not null check (sender_kind in ('system','bot','staff','brand','creator')),
    sender_id   uuid,
    body        text,
    rich        jsonb,
    event_type  text,
    dedup_key   text,
    created_at  timestamptz not null default now(),
    read_at     timestamptz
);

create index if not exists messages_thread_time_idx
    on messages (thread_id, created_at desc);

create unique index if not exists messages_dedup_uk
    on messages (dedup_key) where dedup_key is not null;

-- Bot turns logged for quality measurement.
create table if not exists bot_logs (
    id           uuid primary key default gen_random_uuid(),
    thread_id    uuid references threads(id),
    creator_id   uuid references creators(id),
    question     text,
    answer       text,
    tools_used   text[] not null default '{}',
    confidence   text,
    outcome      text not null,
    escalation_reason text,
    created_at   timestamptz not null default now()
);

-- One trigger keeps the thread summary fresh and fans the message out to the
-- creator's private Realtime topic.
create or replace function public.on_message_insert()
returns trigger
language plpgsql
security definer
set search_path = public, realtime
as $$
begin
    update threads
       set last_msg_at      = NEW.created_at,
           last_msg_preview = left(coalesce(NEW.body, ''), 140),
           unread_count     = unread_count + case when NEW.sender_kind = 'creator' then 0 else 1 end
     where id = NEW.thread_id;

    -- private => false so the demo works with the anon key and no auth;
    -- production sets it true with an RLS policy on realtime.messages.
    perform realtime.send(
        jsonb_build_object(
            'id',          NEW.id,
            'thread_id',   NEW.thread_id,
            'creator_id',  NEW.creator_id,
            'sender_kind', NEW.sender_kind,
            'body',        NEW.body,
            'rich',        NEW.rich,
            'event_type',  NEW.event_type,
            'created_at',  NEW.created_at
        ),
        'new_message',
        'creator:' || NEW.creator_id::text,
        false
    );

    return NEW;
end;
$$;

drop trigger if exists trg_on_message_insert on messages;
create trigger trg_on_message_insert
    after insert on messages
    for each row execute function public.on_message_insert();

-- RLS shapes the production guard (auth.uid()); the service-role server bypasses
-- it to write system/bot messages, so it only bites once Supabase Auth is wired.
alter table threads  enable row level security;
alter table messages enable row level security;

drop policy if exists threads_owner_select on threads;
create policy threads_owner_select on threads
    for select using (creator_id = auth.uid());

drop policy if exists messages_owner_select on messages;
create policy messages_owner_select on messages
    for select using (creator_id = auth.uid());
