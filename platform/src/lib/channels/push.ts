// Push stub (FCM/APNs in production).
export async function sendPush(opts: {
  creatorId: string;
  title: string;
  body: string;
  idempotencyKey: string;
}): Promise<{ mocked: boolean }> {
  console.log(
    `[push:mock] creator=${opts.creatorId} title="${opts.title}" key=${opts.idempotencyKey}`,
  );
  return { mocked: true };
}
