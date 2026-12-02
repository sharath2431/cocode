// The landing page: what Cocode is, its 4 features, and how it works.
import { Link } from 'react-router-dom';
import { BookOpen, Timer, Bug, Zap, ArrowRight, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const FEATURES = [
  { icon: BookOpen, title: 'Explain', text: 'Understand any code with a simple, step-by-step explanation.' },
  { icon: Timer, title: 'Complexity', text: 'Get the time and space complexity (Big-O) with reasoning.' },
  { icon: Bug, title: 'Find Bugs', text: 'Find bugs, edge cases and security problems, with fixes.' },
  { icon: Zap, title: 'Optimize', text: 'Get a cleaner, faster version of your code and what changed.' },
];

const STEPS = [
  'Create a free account and log in.',
  'Paste your code, or drag and drop a code file (the language is detected).',
  'Pick a free AI model and choose Beginner or Expert.',
  'Click an action, or run all 4 at once, and watch the answers appear live.',
];

export default function Home() {
  const { user } = useAuth();
  return (
    <div className="space-y-16 py-6">
      <section className="mx-auto max-w-3xl text-center">
        <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl dark:text-white">
          Understand any code with <span className="text-brand">AI</span>
        </h1>
        <p className="mt-4 text-lg text-slate-600 dark:text-slate-400">
          Cocode explains code, analyses its complexity, finds bugs and suggests optimizations – using the AI model you choose.
        </p>
        <Link to={user ? '/analyzer' : '/login'} className="btn-primary mt-8 px-6 py-3 text-base">
          {user ? 'Open the Analyzer' : 'Log in to start'} <ArrowRight size={18} />
        </Link>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <div key={title} className="card p-5">
            <Icon className="text-brand" />
            <h3 className="mt-3 font-semibold text-slate-900 dark:text-white">{title}</h3>
            <p className="mt-1 text-sm text-slate-500">{text}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-8 md:grid-cols-2">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">How it works</h2>
          <ol className="mt-4 space-y-3">
            {STEPS.map((s, i) => (
              <li key={s} className="flex gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-white">{i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="card p-5">
          <ShieldCheck className="text-emerald-500" />
          <h3 className="mt-3 font-semibold text-slate-900 dark:text-white">Secure by design</h3>
          <p className="mt-1 text-sm text-slate-500">
            The AI key stays on the server and never reaches your browser. Your history is saved to your
            account, and only you can see it. Only free models are used, with a daily limit per user.
          </p>
        </div>
      </section>
    </div>
  );
}
