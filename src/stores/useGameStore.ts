'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { DailyProgress } from '@/lib/games/types';
import { FALLBACK_LEAGUE_CONFIGS } from '@/lib/league-config';
import { scopeKey } from '@/lib/league-scope';

// Records are kept per league scope (the context's scopeKey, e.g. 'male' or
// 'male:IPL').
type ScopeRecord = Record<string, number>;

interface GameStore {
  statGuesserBestStreak: ScopeRecord;
  matchupBestScore: ScopeRecord;
  dailyProgress: DailyProgress | null;
  dailyStreak: number;
  lastDailyDate: string | null;
  // Chase 300 is played per league. The API holds the games; this browser
  // only remembers which league was chosen, the game in progress (or last
  // played) in each league, and the games it put on each leaderboard.
  chaseLeague: string | null;
  chaseRunIds: Record<string, string>;
  chaseSubmittedIds: Record<string, string[]>;
  setStatGuesserBestStreak: (scopeKey: string, streak: number) => void;
  setMatchupBestScore: (scopeKey: string, score: number) => void;
  setDailyProgress: (progress: DailyProgress) => void;
  clearDailyProgressIfNewDay: (today: string, scopeKey: string) => void;
  updateDailyStreak: (today: string, completed: boolean) => void;
  setChaseLeague: (league: string) => void;
  setChaseRunId: (league: string, runId: string | null) => void;
  addChaseSubmittedId: (league: string, runId: string) => void;
}

// The leaderboard looks up at most this many of a browser's own games.
const MAX_CHASE_SUBMITTED_IDS = 25;

export const useGameStore = create<GameStore>()(
  persist(
    (set, get) => ({
      statGuesserBestStreak: {},
      matchupBestScore: {},
      dailyProgress: null,
      dailyStreak: 0,
      lastDailyDate: null,
      chaseLeague: null,
      chaseRunIds: {},
      chaseSubmittedIds: {},
      setStatGuesserBestStreak: (league, streak) =>
        set((state) => ({
          statGuesserBestStreak: {
            ...state.statGuesserBestStreak,
            [league]: Math.max(state.statGuesserBestStreak[league] ?? 0, streak),
          },
        })),
      setMatchupBestScore: (league, score) =>
        set((state) => ({
          matchupBestScore: {
            ...state.matchupBestScore,
            [league]: Math.max(state.matchupBestScore[league] ?? 0, score),
          },
        })),
      setDailyProgress: (progress) => set({ dailyProgress: progress }),
      clearDailyProgressIfNewDay: (today, league) => {
        const { dailyProgress } = get();
        if (dailyProgress && (dailyProgress.date !== today || dailyProgress.league !== league)) {
          set({ dailyProgress: null });
        }
      },
      updateDailyStreak: (today, completed) => {
        if (!completed) {
          return;
        }
        const { lastDailyDate, dailyStreak } = get();
        if (lastDailyDate === today) {
          return;
        }

        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayISO = yesterday.toISOString().slice(0, 10);

        const nextStreak = lastDailyDate === yesterdayISO ? dailyStreak + 1 : 1;
        set({ dailyStreak: nextStreak, lastDailyDate: today });
      },
      setChaseLeague: (league) => set({ chaseLeague: league }),
      setChaseRunId: (league, runId) =>
        set((state) => {
          const { [league]: _previous, ...others } = state.chaseRunIds;
          return { chaseRunIds: runId ? { ...others, [league]: runId } : others };
        }),
      addChaseSubmittedId: (league, runId) =>
        set((state) => {
          const ids = state.chaseSubmittedIds[league] ?? [];
          if (ids.includes(runId)) {
            return state;
          }
          return {
            chaseSubmittedIds: {
              ...state.chaseSubmittedIds,
              [league]: [runId, ...ids].slice(0, MAX_CHASE_SUBMITTED_IDS),
            },
          };
        }),
    }),
    {
      name: 'boundary-bytes-games',
      version: 2,
      // v1 kept records per league code ('IPL'); v2 per scope ('male:IPL').
      migrate: (persisted, version) => {
        const state = persisted as Partial<GameStore>;
        if (version < 2) {
          const toScopeKey = (league: string) => {
            const gender = FALLBACK_LEAGUE_CONFIGS[league]?.gender ?? 'male';
            return scopeKey({ gender, leagues: [league] });
          };
          const rekey = (record: ScopeRecord = {}) =>
            Object.fromEntries(
              Object.entries(record)
                .filter(([, value]) => value > 0)
                .map(([league, value]) => [toScopeKey(league), value]),
            );
          state.statGuesserBestStreak = rekey(state.statGuesserBestStreak);
          state.matchupBestScore = rekey(state.matchupBestScore);
          if (state.dailyProgress) {
            state.dailyProgress = {
              ...state.dailyProgress,
              league: toScopeKey(state.dailyProgress.league),
            };
          }
        }
        return state as GameStore;
      },
    },
  ),
);

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === useGameStore.persist.getOptions().name) {
      void useGameStore.persist.rehydrate();
    }
  });
}
