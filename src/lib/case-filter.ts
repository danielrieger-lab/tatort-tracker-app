import type { MyRating } from '@/lib/types';

export const CASE_FILTERS = [
  { key: 'unsolved', label: 'Ungelöst' },
  { key: 'recent', label: 'Kürzlich gelöst' },
  { key: 'solved', label: 'Gelöst' },
] as const;

export type CaseFilter = (typeof CASE_FILTERS)[number]['key'];

/** Zeitraum für "Kürzlich gelöst" */
const RECENT_DAYS = 30;

/** Gelöst = gesehen oder bewertet; kürzlich = davon in den letzten 30 Tagen. */
export function matchesCaseFilter(filter: CaseFilter, rating: MyRating | undefined, today: string) {
  const solved = rating != null && (rating.watchCount > 0 || rating.overall != null);
  if (filter === 'unsolved') return !solved;
  if (filter === 'solved') return solved;
  return solved && rating.solvedOn != null && rating.solvedOn >= daysBefore(today, RECENT_DAYS);
}

/** "2026-12-21", 30 → "2026-11-21" (ohne Zeitzonen-Umrechnung) */
function daysBefore(isoDate: string, days: number) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}
