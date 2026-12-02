// The bar at the top of every page: logo, links, user + log out, theme button, and a phone menu.
import { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { Code2, Moon, Sun, Menu, X, LogOut, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const LINKS = [
  { to: '/analyzer', label: 'Analyzer' },
  { to: '/docs', label: 'Docs Q&A' },
  { to: '/agent', label: 'Agent' },
  { to: '/compare', label: 'Compare' },
  { to: '/history', label: 'History' },
  { to: '/dashboard', label: 'Dashboard' },
];

export default function Navbar({ theme, onToggleTheme }) {
  const [open, setOpen] = useState(false); // is the phone menu open?
  const { user, signOut } = useAuth();

  // NavLink gives us isActive, so the current page's link is highlighted.
  const linkClass = ({ isActive }) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition ${
      isActive
        ? 'bg-brand/10 text-brand'
        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
    }`;

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/80 backdrop-blur dark:border-slate-800 dark:bg-slate-950/80">
      <nav className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-white">
            <Code2 size={18} />
          </span>
          Cocode
        </Link>

        <div className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} className={linkClass}>
              {l.label}
            </NavLink>
          ))}
        </div>

        <div className="flex items-center gap-1">
          {user ? (
            <>
              <span className="hidden max-w-[180px] truncate text-xs text-slate-500 lg:inline">{user.email}</span>
              <button
                onClick={signOut}
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Log out"
                title="Log out"
              >
                <LogOut size={18} />
              </button>
            </>
          ) : (
            <NavLink to="/login" className={linkClass}>
              <span className="flex items-center gap-1">
                <LogIn size={16} /> Log in
              </span>
            </NavLink>
          )}
          <button
            onClick={onToggleTheme}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            onClick={() => setOpen((o) => !o)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label="Open menu"
            aria-expanded={open}
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </nav>

      {open && (
        <div className="flex flex-col gap-1 border-t border-slate-200 px-4 py-2 md:hidden dark:border-slate-800">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} className={linkClass} onClick={() => setOpen(false)}>
              {l.label}
            </NavLink>
          ))}
        </div>
      )}
    </header>
  );
}
