// Charts and numbers about your past analyses, made with Chart.js.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { BarChart3, Loader2 } from 'lucide-react';
import { loadAllHistory } from '../utils/history';
import { computeStats } from '../utils/stats';

// Chart.js only includes the parts we register (keeps the app small). Done once.
ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, PointElement, LineElement, Tooltip, Legend);

const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#8b5cf6', '#ec4899', '#84cc16'];

const toChartData = (counts, label) => ({
  labels: Object.keys(counts),
  datasets: [{ label, data: Object.values(counts), backgroundColor: COLORS, borderRadius: 6, maxBarThickness: 60 }],
});

const barOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
};

function ChartCard({ title, children }) {
  return (
    <div className="card p-5">
      <h3 className="mb-4 text-sm font-semibold text-slate-700 dark:text-slate-300">{title}</h3>
      <div className="h-64">{children}</div>
    </div>
  );
}

const Empty = ({ text }) => <div className="grid h-full place-items-center text-sm text-slate-400">{text}</div>;

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  // Load the history from the database and compute the numbers once.
  useEffect(() => {
    loadAllHistory()
      .then((history) => setStats(computeStats(history)))
      .catch((err) => setError(err.message));
  }, []);

  if (error) return <p role="alert" className="py-24 text-center text-red-600">Could not load data: {error}</p>;
  if (!stats) {
    return (
      <div className="grid place-items-center py-24 text-slate-400">
        <Loader2 className="animate-spin" />
      </div>
    );
  }

  if (stats.total === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-center text-slate-400">
        <BarChart3 size={40} />
        <p>No data yet.</p>
        <Link to="/analyzer" className="btn-primary">Analyse some code</Link>
      </div>
    );
  }

  const cards = [
    { label: 'Total analyses', value: stats.total },
    { label: 'Top language', value: stats.topLanguage },
    { label: 'Models used', value: stats.modelsUsed },
    { label: 'Bug reports', value: stats.byType['Bug Report'] ?? 0 },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Dashboard</h1>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="card p-5">
            <p className="text-xs uppercase tracking-wide text-slate-500">{c.label}</p>
            <p className="mt-1 truncate text-2xl font-bold text-slate-900 dark:text-white">{c.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <ChartCard title="Analyses by language">
          <Bar data={toChartData(stats.byLanguage, 'Analyses')} options={barOptions} />
        </ChartCard>
        <ChartCard title="Analyses by type">
          <Doughnut data={toChartData(stats.byType, 'Analyses')} options={{ responsive: true, maintainAspectRatio: false }} />
        </ChartCard>
        <ChartCard title="Time complexity found">
          {Object.keys(stats.byComplexity).length ? (
            <Bar data={toChartData(stats.byComplexity, 'Results')} options={barOptions} />
          ) : (
            <Empty text="Run a complexity analysis to see this chart." />
          )}
        </ChartCard>
        <ChartCard title="Activity (last 14 days)">
          <Line
            data={{
              labels: stats.trend.labels,
              datasets: [{ label: 'Analyses', data: stats.trend.values, borderColor: '#6366f1', backgroundColor: '#6366f1', tension: 0 }],
            }}
            options={barOptions}
          />
        </ChartCard>
      </div>
    </div>
  );
}
