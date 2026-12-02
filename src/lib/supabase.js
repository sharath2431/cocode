// The Supabase client for the browser: login (auth) and reading/deleting your history.
// The URL and "anon" key are PUBLIC values: they are safe in the browser because the
// database uses Row Level Security (each user can only reach their own rows).
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// false until the .env file is filled in. The app then shows setup instructions.
export const isSupabaseConfigured = Boolean(url && anonKey && !url.includes('your-project-id'));

export const supabase = isSupabaseConfigured ? createClient(url, anonKey) : null;
