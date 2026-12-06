'use client';

import Link from 'next/link';
import { Badge } from '@/components/ui';
import { type ChaseLineupSlot, chaseRoleLabel } from '@/lib/games/chase';

interface ChaseLineupProps {
  lineup: ChaseLineupSlot[];
  bowlers: number;
  bowlersRequired: number;
  // Link each player to his profile page (once the draft is over).
  linkPlayers?: boolean;
}

export default function ChaseLineup({
  lineup,
  bowlers,
  bowlersRequired,
  linkPlayers = false,
}: ChaseLineupProps) {
  const bowlersShort = Math.max(0, bowlersRequired - bowlers);
  const openSlots = lineup.filter((slot) => !slot.player).length;
  // Short of bowlers with too few picks left to fix it.
  const cannotReach = bowlersShort > openSlots;

  return (
    <section className="w-full border-2 border-black bg-white shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-black bg-[#FFED66] p-2">
        <h3 className="text-sm sm:text-base font-black uppercase tracking-tight text-black">
          Your XI
        </h3>
        <Badge variant={bowlersShort === 0 ? 'teal' : cannotReach ? 'coral' : 'white'} size="sm">
          Bowlers {bowlers}/{bowlersRequired}
        </Badge>
      </header>
      <ol>
        {lineup.map((slot) => (
          <li
            key={slot.slot}
            className="flex items-center gap-2 border-b border-black/20 px-2 py-1.5 last:border-b-0"
          >
            <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center border-2 border-black bg-black text-xs font-black text-white">
              {slot.slot}
            </span>
            {slot.player ? (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-black text-black">
                    {linkPlayers && slot.player.slug ? (
                      <Link href={`/players/${slot.player.slug}`} className="hover:underline">
                        {slot.player.player}
                      </Link>
                    ) : (
                      slot.player.player
                    )}
                    {chaseRoleLabel(slot.player) ? (
                      <span className="ml-1.5 text-[0.625rem] font-black uppercase text-[#0B7A72]">
                        {chaseRoleLabel(slot.player)}
                      </span>
                    ) : null}
                  </span>
                  <span className="block text-xs font-bold text-black/60">
                    {slot.team} · {slot.season} · {slot.player.runs} runs · SR{' '}
                    {slot.player.strikeRate.toFixed(1)}
                  </span>
                </span>
                <span
                  className="flex-shrink-0 text-sm font-black tabular-nums text-black"
                  title="Expected strike rate in this game"
                >
                  {slot.player.chaseStrikeRate.toFixed(0)}
                </span>
              </>
            ) : (
              <span className="text-sm font-bold text-black/40">Open</span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
