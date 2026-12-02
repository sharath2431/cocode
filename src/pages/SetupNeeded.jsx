// Shown when the .env file is not filled in yet.
import { Settings } from 'lucide-react';

export default function SetupNeeded() {
  return (
    <div className="mx-auto max-w-xl py-12">
      <div className="card p-6">
        <Settings className="text-brand" />
        <h1 className="mt-3 text-xl font-bold text-slate-900 dark:text-white">Setup needed</h1>
        <p className="mt-2 text-sm text-slate-500">Cocode needs a Supabase project for login and history.</p>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm">
          <li>Copy <code>.env.example</code> to a new file called <code>.env</code>.</li>
          <li>Fill in <code>VITE_SUPABASE_URL</code>, <code>VITE_SUPABASE_ANON_KEY</code> and <code>OPENROUTER_API_KEY</code>.</li>
          <li>Run the files in <code>supabase/migrations/</code> (in number order) in the Supabase SQL Editor.</li>
          <li>Stop the app (Ctrl + C) and start it again with <code>npm run dev</code>.</li>
        </ol>
        <p className="mt-4 text-sm text-slate-500">Step-by-step instructions are in README.md.</p>
      </div>
    </div>
  );
}
