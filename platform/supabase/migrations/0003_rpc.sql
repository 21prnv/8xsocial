-- App RPCs. These run in SQL functions so the domain change and the outbox row
-- commit together (transactional outbox), and UNIQUE(dedup_key) makes emits
-- idempotent under retries (Net 1).

create or replace function emit_event(
    p_event_type text,
    p_dedup_key  text,
    p_payload    jsonb
) returns void
language sql
as $$
    insert into outbox (event_type, dedup_key, payload)
    values (p_event_type, p_dedup_key, p_payload)
    on conflict (dedup_key) do nothing;
$$;

-- Mark the payment sent and queue payment.sent in one transaction.
create or replace function emit_payment_sent(p_payment_id uuid)
returns void
language plpgsql
as $$
declare
    v_payment payments%rowtype;
begin
    update payments
       set status = 'sent', paid_at = now()
     where id = p_payment_id
    returning * into v_payment;

    if not found then
        raise exception 'payment % not found', p_payment_id;
    end if;

    insert into outbox (event_type, dedup_key, payload)
    values (
        'payment.sent',
        'payment.sent:' || p_payment_id::text,
        jsonb_build_object(
            'payment_id',   v_payment.id,
            'creator_id',   v_payment.creator_id,
            'amount_cents', v_payment.amount_cents
        )
    )
    on conflict (dedup_key) do nothing;
end;
$$;

-- Fan out in SQL: one INSERT ... SELECT queues a row per creator. The burst
-- lands in the outbox, not on the network. Returns rows queued.
create or replace function fanout_campaign_dropped(p_campaign_id uuid)
returns int
language plpgsql
as $$
declare
    v_count int;
    v_name  text;
begin
    select name into v_name from campaigns where id = p_campaign_id;

    insert into outbox (event_type, dedup_key, payload)
    select
        'creator.dropped',
        'creator.dropped:' || p_campaign_id::text || ':' || c.creator_id::text,
        jsonb_build_object(
            'creator_id',    c.creator_id,
            'campaign_id',   p_campaign_id,
            'campaign_name', v_name
        )
    from (
        select distinct creator_id from posts where campaign_id = p_campaign_id
    ) c
    on conflict (dedup_key) do nothing;

    get diagnostics v_count = row_count;
    return v_count;
end;
$$;

-- Find or create the single thread for (creator, kind, peer).
create or replace function ensure_thread(
    p_creator_id uuid,
    p_kind       text,
    p_peer_id    uuid default null
) returns uuid
language plpgsql
as $$
declare
    v_id uuid;
begin
    select id into v_id
      from threads
     where creator_id = p_creator_id
       and kind = p_kind
       and coalesce(peer_id, '00000000-0000-0000-0000-000000000000'::uuid)
         = coalesce(p_peer_id, '00000000-0000-0000-0000-000000000000'::uuid);

    if v_id is null then
        insert into threads (creator_id, kind, peer_id)
        values (p_creator_id, p_kind, p_peer_id)
        returning id into v_id;
    end if;

    return v_id;
end;
$$;

create or replace function mark_thread_read(p_thread_id uuid)
returns void
language sql
as $$
    update messages set read_at = now()
      where thread_id = p_thread_id and read_at is null;
    update threads set unread_count = 0 where id = p_thread_id;
$$;
