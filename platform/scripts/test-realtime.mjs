// Verifies the private-channel Realtime path the same way the browser does:
// subscribe to creator:<id> with the publishable (anon) key, then insert a
// message with the secret key and confirm the broadcast arrives.
import { createClient } from "@supabase/supabase-js";

const URL = "http://127.0.0.1:54321";
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SECRET = process.env.SUPABASE_SERVICE_ROLE_KEY;
const CREATOR = "00000000-0000-0000-0000-000000000001";
const SUPPORT_THREAD = "00000000-0000-0000-0000-0000000000f2";

const sub = createClient(URL, ANON, { realtime: { params: { eventsPerSecond: 10 } } });
const writer = createClient(URL, SECRET, { auth: { persistSession: false } });

let got = false;
const channel = sub
  .channel(`creator:${CREATOR}`)
  .on("broadcast", { event: "new_message" }, (msg) => {
    got = true;
    console.log("✅ RECEIVED broadcast on creator:<id> →", JSON.stringify(msg.payload?.body));
  });

channel.subscribe(async (status) => {
  console.log("channel status:", status);
  if (status === "SUBSCRIBED") {
    setTimeout(async () => {
      console.log("inserting a test message…");
      const { error } = await writer.from("messages").insert({
        thread_id: SUPPORT_THREAD,
        creator_id: CREATOR,
        sender_kind: "staff",
        body: "Realtime smoke test " + new Date().toISOString(),
      });
      if (error) console.error("insert error:", error.message);
    }, 800);
  }
});

setTimeout(() => {
  console.log(got ? "RESULT: realtime OK" : "RESULT: NO broadcast received");
  process.exit(got ? 0 : 1);
}, 6000);
