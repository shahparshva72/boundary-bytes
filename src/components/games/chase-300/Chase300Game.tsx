'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ChaseLeaderboard from '@/components/games/chase-300/ChaseLeaderboard';
import ChaseLineup from '@/components/games/chase-300/ChaseLineup';
import ChaseReplay from '@/components/games/chase-300/ChaseReplay';
import ChaseScorecard from '@/components/games/chase-300/ChaseScorecard';
import ChaseSquad from '@/components/games/chase-300/ChaseSquad';
import { Badge, Button, Spinner } from '@/components/ui';
import { useLeagueContext } from '@/contexts/LeagueContext';
import { useChaseLeagues, useChaseRun } from '@/hooks/useChaseGame';
import {
  type ChaseLeague,
  type ChaseLeaguesResponse,
  type ChaseRun,
  formatChaseCount,
  formatChaseShareText,
} from '@/lib/games/chase';
import { copyToClipboard } from '@/lib/games/shareText';
import { useGameStore } from '@/stores/useGameStore';
import type { Gender } from '@/types/league';

// Development only: the Live data / Worst case switch (see chaseDevFixtures.ts).
const ChaseDataToggle =
  process.env.NODE_ENV === 'development'
    ? dynamic(() => import('@/components/games/chase-300/dev/ChaseDataToggle'), { ssr: false })
    : null;

const genderLabels: Record<Gender, string> = {
  male: "Men's leagues",
  female: "Women's leagues",
};

function LeaguePicker({
  leagues,
  value,
  onChange,
}: {
  leagues: ChaseLeague[];
  value: string;
  onChange: (league: string) => void;
}) {
  return (
    <label className="flex w-full min-w-0 flex-col gap-1 text-xs sm:w-auto sm:flex-row sm:items-center sm:gap-2 sm:text-sm font-black uppercase tracking-wide text-black">
      League
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full min-w-0 border-2 border-black bg-white px-2 py-1.5 text-xs sm:w-auto sm:text-sm font-bold normal-case text-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]"
      >
        {(['male', 'female'] as const).map((gender) => {
          const ofGender = leagues.filter((league) => league.gender === gender);
          return ofGender.length > 0 ? (
            <optgroup key={gender} label={genderLabels[gender]}>
              {ofGender.map((league) => (
                <option key={league.code} value={league.code}>
                  {league.name}
                </option>
              ))}
            </optgroup>
          ) : null;
        })}
      </select>
    </label>
  );
}

function Result({
  run,
  animate,
  game,
}: {
  run: ChaseRun;
  animate: boolean;
  game: ReturnType<typeof useChaseRun>;
}) {
  const [replayDone, setReplayDone] = useState(!animate);
  const [shareLabel, setShareLabel] = useState('Share result');
  const onDone = useCallback(() => setReplayDone(true), []);
  const result = run.result;
  if (!result) {
    return null;
  }

  const handleShare = async () => {
    const copied = await copyToClipboard(formatChaseShareText(run.league, run));
    setShareLabel(copied ? 'Copied!' : 'Copy failed');
    setTimeout(() => setShareLabel('Share result'), 2000);
  };

  return (
    <div className="flex w-full flex-col gap-3 sm:gap-4">
      <ChaseReplay result={result} animate={animate} onDone={onDone} />
      {replayDone ? (
        <>
          {result.scoringPenaltyPct > 0 ? (
            <p className="border-2 border-black bg-white p-2 text-xs sm:text-sm font-bold text-black">
              Only {result.bowlers} of your XI were bowlers: being{' '}
              {run.bowlersRequired - result.bowlers} short cost every batter{' '}
              {result.scoringPenaltyPct}% of their scoring.
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            {run.submitted ? (
              <Badge variant="black" size="lg">
                On the leaderboard{run.rank ? ` · #${formatChaseCount(run.rank)}` : ''}
              </Badge>
            ) : (
              <Button
                type="button"
                variant="secondary"
                isLoading={game.submit.isPending}
                onClick={() => game.submit.mutate()}
              >
                Submit to leaderboard
              </Button>
            )}
            <Button type="button" variant="ghost" onClick={handleShare}>
              {shareLabel}
            </Button>
            <Button
              type="button"
              variant="primary"
              isLoading={game.start.isPending}
              onClick={() => game.start.mutate()}
            >
              Play again
            </Button>
          </div>
          {run.submitted ? null : (
            <p className="text-xs font-bold text-black/60">
              Submitting is anonymous: only this XI and its score go on the board.
            </p>
          )}
          <div className="grid w-full grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <ChaseLineup
              lineup={run.lineup}
              bowlers={run.bowlers}
              bowlersRequired={run.bowlersRequired}
              linkPlayers
            />
            <ChaseScorecard result={result} />
          </div>
        </>
      ) : null}
    </div>
  );
}

function Draft({ run, game }: { run: ChaseRun; game: ReturnType<typeof useChaseRun> }) {
  const pickedPlayers = useMemo(
    () => new Set(run.lineup.flatMap((slot) => (slot.player ? [slot.player.player] : []))),
    [run.lineup],
  );
  const busy = game.pick.isPending || game.reroll.isPending || game.start.isPending;

  const handleStartOver = () => {
    if (run.picksMade === 0 || window.confirm('Start over? This draft will be lost.')) {
      game.start.mutate();
    }
  };

  return (
    <div className="flex w-full flex-col gap-3 sm:gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="yellow">
          Pick {run.picksMade + 1} of {run.lineup.length}
        </Badge>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={busy || run.rerollsLeft === 0}
          onClick={() => game.reroll.mutate()}
        >
          Re-roll squad ({run.rerollsLeft} left)
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="ml-auto"
          disabled={busy}
          onClick={handleStartOver}
        >
          Start over
        </Button>
      </div>
      <div className="grid w-full grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="order-2 lg:order-1">
          <ChaseLineup
            lineup={run.lineup}
            bowlers={run.bowlers}
            bowlersRequired={run.bowlersRequired}
          />
        </div>
        <div className="order-1 lg:order-2">
          {run.offer ? (
            <ChaseSquad
              offer={run.offer}
              pickedPlayers={pickedPlayers}
              disabled={busy}
              onPick={(player, slot) => game.pick.mutate({ player, slot })}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

// LeagueGame is the game in one league. It is keyed by league, so switching
// league starts from that league's own stored game.
function LeagueGame({ league, rules }: { league: ChaseLeague; rules: ChaseLeaguesResponse }) {
  const game = useChaseRun(league.code);
  // The run whose chase was played in this visit: only that one is replayed
  // over by over. A finished game that is reopened shows its result.
  const [watchedRunId, setWatchedRunId] = useState<string | null>(null);
  const { run } = game;

  if (run?.status === 'drafting' && watchedRunId !== run.id) {
    setWatchedRunId(run.id);
  }

  let body;
  if (game.isLoadingRun) {
    body = (
      <div className="flex flex-col items-center gap-3 py-8">
        <Spinner size="lg" />
        <p className="text-sm font-bold text-black">Loading your game...</p>
      </div>
    );
  } else if (run?.status === 'finished') {
    body = <Result key={run.id} run={run} animate={watchedRunId === run.id} game={game} />;
  } else if (run) {
    body = <Draft run={run} game={game} />;
  } else if (game.loadError) {
    body = (
      <div className="flex w-full flex-col items-center gap-3 border-2 border-black bg-white p-4 sm:p-6 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
        <h2 className="text-center text-xl sm:text-2xl font-black uppercase tracking-tight text-black">
          Could not load your saved game
        </h2>
        <p className="text-sm sm:text-base font-bold text-black">
          It is still saved. Check your connection and try again.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button type="button" variant="primary" onClick={() => game.retryLoad()}>
            Retry
          </Button>
          <Button
            type="button"
            variant="ghost"
            isLoading={game.start.isPending}
            onClick={() => {
              if (window.confirm('Start a new game? Your saved game will be left behind.')) {
                game.start.mutate();
              }
            }}
          >
            Start a new game
          </Button>
        </div>
      </div>
    );
  } else {
    body = (
      <div className="flex w-full flex-col items-center gap-3 border-2 border-black bg-white p-4 sm:p-6 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
        <h2 className="text-center text-xl sm:text-2xl font-black uppercase tracking-tight text-black">
          Can your XI chase {rules.target}?
        </h2>
        <ol className="flex max-w-xl list-decimal flex-col gap-1.5 pl-5 text-sm sm:text-base font-bold text-black">
          <li>
            The wheel lands on one of {league.squads} {league.code} squads, from{' '}
            {league.firstSeason} to {league.lastSeason}. Take one player.
          </li>
          <li>He can only bat where he batted for that team that season. No undos.</li>
          <li>
            Pick {rules.bowlersRequired} bowlers among your eleven: every one you are short costs
            the whole side runs. All-rounders and part-time bowlers count.
          </li>
          <li>
            Eleven picks, then 20 overs to chase {rules.target}. No {league.code} side has ever made
            it.
          </li>
        </ol>
        <Button
          type="button"
          size="lg"
          variant="primary"
          isLoading={game.start.isPending}
          onClick={() => game.start.mutate()}
        >
          Spin the first squad
        </Button>
      </div>
    );
  }

  // A move can fail far down a long squad: bring its error into view.
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (game.moveError) {
      errorRef.current?.scrollIntoView({ block: 'center' });
    }
  }, [game.moveError]);

  return (
    <>
      {game.moveError ? (
        <p
          ref={errorRef}
          role="alert"
          className="w-full border-2 border-black bg-[#FF5E5B] p-2 text-sm font-bold text-black"
        >
          {game.moveError.message}
        </p>
      ) : null}
      {body}
      <ChaseLeaderboard league={league.code} />
    </>
  );
}

export default function Chase300Game() {
  return (
    <>
      <Chase300 />
      {ChaseDataToggle ? <ChaseDataToggle /> : null}
    </>
  );
}

function Chase300() {
  const { singleLeague, scope } = useLeagueContext();
  const { data: rules, isLoading, isError, refetch } = useChaseLeagues();
  const storedLeague = useGameStore((s) => s.chaseLeague);
  const setStoredLeague = useGameStore((s) => s.setChaseLeague);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center gap-3 py-8">
        <Spinner size="lg" />
        <p className="text-sm font-bold text-black">Loading leagues...</p>
      </div>
    );
  }
  if (rules && rules.data.length === 0) {
    return (
      <p className="py-4 text-center font-bold text-black">
        Chase 300 isn&apos;t available for any league right now.
      </p>
    );
  }
  if (isError || !rules) {
    return (
      <div className="flex flex-col items-center gap-3 py-4">
        <p className="text-center font-bold text-black">Could not load Chase 300. Try again.</p>
        <Button type="button" variant="primary" onClick={() => void refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  // The league chosen here before, else the one league the site is scoped
  // to, else the first league of the site's gender.
  const league =
    rules.data.find((item) => item.code === storedLeague) ??
    rules.data.find((item) => item.code === singleLeague) ??
    rules.data.find((item) => item.gender === scope.gender) ??
    rules.data[0];

  return (
    <div className="flex w-full max-w-5xl flex-col items-center gap-3 sm:gap-4">
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <Badge variant="black" className="text-xs sm:text-sm font-black uppercase">
          Chase {rules.target}
        </Badge>
        <LeaguePicker leagues={rules.data} value={league.code} onChange={setStoredLeague} />
      </div>
      <LeagueGame key={league.code} league={league} rules={rules} />
    </div>
  );
}
