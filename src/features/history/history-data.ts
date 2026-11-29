import type { Repos } from '@/data/repositories/types';
import { computeSummary } from '@/features/workout/summary';

export interface HistoryItem {
  id: string;
  name: string;
  finishedAt: string;
  durationS: number;
  volumeKg: number;
  completedSets: number;
  recordCount: number;
  exerciseNames: string[];
}

export interface HistoryPage {
  items: HistoryItem[];
  hasMore: boolean;
}

export const HISTORY_PAGE_SIZE = 20;

/** Os `limit` treinos finalizados mais recentes. "Carregar mais" aumenta o limite (a lista é viva). */
export async function loadHistory(repos: Repos, limit: number): Promise<HistoryPage> {
  const workouts = await repos.workouts.listFinished({ limit: limit + 1 });
  const items: HistoryItem[] = [];
  for (const w of workouts.slice(0, limit)) {
    const summary = await computeSummary(repos, w.id);
    if (!summary || w.finishedAt === null) continue;
    items.push({
      id: w.id,
      name: summary.name || 'Treino',
      finishedAt: w.finishedAt,
      durationS: summary.durationS,
      volumeKg: summary.volumeKg,
      completedSets: summary.completedSets,
      recordCount: summary.recordCount,
      exerciseNames: summary.exercises.map((e) => e.name),
    });
  }
  return { items, hasMore: workouts.length > limit };
}

export function historyDateLabel(iso: string): string {
  const d = new Date(iso);
  const weekday = d.toLocaleDateString('pt-BR', { weekday: 'short' });
  const day = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  return `${weekday}, ${day}`;
}

export function monthLabel(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}
