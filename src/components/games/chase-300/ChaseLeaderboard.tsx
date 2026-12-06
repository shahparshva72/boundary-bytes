'use client';

import { useState } from 'react';
import { Badge, Spinner } from '@/components/ui';
import { useChaseLeaderboard } from '@/hooks/useChaseGame';
import {
  CHASE_PERIODS,
  type ChaseLeaderboardEntry,
  type ChasePeriod,
  formatChaseCount,
  formatChaseScore,
} from '@/lib/games/chase';
import type { League } from '@/types/league';

const periodLabels: Record<ChasePeriod, string> = {
  all: 'All time',
  week: 'This week',
  today: 'Today',
};

// rankWidth is the width of the widest rank in a list, so that every row's
// score starts in the same place however long the ranks get.
const rankWidth = (entries: ChaseLeaderboardEntry[]) =>
  `${Math.max(2, ...entries.map((entry) => formatChaseCount(entry.rank).length))}ch`;

function EntryRow({
  entry,
  mine,
  rankWidth,
}: {
  entry: ChaseLeaderboardEntry;
  mine: boolean;
  rankWidth: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <li className={`border-b border-black/20 last:border-b-0 ${mine ? 'bg-[#FFED66]/50' : ''}`}>
      <button
        type="button"
        className="flex w-full items-center gap-2 px-2 py-2 text-left hover:bg-[#FFED66]/60"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span
          className="flex-shrink-0 whitespace-nowrap text-sm font-black tabular-nums text-black"
          style={{ minWidth: rankWidth }}
        >
          {formatChaseCount(entry.rank)}
        </span>
        <span className="flex-shrink-0 text-sm sm:text-base font-black tabular-nums text-black">
          {formatChaseScore(entry)}
        </span>
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {entry.chased ? (
            <Badge variant="teal" size="sm">
              Chased
            </Badge>
          ) : null}
          {mine ? (
            <Badge variant="black" size="sm">
              Your team
            </Badge>
          ) : null}
          <span className="truncate text-xs font-bold text-black/60">
            {entry.lineup
              .slice(0, 3)
              .map((player) => player.player)
              .join(', ')}
            ...
          </span>
        </span>
        <span className="flex-shrink-0 text-xs font-black text-black" aria-hidden>
          {open ? '−' : '+'}
        </span>
      </button>
      {open ? (
        <ol className="grid grid-cols-1 gap-x-4 gap-y-1 px-2 pb-2 sm:grid-flow-col sm:grid-cols-2 sm:grid-rows-6 sm:pl-12">
          {entry.lineup.map((player) => (
            <li key={player.slot} className="flex gap-1.5 text-xs font-bold text-black">
              <span className="w-5 flex-shrink-0 text-right tabular-nums text-black/50">
                {player.slot}.
              </span>
              <span className="min-w-0">
                {player.player}{' '}
                <span className="text-black/60">
                  · {player.team} {player.season}
                </span>
              </span>
            </li>
          ))}
        </ol>
      ) : null}
    </li>
  );
}

export default function ChaseLeaderboard({ league }: { league: League }) {
  const [period, setPeriod] = useState<ChasePeriod>('all');
  const { data, isLoading, isError, myIds } = useChaseLeaderboard(league, period);

  const topIds = new Set(data?.data.map((entry) => entry.id));
  const mineOutsideTop = data?.mine.filter((entry) => !topIds.has(entry.id)) ?? [];

  return (
    <section className="w-full border-2 border-black bg-white shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-black bg-[#FF5E5B] p-2">
        <h3 className="text-sm sm:text-base font-black uppercase tracking-tight text-black">
          {league} leaderboard
          {data ? (
            <span className="ml-2 text-xs font-bold">
              {formatChaseCount(data.total)} {data.total === 1 ? 'team' : 'teams'}
            </span>
          ) : null}
        </h3>
        <div className="inline-flex border-2 border-black bg-white">
          {CHASE_PERIODS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={period === value}
              className={`border-r-2 border-black px-2 py-1 text-xs font-black uppercase last:border-r-0 ${
                period === value ? 'bg-black text-white' : 'bg-white text-black hover:bg-[#FFED66]'
              }`}
              onClick={() => setPeriod(value)}
            >
              {periodLabels[value]}
            </button>
          ))}
        </div>
      </header>

      {isLoading ? (
        <div className="p-6">
          <Spinner size="sm" />
        </div>
      ) : isError || !data ? (
        <p className="p-4 text-center text-sm font-bold text-black">
          Could not load the leaderboard.
        </p>
      ) : data.data.length === 0 ? (
        <p className="p-4 text-center text-sm font-bold text-black">
          No teams here yet. Finish a chase and submit it to be the first.
        </p>
      ) : (
        <>
          <ol>
            {data.data.map((entry) => (
              <EntryRow
                key={entry.id}
                entry={entry}
                mine={myIds.includes(entry.id)}
                rankWidth={rankWidth(data.data)}
              />
            ))}
          </ol>
          {mineOutsideTop.length > 0 ? (
            <>
              <p className="border-y-2 border-black bg-[#FFED66] px-2 py-1 text-xs font-black uppercase tracking-wide text-black">
                Your other teams
              </p>
              <ol>
                {mineOutsideTop.map((entry) => (
                  <EntryRow
                    key={entry.id}
                    entry={entry}
                    mine
                    rankWidth={rankWidth(mineOutsideTop)}
                  />
                ))}
              </ol>
            </>
          ) : null}
        </>
      )}
      <p className="border-t-2 border-black p-2 text-xs font-bold text-black/60">
        Fastest chases first, then the highest totals. Entries are anonymous: only the XI and the
        score are stored.
      </p>
    </section>
  );
}
