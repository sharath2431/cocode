// App = the frame of the website: the navigation bar on top + the page for the current URL.
import { Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import Home from './pages/Home';
import Login from './pages/Login';
import Analyzer from './pages/Analyzer';
import History from './pages/History';
import Dashboard from './pages/Dashboard';
import DocsQA from './pages/DocsQA';
import Agent from './pages/Agent';
import Compare from './pages/Compare';
import NotFound from './pages/NotFound';
import SetupNeeded from './pages/SetupNeeded';
import { AuthProvider } from './context/AuthContext';
import { useTheme } from './hooks/useTheme';
import { isSupabaseConfigured } from './lib/supabase';

// Pages that need a login are wrapped in <ProtectedRoute>.
const protect = (page) => (isSupabaseConfigured ? <ProtectedRoute>{page}</ProtectedRoute> : <SetupNeeded />);

export default function App() {
  const { theme, toggleTheme } = useTheme();

  return (
    <AuthProvider>
      <div className="min-h-screen bg-slate-50 text-slate-800 dark:bg-slate-950 dark:text-slate-200">
        <Navbar theme={theme} onToggleTheme={toggleTheme} />
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          {/* Client-side routing: the URL changes, but the page never fully reloads */}
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={isSupabaseConfigured ? <Login /> : <SetupNeeded />} />
            <Route path="/analyzer" element={protect(<Analyzer />)} />
            <Route path="/docs" element={protect(<DocsQA />)} />
            <Route path="/agent" element={protect(<Agent />)} />
            <Route path="/compare" element={protect(<Compare />)} />
            <Route path="/history" element={protect(<History />)} />
            <Route path="/dashboard" element={protect(<Dashboard />)} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
      </div>
    </AuthProvider>
  );
}
