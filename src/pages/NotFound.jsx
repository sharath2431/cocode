// Shown for any URL that does not exist (route path="*").
import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="flex flex-col items-center gap-4 py-24 text-center">
      <p className="text-6xl font-bold text-brand">404</p>
      <p className="text-slate-500">This page does not exist.</p>
      <Link to="/" className="btn-primary">Go home</Link>
    </div>
  );
}
