// Server secrets are read lazily so the client bundle never needs them.
export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL!,
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  demoCreatorId: process.env.NEXT_PUBLIC_DEMO_CREATOR_ID!,
};

export function serverEnv() {
  return {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL!,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
    anthropicApiKey: process.env.ANTHROPIC_API_KEY!,
    botModel: process.env.BOT_MODEL || "claude-haiku-4-5",
    resendApiKey: process.env.RESEND_API_KEY || "",
    emailFrom: process.env.EMAIL_FROM || "Creator Platform <onboarding@resend.dev>",
  };
}
