import { NextRequest, NextResponse } from "next/server";
import { emitPaymentSent } from "@/lib/events/emit";

export const runtime = "nodejs";

// Demo trigger: pay this creator (transactional outbox emit). Call it twice —
// the unique dedup_key still yields exactly one message + one email.
export async function POST(req: NextRequest) {
  const { paymentId } = await req.json();
  if (!paymentId) return NextResponse.json({ error: "paymentId required" }, { status: 400 });
  await emitPaymentSent(paymentId);
  return NextResponse.json({ ok: true });
}
