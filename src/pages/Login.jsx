// Log in or create an account (email + password, handled by Supabase Auth).
import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, UserPlus, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { user, signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const goTo = location.state?.from || '/analyzer'; // the page the user wanted before login

  const [mode, setMode] = useState('login'); // 'login' | 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null); // { kind: 'error' | 'info', text }

  if (user) return <Navigate to={goTo} replace />;

  const handleSubmit = async (e) => {
    e.preventDefault(); // stop the browser from reloading the page
    setBusy(true);
    setMessage(null);
    if (mode === 'login') {
      const { error } = await signIn(email, password);
      if (error) setMessage({ kind: 'error', text: error.message });
      else navigate(goTo, { replace: true });
    } else {
      const { data, error } = await signUp(email, password);
      if (error) setMessage({ kind: 'error', text: error.message });
      else if (!data.session) {
        // Supabase sends a confirmation email first.
        setMessage({ kind: 'info', text: 'Account created! Check your email and click the confirmation link, then log in.' });
        setMode('login');
      }
    }
    setBusy(false);
  };

  return (
    <div className="mx-auto max-w-sm py-12">
      <div className="card p-6">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          {mode === 'login' ? 'Log in to Cocode' : 'Create an account'}
        </h1>
        <p className="mt-1 text-sm text-slate-500">Your history is saved to your account.</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="email" className="label">Email</label>
            <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
          </div>
          <div>
            <label htmlFor="password" className="label">Password</label>
            <input
              id="password"
              type="password"
              required
              minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input"
            />
          </div>

          {message && (
            <p role="alert" className={`rounded-lg p-3 text-sm ${message.kind === 'error' ? 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'}`}>
              {message.text}
            </p>
          )}

          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? <Loader2 size={16} className="animate-spin" /> : mode === 'login' ? <LogIn size={16} /> : <UserPlus size={16} />}
            {mode === 'login' ? 'Log in' : 'Sign up'}
          </button>
        </form>

        <button
          onClick={() => {
            setMode(mode === 'login' ? 'signup' : 'login');
            setMessage(null);
          }}
          className="mt-4 w-full text-center text-sm text-brand hover:underline"
        >
          {mode === 'login' ? 'No account yet? Sign up' : 'Already have an account? Log in'}
        </button>
      </div>
    </div>
  );
}
