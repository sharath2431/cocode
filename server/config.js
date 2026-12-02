// Reads all settings from environment variables in ONE place.
// Secrets (like the OpenRouter key) come only from the environment (.env locally,
// the Vercel dashboard online). They are never written in the code.

export function loadConfig(env = process.env) {
  return {
    openRouterKey: env.OPENROUTER_API_KEY || '',
    supabaseUrl: env.SUPABASE_URL || env.VITE_SUPABASE_URL || '',
    supabaseAnonKey: env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '',
    dailyLimit: Number(env.DAILY_LIMIT) || 30, // analyses per user per day
    rateLimitPerMinute: Number(env.RATE_LIMIT_PER_MINUTE) || 20, // analyses per IP per minute
    generalRateLimitPerMinute: Number(env.GENERAL_RATE_LIMIT_PER_MINUTE) || 120, // all API calls per IP per minute
    appUrl: env.APP_URL || 'http://localhost:5173',
    embeddingModel: env.EMBEDDING_MODEL || 'nvidia/nemotron-3.5-embed-1b:free', // free embedding model
    maxDocumentsPerUser: Number(env.MAX_DOCUMENTS_PER_USER) || 20,
  };
}

// Returns the names of required settings that are missing, so we can warn at startup.
export function missingSettings(config) {
  const required = {
    OPENROUTER_API_KEY: config.openRouterKey,
    VITE_SUPABASE_URL: config.supabaseUrl,
    VITE_SUPABASE_ANON_KEY: config.supabaseAnonKey,
  };
  return Object.entries(required)
    .filter(([, value]) => !value)
    .map(([name]) => name);
}
