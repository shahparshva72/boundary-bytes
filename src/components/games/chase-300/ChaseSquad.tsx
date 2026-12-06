'use client';

import { Badge, Button } from '@/components/ui';
import { type ChaseOffer, type ChaseOfferPlayer, chaseRoleLabel } from '@/lib/games/chase';

interface ChaseSquadProps {
  offer: ChaseOffer;
  pickedPlayers: Set<string>;
  disabled: boolean;
  onPick: (player: string, slot: number) => void;
}

function battingLine(player: ChaseOfferPlayer): string {
  const average = player.average === null ? '–' : player.average.toFixed(1);
  const line = `${player.innings} inns · ${player.runs} runs · avg ${average} · SR ${player.strikeRate.toFixed(1)}`;
  // An API from before boundaries were added sends neither count.
  return player.fours === undefined || player.sixes === undefined
    ? line
    : `${line} · ${player.fours}×4 · ${player.sixes}×6`;
}

function bowlingLine(player: ChaseOfferPlayer): string | null {
  if (player.economy === null) {
    return null;
  }
  return `${player.overs} ov · ${player.wickets} wkts · econ ${player.economy.toFixed(1)}`;
}

export default function ChaseSquad({ offer, pickedPlayers, disabled, onPick }: ChaseSquadProps) {
  return (
    <section className="@container w-full border-2 border-black bg-white shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
      <header className="border-b-2 border-black bg-[#4ECDC4] p-2">
        <p className="text-[0.625rem] sm:text-xs font-black uppercase tracking-wide text-black/70">
          The wheel landed on
        </p>
        <h3 className="text-base sm:text-lg font-black uppercase tracking-tight text-black">
          {offer.team} · {offer.season}
        </h3>
        <p className="mt-1 text-xs font-bold text-black/70">
          Each line is the player's full season for this team, batting first or second. Game SR and
          Balls/out are what to expect from them in your chase.
        </p>
      </header>
      <ul>
        {offer.players.map((player) => {
          const canPick = player.eligibleSlots.length > 0;
          const bowling = bowlingLine(player);
          const role = chaseRoleLabel(player);
          // Three buttons fit the usual column; a player with more open positions
          // gets a wider one, so they take two rows of buttons, not four.
          const manySlots = player.eligibleSlots.length > 3;
          return (
            <li
              key={player.player}
              className={`flex flex-col gap-2 border-b border-black/20 p-2 last:border-b-0 @[35rem]:flex-row @[35rem]:items-center ${
                canPick ? '' : 'bg-black/5'
              }`}
            >
              <div className={`min-w-0 flex-1 ${canPick ? '' : 'opacity-50'}`}>
                <p className="flex flex-wrap items-center gap-1.5 text-sm sm:text-base font-black text-black">
                  {player.player}
                  {role ? (
                    <Badge variant="teal" size="sm" className="!text-[0.625rem]">
                      {role}
                    </Badge>
                  ) : null}
                </p>
                <p className="text-xs font-bold text-black/70">{battingLine(player)}</p>
                {bowling ? <p className="text-xs font-bold text-black/70">{bowling}</p> : null}
              </div>
              <div
                className={`flex flex-shrink-0 items-center gap-3 ${canPick ? '' : 'opacity-50'}`}
              >
                <div className="text-right">
                  <p className="text-[0.625rem] font-black uppercase tracking-wide text-black/60">
                    Game SR
                  </p>
                  <p className="text-lg font-black tabular-nums leading-none text-black">
                    {player.chaseStrikeRate.toFixed(0)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[0.625rem] font-black uppercase tracking-wide text-black/60">
                    Balls/out
                  </p>
                  <p className="text-lg font-black tabular-nums leading-none text-black">
                    {player.ballsPerWicket.toFixed(0)}
                  </p>
                </div>
              </div>
              <div
                className={`flex flex-wrap items-center gap-1.5 @[35rem]:flex-shrink-0 @[35rem]:justify-end ${
                  manySlots ? '@[35rem]:w-64' : '@[35rem]:w-48'
                }`}
              >
                {canPick ? (
                  player.eligibleSlots.map((slot) => (
                    <Button
                      key={slot}
                      type="button"
                      size="sm"
                      variant="primary"
                      disabled={disabled}
                      onClick={() => onPick(player.player, slot)}
                      aria-label={`Bat ${player.player} at ${slot}`}
                    >
                      Bat {slot}
                    </Button>
                  ))
                ) : (
                  <span className="text-xs font-bold text-black/60">
                    {pickedPlayers.has(player.player)
                      ? 'Already in your XI'
                      : `Batted ${player.positions.join(', ')}: taken`}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
