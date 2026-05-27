import { NextRequest, NextResponse } from "next/server";
import { fanoutCampaignDropped } from "@/lib/events/emit";

export const runtime = "nodejs";

// Demo trigger: end a campaign — fans out one creator.dropped per creator in a
// single SQL statement; the dispatcher drains at each channel's rate limit.
export async function POST(req: NextRequest) {
  const { campaignId } = await req.json();
  if (!campaignId) return NextResponse.json({ error: "campaignId required" }, { status: 400 });
  const queued = await fanoutCampaignDropped(campaignId);
  return NextResponse.json({ ok: true, queued });
}
