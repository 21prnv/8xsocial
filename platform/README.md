# Creator Communication Platform — runnable prototype

A working slice of the design in `../README.md`: the event spine (outbox →
Inngest dispatcher → channels with three idempotency nets), the one-primitive
inbox (`threads` + `messages`, five senders), private-channel Realtime, and the
Haiku-4.5 support bot with a pre-AI router and a money/date safety gate.

Stack: **Next.js (App Router) + Supabase Postgres + Inngest + Anthropic + Resend**,
with **TanStack Query** driving the inbox UI.

---

## What you can see working

| Surface | How to trigger | What proves out |
|---|---|---|
| **payment.sent pipeline** | "Emit payment.sent" button | Domain update + outbox row commit together; dispatcher renders one in-app message + one email |
| **Idempotency (3 nets)** | "Emit it twice" button | Second emit is deduped at the outbox; you still see exactly one message |
| **10k-style fanout** | "End campaign" button | One SQL statement queues a `creator.dropped` per creator; dispatcher drains at the channel rate limit |
| **Support bot** | Support thread → ask a question | Router word-check → Haiku 4.5 + tools → safety gate; grounded answers post, risky ones escalate to a human in-thread |
| **Private-channel realtime** | Any new message | Pushed to `creator:<id>`; TanStack Query cache invalidated live |
| **Unified inbox** | The left column | One indexed query over denormalized thread summaries — no per-user materialized view |

---

## Prerequisites

- Node 20+ and npm
- **Docker** (for `supabase start` — a full local Postgres + Realtime stack)
- The **Supabase CLI** (`brew install supabase/tap/supabase`)
- An **Anthropic API key** (only needed to exercise the bot)

## Setup

```bash
cd platform
npm install

# 1. Start local Supabase (Postgres + Realtime + Studio). Prints your keys.
supabase start

# 2. Apply migrations + seed.
supabase db reset

# 3. Configure env. Copy the example and paste the keys `supabase start` printed
#    (API URL, anon key, service_role key).
cp .env.local.example .env.local
#    Then set ANTHROPIC_API_KEY=sk-ant-... to use the bot.
#    RESEND_API_KEY is optional — without it the email channel logs instead.
```

## Run (three terminals)

```bash
npm run dev          # 1) Next.js on http://localhost:3000
npm run inngest      # 2) Inngest dev server (drives the dispatcher)
# 3) open http://localhost:3000
```

The Inngest dev dashboard (http://localhost:8288) shows every dispatcher run,
retry, and the email throttle in action.

---

## Where the design decisions live in the code

- **Transactional outbox / fanout-in-SQL** — `supabase/migrations/0003_rpc.sql`
- **Three idempotency nets** — `emit_*` (Net 1) + `claimChannel` in
  `src/lib/inngest/functions.ts` (Net 2) + Resend `idempotencyKey` in
  `src/lib/channels/email.ts` (Net 3)
- **Per-channel rate limit** — `sendEmailThrottled` throttle in `functions.ts`
- **One primitive, five senders** — `messages.sender_kind`, `0001_init.sql`
- **Inbox = denormalized thread summary (not a matview)** — `on_message_insert`
  trigger in `0001_init.sql`
- **Private channel** — `realtime.send('creator:<id>', …)` trigger +
  `useCreatorRealtime` in `src/hooks/useInbox.ts`
- **Bot router / tools / gate** — `src/lib/bot/{router,tools,agent,prompt}.ts`

## Known prototype simplifications (production notes inline)

- `messages` is **not** partitioned here so `UNIQUE(dedup_key)` stays valid;
  production partitions by month (see comment in `0001_init.sql`).
- Realtime channel is **public** for keyless local demo; production sets
  `private => true` + an RLS policy on `realtime.messages` (commented in the migration).
- `search_help_articles` uses Postgres **FTS**; production swaps to pgvector.
- The UI reads via the **service role**; production wires Supabase Auth so the
  RLS policies (already defined) and private channels bite.
