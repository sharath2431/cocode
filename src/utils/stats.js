// Turns the history list into numbers for the Dashboard.
// This is a "pure function": same input -> same output, no side effects. Easy to test.
import { ANALYSIS_TYPES } from '../services/prompts';
import { languageLabel } from './languages';

const countBy = (items, getKey) =>
  items.reduce((acc, item) => {
    const key = getKey(item);
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

// Find the Big-O written under "## Time Complexity" (not just the first O(...) anywhere).
export function extractTimeComplexity(text) {
  const section = text.split(/##\s*Time Complexity/i)[1]?.split(/\n##\s/)[0] ?? '';
  const match = section.match(/O\([^)]*\)/);
  return match ? match[0].replace(/\s+/g, ' ') : null;
}

export function computeStats(history, now = new Date()) {
  const byLanguage = countBy(history, (e) => languageLabel(e.language));
  const byType = countBy(history, (e) => ANALYSIS_TYPES[e.type]?.tabLabel ?? e.type);
  const byModel = countBy(history, (e) => e.model);

  const complexities = history
    .filter((e) => e.type === 'complexity')
    .map((e) => extractTimeComplexity(e.result))
    .filter(Boolean);
  const byComplexity = countBy(complexities, (c) => c);

  // Analyses per day for the last 14 days (oldest first).
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    days.push(d);
  }
  const perDay = days.map((d) => {
    const next = d.getTime() + 24 * 60 * 60 * 1000;
    return history.filter((e) => e.timestamp >= d.getTime() && e.timestamp < next).length;
  });

  const topLanguage = Object.entries(byLanguage).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '–';

  return {
    total: history.length,
    topLanguage,
    modelsUsed: Object.keys(byModel).length,
    byLanguage,
    byType,
    byComplexity,
    trend: {
      labels: days.map((d) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })),
      values: perDay,
    },
  };
}
