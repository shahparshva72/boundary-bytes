'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui';
import { type ChaseResult, chaseQuip, chaseStatQuip, chaseVerdict } from '@/lib/games/chase';

const OVER_INTERVAL_MS = 650;

interface ChaseReplayProps {
  result: ChaseResult;
  // Play the chase over by over; otherwise show the finished innings.
  animate: boolean;
  onDone?: () => void;
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const ballStyles: Record<string, string> = {
  W: 'bg-[#FF5E5B] text-black',
  '4': 'bg-[#4ECDC4] text-black',
  '6': 'bg-[#FFC700] text-black',
  wd: 'bg-white text-black/60',
};

const isLegalBall = (ball: string) => ball !== 'wd';

export default function ChaseReplay({ result, animate, onDone }: ChaseReplayProps) {
  const totalOvers = result.overLog.length;
  const [shownOvers, setShownOvers] = useState(() =>
    animate && !prefersReducedMotion() ? 0 : totalOvers,
  );
  const done = shownOvers >= totalOvers;

  useEffect(() => {
    if (done) {
      onDone?.();
      return;
    }
    const timer = setTimeout(() => setShownOvers((overs) => overs + 1), OVER_INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [done, shownOvers, onDone]);

  const current = shownOvers > 0 ? result.overLog[shownOvers - 1] : null;
  const runs = current?.score ?? 0;
  const wickets = current?.out ?? 0;
  const balls = result.overLog
    .slice(0, shownOvers)
    .reduce((count, over) => count + over.balls.filter(isLegalBall).length, 0);
  const ballsLeft = 120 - balls;
  const needed = Math.max(0, result.target - runs);
  const progress = Math.min(100, (runs / result.target) * 100);

  let status = `Need ${needed} from ${ballsLeft} ${ballsLeft === 1 ? 'ball' : 'balls'}`;
  if (shownOvers === 0) {
    status = `${result.target} to win from 120 balls`;
  } else if (done) {
    status = chaseVerdict(result);
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <div
        className={`border-2 border-black p-3 sm:p-4 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] ${
          done ? (result.chased ? 'bg-[#4ECDC4]' : 'bg-[#FF5E5B]') : 'bg-[#FFED66]'
        }`}
      >
        <div className="flex flex-wrap items-end justify-between gap-2">
          <p
            className="text-4xl sm:text-5xl font-black tabular-nums leading-none text-black"
            aria-live="polite"
          >
            {runs}/{wickets}
          </p>
          <p className="text-sm sm:text-base font-black uppercase tracking-wide text-black">
            {Math.floor(balls / 6)}.{balls % 6} overs
          </p>
        </div>
        <div
          className="mt-3 h-3 w-full border-2 border-black bg-white"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={result.target}
          aria-valuenow={Math.min(runs, result.target)}
          aria-label={`Runs towards ${result.target}`}
        >
          <div
            className="h-full bg-black transition-[width] duration-300 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="mt-2 text-sm sm:text-base font-black uppercase tracking-wide text-black">
          {status}
        </p>
        {done ? (
          <p className="mt-1 text-sm font-bold text-black">
            {chaseQuip(result)} {chaseStatQuip(result)}
          </p>
        ) : null}
      </div>

      <div className="flex min-h-9 flex-wrap items-center gap-1.5">
        {current ? (
          <>
            <span className="text-xs font-black uppercase tracking-wide text-black">
              Over {current.over}
            </span>
            {current.balls.map((ball, index) => (
              <span
                key={`${current.over}-${index}`}
                className={`flex h-7 min-w-7 items-center justify-center border-2 border-black px-1 text-xs font-black ${
                  ballStyles[ball] ?? 'bg-white text-black'
                }`}
              >
                {ball}
              </span>
            ))}
            <span className="text-xs font-bold text-black/70">
              {current.runs} {current.runs === 1 ? 'run' : 'runs'}
              {current.wickets > 0
                ? `, ${current.wickets} ${current.wickets === 1 ? 'wicket' : 'wickets'}`
                : ''}
            </span>
          </>
        ) : (
          <span className="text-xs font-bold text-black/70">The openers are walking out...</span>
        )}
        {done ? null : (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="ml-auto"
            onClick={() => setShownOvers(totalOvers)}
          >
            Skip to result
          </Button>
        )}
      </div>
    </div>
  );
}
