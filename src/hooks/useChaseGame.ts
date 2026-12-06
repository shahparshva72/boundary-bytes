'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import {
  ChaseApiError,
  type ChasePeriod,
  type ChaseRun,
  createChaseRun,
  fetchChaseLeaderboard,
  fetchChaseLeagues,
  fetchChaseRun,
  pickChasePlayer,
  rerollChaseSquad,
  submitChaseRun,
} from '@/lib/games/chase';
import { useGameStore } from '@/stores/useGameStore';
import type { League } from '@/types/league';

const EMPTY_IDS: string[] = [];

export const useChaseLeagues = () =>
  useQuery({
    queryKey: ['chaseLeagues'],
    queryFn: fetchChaseLeagues,
    staleTime: 30 * 60 * 1000,
  });

export const useChaseLeaderboard = (league: League, period: ChasePeriod) => {
  const myIds = useGameStore((s) => s.chaseSubmittedIds[league] ?? EMPTY_IDS);

  const query = useQuery({
    queryKey: ['chaseLeaderboard', league, period, myIds],
    queryFn: () => fetchChaseLeaderboard(league, period, myIds),
    staleTime: 30 * 1000,
  });

  return { ...query, myIds };
};

// useChaseRun is the game in one league: the stored run, if any, and the
// moves. Every move is made by the API, which answers with the new state.
export function useChaseRun(league: League) {
  const queryClient = useQueryClient();
  const runId = useGameStore((s) => s.chaseRunIds[league]);
  const setRunId = useGameStore((s) => s.setChaseRunId);
  const addSubmittedId = useGameStore((s) => s.addChaseSubmittedId);

  const runQuery = useQuery({
    queryKey: ['chaseRun', runId],
    queryFn: () => fetchChaseRun(runId),
    enabled: !!runId,
    staleTime: Infinity,
    retry: false,
  });

  // Games that were never submitted are cleared after two days: forget one
  // the API no longer has.
  const runIsGone = runQuery.error instanceof ChaseApiError && runQuery.error.status === 404;
  useEffect(() => {
    if (runIsGone) {
      setRunId(league, null);
    }
  }, [runIsGone, league, setRunId]);

  const apply = (run: ChaseRun) => queryClient.setQueryData(['chaseRun', run.id], run);

  // The error of the latest move, cleared by the next one.
  const [moveError, setMoveError] = useState<Error | null>(null);
  const clearMoveError = () => setMoveError(null);
  const onMoveError = (error: Error) => {
    setMoveError(error);
    // A conflict means the game moved on elsewhere (another tab): reload it.
    if (error instanceof ChaseApiError && error.status === 409) {
      void runQuery.refetch();
    }
  };

  const start = useMutation({
    mutationFn: () => createChaseRun(league),
    onMutate: clearMoveError,
    onError: setMoveError,
    onSuccess: (run) => {
      apply(run);
      setRunId(league, run.id);
    },
  });

  const pick = useMutation({
    mutationFn: ({ player, slot }: { player: string; slot: number }) =>
      pickChasePlayer(runId, player, slot, runQuery.data?.offer?.spin),
    onMutate: clearMoveError,
    onSuccess: apply,
    onError: onMoveError,
  });

  const reroll = useMutation({
    mutationFn: () => rerollChaseSquad(runId, runQuery.data?.offer?.spin),
    onMutate: clearMoveError,
    onSuccess: apply,
    onError: onMoveError,
  });

  const submit = useMutation({
    mutationFn: () => submitChaseRun(runId),
    onMutate: clearMoveError,
    onSuccess: (run) => {
      apply(run);
      addSubmittedId(league, run.id);
      void queryClient.invalidateQueries({ queryKey: ['chaseLeaderboard', league] });
    },
    onError: onMoveError,
  });

  return {
    run: runId ? (runQuery.data ?? null) : null,
    isLoadingRun: !!runId && (runQuery.isLoading || (runQuery.isFetching && !runQuery.data)),
    loadError: runQuery.error && !runIsGone ? runQuery.error : null,
    retryLoad: () => void runQuery.refetch(),
    moveError,
    start,
    pick,
    reroll,
    submit,
  };
}
