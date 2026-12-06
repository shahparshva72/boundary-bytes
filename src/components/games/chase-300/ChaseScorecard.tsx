'use client';

import type { ChaseResult } from '@/lib/games/chase';

const cell = 'px-1.5 sm:px-2 py-1.5 text-right text-sm font-bold tabular-nums text-black';
const head = 'px-1.5 sm:px-2 py-1.5 text-right';

export default function ChaseScorecard({ result }: { result: ChaseResult }) {
  return (
    <div className="w-full overflow-x-auto border-2 border-black bg-white">
      <table className="w-full">
        <thead className="border-b-2 border-black bg-[#FFED66]">
          <tr className="text-xs font-black uppercase tracking-wide text-black">
            <th className="px-1.5 sm:px-2 py-1.5 text-left">Batter</th>
            <th className={head}>R</th>
            <th className={head}>B</th>
            <th className={head}>4s</th>
            <th className={head}>6s</th>
            <th className={head}>SR</th>
          </tr>
        </thead>
        <tbody>
          {result.batting.map((row) => {
            const batted = row.status !== 'did not bat';
            return (
              <tr key={row.slot} className="border-b border-black/20 last:border-b-0">
                <td className="px-1.5 sm:px-2 py-1.5 text-left">
                  <span className={`text-sm font-black ${batted ? 'text-black' : 'text-black/40'}`}>
                    {row.player}
                  </span>
                  <span className="block text-xs font-bold text-black/60 sm:ml-2 sm:inline">
                    {row.status}
                  </span>
                </td>
                <td className={`${cell} font-black`}>{batted ? row.runs : ''}</td>
                <td className={cell}>{batted ? row.balls : ''}</td>
                <td className={cell}>{batted ? row.fours : ''}</td>
                <td className={cell}>{batted ? row.sixes : ''}</td>
                <td className={cell}>
                  {row.balls > 0 ? ((row.runs / row.balls) * 100).toFixed(0) : ''}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {result.fallOfWickets.length > 0 ? (
        <p className="border-t-2 border-black p-2 text-xs font-bold text-black/70">
          <span className="font-black uppercase text-black">Fall of wickets: </span>
          {result.fallOfWickets
            .map((wicket) => `${wicket.score}/${wicket.wicket} (${wicket.player}, ${wicket.over})`)
            .join(' · ')}
        </p>
      ) : null}
    </div>
  );
}
