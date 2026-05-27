-- Demo seed. Creator id matches NEXT_PUBLIC_DEMO_CREATOR_ID.
insert into creators (id, handle, email, locale, timezone, notification_prefs)
values
  ('00000000-0000-0000-0000-000000000001', 'mia.creates', 'mia@example.com', 'en', 'America/New_York',
   '{"quiet_hours": {"start": "22:00", "end": "07:00"}}'::jsonb),
  ('00000000-0000-0000-0000-0000000000b1', 'glow-cosmetics', 'brand@example.com', 'en', 'UTC', '{}'::jsonb)
on conflict (id) do nothing;

-- A campaign the creator is on.
insert into campaigns (id, name, brief, platforms, content_format, quota)
values
  ('00000000-0000-0000-0000-0000000000c1', 'Glow Summer Launch',
   'Short-form UGC showcasing the Glow summer serum. Authentic, daylight, no hard sell.',
   array['TikTok','Instagram Reels'], '9:16 video, 15-30s', 4)
on conflict (id) do nothing;

-- Posts: one approved, one rejected (the bot can explain the rejection).
insert into posts (id, creator_id, campaign_id, status, rejection_reason, created_at)
values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000c1', 'approved', null, now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000c1', 'rejected',
   'Audio contains a copyrighted track. Re-upload with the licensed sound from the brief.',
   now() - interval '1 day')
on conflict (id) do nothing;

-- A scheduled payment (the bot can answer "when do I get paid?").
insert into payments (id, creator_id, amount_cents, status, scheduled_for)
values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-000000000001',
   24000, 'scheduled', (current_date + interval '5 days')::date)
on conflict (id) do nothing;

-- Help articles (the bot's static knowledge base).
insert into help_articles (slug, title, body) values
  ('payment-schedule', 'How payments work',
   'Creators are paid per approved video. Payments are batched and sent on a NET-15 schedule: 15 days after a video is approved. Once a payment is sent you receive an in-app message and an email. You can check pending and scheduled payments on your dashboard.'),
  ('warmup-rules', 'Account warmup rules',
   'New creator accounts go through a 7-day warmup before posting paid campaign content. During warmup, post 1-2 organic videos per day to build trust with the platform algorithm. Your warmup day is shown on your dashboard. Skipping warmup can get posts flagged.'),
  ('spark-codes', 'What is a Spark Code?',
   'A Spark Code (TikTok) authorizes the brand to boost your organic post as an ad while keeping it on your profile. Generate it in TikTok settings under Post > Ad Settings, then paste it into the campaign. It does not give the brand access to your account.'),
  ('rejections', 'Why videos get rejected',
   'Common rejection reasons: copyrighted audio, missing required hashtags or disclosures, wrong aspect ratio, or off-brief content. The exact reason is always attached to the rejection notice. Fix the issue and re-upload; there is no penalty for a re-upload.')
on conflict (slug) do nothing;

-- Seed threads so the inbox is not empty on first load.
insert into threads (id, creator_id, kind, peer_id, title, last_msg_at, last_msg_preview, created_at)
values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000000001',
   'system', null, 'Notifications', now() - interval '2 days', 'Welcome to your new inbox.', now() - interval '5 days'),
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-000000000001',
   'support', null, '8x Support', now() - interval '4 hours', 'Ask us anything.', now() - interval '5 days'),
  ('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-000000000001',
   'brand', '00000000-0000-0000-0000-0000000000b1', 'Glow Cosmetics', now() - interval '1 hour', 'Loved the latest cut!', now() - interval '5 days')
on conflict (id) do nothing;

-- A couple of starter messages (insert directly; trigger will refresh summaries).
insert into messages (thread_id, creator_id, sender_kind, body, created_at) values
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-000000000001',
   'staff', 'Hi! This is 8x support. The bot will try to help first — a human steps in when needed.', now() - interval '4 hours'),
  ('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-000000000001',
   'brand', 'Loved the latest cut! Can you do one more in daylight?', now() - interval '1 hour')
on conflict do nothing;
