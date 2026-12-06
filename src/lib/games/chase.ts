import { HTTPError, type ResponsePromise } from 'ky';
import goApi from '@/services/api';
import type { Gender, League } from '@/types/league';

// "Chase 300": draft an XI one squad at a time, then see whether it chases
// 300 in 20 overs. The API runs the whole game (squads, picks, the chase and
// the leaderboard); these are its types and calls.

export interface ChaseLeague {
  code: League;
  name: string;
  gender: Gender;
  squads: number;
  firstSeason: string;
  lastSeason: string;
}

export interface ChaseLeaguesResponse {
  target: number;
  bowlersRequired: number;
  data: ChaseLeague[];
}

export type ChaseRole = 'batter' | 'all-rounder' | 'bowler' | 'part-timer';

const roleLabels: Record<ChaseRole, string | null> = {
  batter: null,
  'all-rounder': 'All-rounder',
  bowler: 'Bowler',
  'part-timer': 'Part-time bowler',
};

/** The badge for a player who counts as a bowler, or null for a batter. */
export const chaseRoleLabel = (player: { isBowler: boolean; role?: ChaseRole }): string | null =>
  // Games and leaderboard entries saved before roles existed only know isBowler.
  roleLabels[player.role ?? (player.isBowler ? 'bowler' : 'batter')];

export interface ChasePlayer {
  player: string;
  slug?: string;
  innings: number;
  runs: number;
  balls: number;
  average: number | null;
  strikeRate: number;
  fours?: number;
  sixes?: number;
  // Batting positions he batted in for that team that season.
  positions: number[];
  // True for anyone who counts towards the five bowlers; role says which kind.
  isBowler: boolean;
  role?: ChaseRole;
  overs: string;
  wickets: number;
  economy: number | null;
  // Everything above is his whole season for that team, batting first or second.
  // These two are what the chase engine expects of him.
  chaseStrikeRate: number;
  ballsPerWicket: number;
}

export interface ChaseOfferPlayer extends ChasePlayer {
  // Open positions he can take; empty when he can't be picked.
  eligibleSlots: number[];
}

export interface ChaseOffer {
  team: string;
  season: string;
  spin?: number;
  players: ChaseOfferPlayer[];
}

export interface ChaseLineupSlot {
  slot: number;
  team?: string;
  season?: string;
  player: ChasePlayer | null;
}

export interface ChaseBattingRow {
  slot: number;
  player: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  status: 'out' | 'not out' | 'did not bat';
}

export interface ChaseOver {
  over: number;
  runs: number;
  wickets: number;
  // Innings totals at the end of the over.
  score: number;
  out: number;
  // "0"-"6", "W" or "wd".
  balls: string[];
}

export interface ChaseFallOfWicket {
  wicket: number;
  player: string;
  score: number;
  over: string;
}

export interface ChaseResult {
  target: number;
  runs: number;
  wickets: number;
  balls: number;
  overs: string;
  chased: boolean;
  bowlers: number;
  scoringPenaltyPct: number;
  batting: ChaseBattingRow[];
  overLog: ChaseOver[];
  fallOfWickets: ChaseFallOfWicket[];
}

export interface ChaseRun {
  id: string;
  league: League;
  target: number;
  status: 'drafting' | 'finished';
  picksMade: number;
  rerollsLeft: number;
  bowlers: number;
  bowlersRequired: number;
  lineup: ChaseLineupSlot[];
  offer: ChaseOffer | null;
  result: ChaseResult | null;
  submitted: boolean;
  rank: number | null;
}

export interface ChaseLeaderboardPlayer {
  slot: number;
  player: string;
  team: string;
  season: string;
  isBowler: boolean;
  role?: ChaseRole;
}

export interface ChaseLeaderboardEntry {
  rank: number;
  id: string;
  runs: number;
  wickets: number;
  balls: number;
  overs: string;
  chased: boolean;
  lineup: ChaseLeaderboardPlayer[];
  submittedAt: string;
}

export const CHASE_PERIODS = ['all', 'week', 'today'] as const;
export type ChasePeriod = (typeof CHASE_PERIODS)[number];

export interface ChaseLeaderboardResponse {
  league: League;
  period: ChasePeriod;
  target: number;
  total: number;
  data: ChaseLeaderboardEntry[];
  // The runs asked for with ids, wherever they rank.
  mine: ChaseLeaderboardEntry[];
}

export class ChaseApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ChaseApiError';
  }
}

// In development, ?data=<mode> answers the game's calls with worst-case
// datasets instead of the API (see chaseDevFixtures.ts). Production builds
// drop this branch and never load that file.
const api =
  process.env.NODE_ENV === 'development'
    ? goApi.extend({
        fetch: async (input, init) => {
          const { chaseDevFetch } = await import('./chaseDevFixtures');
          return chaseDevFetch(input, init);
        },
      })
    : goApi;

// The API answers errors with { error: "..." }.
async function read<T>(request: ResponsePromise): Promise<T> {
  try {
    return await request.json<T>();
  } catch (error) {
    if (error instanceof HTTPError) {
      const body = (await error.response.json().catch(() => null)) as { error?: string } | null;
      throw new ChaseApiError(
        body?.error ?? 'Something went wrong. Please try again.',
        error.response.status,
      );
    }
    throw new ChaseApiError('Could not reach the game server. Please try again.', 0);
  }
}

export const fetchChaseLeagues = () => read<ChaseLeaguesResponse>(api.get('games/chase/leagues'));

export const createChaseRun = (league: League) =>
  read<ChaseRun>(api.post('games/chase/runs', { json: { league } }));

export const fetchChaseRun = (id: string) => read<ChaseRun>(api.get(`games/chase/runs/${id}`));

export const pickChasePlayer = (id: string, player: string, slot: number, spin?: number) =>
  read<ChaseRun>(api.post(`games/chase/runs/${id}/pick`, { json: { player, slot, spin } }));

export const rerollChaseSquad = (id: string, spin?: number) =>
  read<ChaseRun>(api.post(`games/chase/runs/${id}/reroll`, { json: { spin } }));

export const submitChaseRun = (id: string) =>
  read<ChaseRun>(api.post(`games/chase/runs/${id}/submit`));

export const fetchChaseLeaderboard = (league: League, period: ChasePeriod, ids: string[]) => {
  const searchParams: Record<string, string> = { league, period };
  if (ids.length > 0) {
    searchParams.ids = ids.join(',');
  }
  return read<ChaseLeaderboardResponse>(api.get('games/chase/leaderboard', { searchParams }));
};

const countFormat = new Intl.NumberFormat();

// "48,213": ranks and totals, with the reader's separators.
export const formatChaseCount = (count: number) => countFormat.format(count);

// "287/6 (20.0)", or "301/4 (18.3)" for a chase.
export const formatChaseScore = (score: { runs: number; wickets: number; overs: string }) =>
  `${score.runs}/${score.wickets} (${score.overs})`;

export const chaseVerdict = (result: ChaseResult): string => {
  if (result.chased) {
    return `Chased ${result.target} in ${result.overs} overs`;
  }
  const short = result.target - result.runs;
  return `${short} ${short === 1 ? 'run' : 'runs'} short`;
};

const pluralRuns = (count: number) => `${count} ${count === 1 ? 'run' : 'runs'}`;

// Each tier holds a few lines; the result itself picks one, so a reload shows the same line.
const chaseQuips = {
  wonEasy: [
    (r: ChaseResult) => `${120 - r.balls} balls to spare. The bowlers have asked not to be named.`,
    () => '300 with time to kill. Somewhere a bowling coach is updating his CV.',
    (r: ChaseResult) => `Done in ${r.overs} overs. Did you draft a team or file a complaint?`,
  ],
  wonComfortable: [
    () => 'Chased 300 and made it look boring. Rude.',
    (r: ChaseResult) =>
      `${120 - r.balls} balls left over. Keep them, you might need them next time.`,
    () => 'Nobody panicked, nobody sweated. Are you sure this was a T20?',
  ],
  wonTight: [
    (r: ChaseResult) =>
      `Home with ${120 - r.balls} ${120 - r.balls === 1 ? 'ball' : 'balls'} left. Totally under control, obviously.`,
    () => 'A win is a win. Your heart rate would like a word, though.',
    () => 'Cutting it fine is a strategy. Not a good one, but a strategy.',
  ],
  wonLastBall: [
    () => 'Last ball. You planned that, of course.',
    () => '300 off exactly 120 balls. Why do it early when you can do it late?',
    () => 'Won off the final ball. The scorer needs a lie down.',
  ],
  wonScraped: [
    (r: ChaseResult) => `${r.wickets} down and still got there. The tail would like a raise.`,
    (r: ChaseResult) =>
      `Chased 300 with ${10 - r.wickets} ${10 - r.wickets === 1 ? 'wicket' : 'wickets'} in hand. Elegant it was not.`,
    () => 'Your top order did nothing and you won anyway. Never tell them.',
  ],
  lostAgonising: [
    (short: number) => `${pluralRuns(short)} short. One more boundary. Just one. Sleep well.`,
    (short: number) => `Lost by ${pluralRuns(short)}. That dot ball in the 7th over says hi.`,
    (short: number) => `${pluralRuns(short)} away from glory. So close you can frame it.`,
  ],
  lostClose: [
    (short: number) => `${short} short. Close enough to hurt, far enough to blame the tail.`,
    (short: number) => `Only ${short} short. "Only" is doing a lot of work there.`,
    (short: number) => `${short} runs. That's three good shots you didn't draft.`,
  ],
  lostDecent: [
    (short: number) => `${short} short. A great score in any match that isn't this one.`,
    (short: number) => `Missed by ${short}. Respectable, which is what people say about losing.`,
    (short: number) => `${short} short of 300. A fine T20 total anywhere else, sadly.`,
  ],
  lostFar: [
    (short: number) => `${short} short. The required rate left without you around the 12th over.`,
    (short: number) => `Lost by ${short}. Were they chasing 300 or just in the area?`,
    (short: number) => `${short} runs adrift. Bold of you to call that a chase.`,
  ],
  lostMiles: [
    (short: number) => `${short} short. That wasn't a chase, that was a light jog.`,
    (short: number) => `Lost by ${short}. You could bat again and still be behind.`,
    (short: number) => `${short} runs short. Did you pick eleven number elevens?`,
  ],
  lostBowledOut: [
    (short: number, r: ChaseResult) =>
      `All out in ${r.overs} overs, ${short} short. At least everyone beats the traffic.`,
    (_short: number, r: ChaseResult) =>
      `Bowled out with ${120 - r.balls} balls unused. Those were free, you know.`,
    (short: number) => `Ten wickets, ${short} short. Your XI treated it like a fire drill.`,
  ],
};

/** A one-line jab at the result, chosen by how big the win or the loss was. */
export const chaseQuip = (result: ChaseResult): string => {
  const pick = result.runs + result.balls + result.wickets;
  if (result.chased) {
    const ballsLeft = 120 - result.balls;
    const tier =
      result.wickets >= 8
        ? chaseQuips.wonScraped
        : ballsLeft <= 0
          ? chaseQuips.wonLastBall
          : ballsLeft <= 5
            ? chaseQuips.wonTight
            : ballsLeft <= 11
              ? chaseQuips.wonComfortable
              : chaseQuips.wonEasy;
    return tier[pick % tier.length](result);
  }
  const short = result.target - result.runs;
  if (result.wickets >= 10 && result.balls <= 102 && short > 5) {
    return chaseQuips.lostBowledOut[pick % chaseQuips.lostBowledOut.length](short, result);
  }
  const tier =
    short <= 5
      ? chaseQuips.lostAgonising
      : short <= 20
        ? chaseQuips.lostClose
        : short <= 50
          ? chaseQuips.lostDecent
          : short <= 100
            ? chaseQuips.lostFar
            : chaseQuips.lostMiles;
  return tier[pick % tier.length](short);
};

/**
 * A second jab drawn from the scorecard rather than the margin: ducks, a lone hand, a crawl,
 * wickets left unused, the six count, one huge or one dead over. Empty when nothing stands out.
 */
export const chaseStatQuip = (result: ChaseResult): string => {
  const batted = result.batting.filter((row) => row.status !== 'did not bat');
  if (batted.length === 0) {
    return '';
  }
  const lines: string[] = [];
  const top = batted.reduce((best, row) => (row.runs > best.runs ? row : best));
  const sixes = batted.reduce((sum, row) => sum + row.sixes, 0);
  const ducks = batted.filter((row) => row.status === 'out' && row.runs === 0).length;
  const crawler = batted
    .filter((row) => row.balls >= 20 && row.runs / row.balls < 1.1)
    .sort((a, b) => b.balls - a.balls)[0];
  const overs = result.chased ? result.overLog.slice(0, -1) : result.overLog;
  const bigOver = overs.reduce<ChaseOver | null>(
    (best, over) => (!best || over.runs > best.runs ? over : best),
    null,
  );
  const deadOver = overs.reduce<ChaseOver | null>(
    (worst, over) => (!worst || over.runs < worst.runs ? over : worst),
    null,
  );

  if (ducks >= 3) {
    lines.push(`${ducks} ducks. That's not a batting order, that's a pond.`);
  }
  if (top.runs >= 80 && top.runs >= result.runs * 0.45) {
    lines.push(
      `${top.player} made ${top.runs} of your ${result.runs}. The other ten were there for moral support.`,
    );
  } else if (top.runs >= 100) {
    lines.push(
      result.chased
        ? `${top.player}: ${top.runs} off ${top.balls}. Everyone else, you're welcome.`
        : `${top.player} hit ${top.runs} off ${top.balls} and still lost. Shame it's a team sport.`,
    );
  } else if (!result.chased && top.runs < 40) {
    lines.push(`Top score: ${top.runs}. Eleven cameos do not make a chase.`);
  }
  if (crawler) {
    lines.push(
      `${crawler.player}: ${crawler.runs} off ${crawler.balls}. Someone tell them it's 300, not a Test match.`,
    );
  }
  if (!result.chased && result.wickets <= 4) {
    lines.push(
      `Only ${result.wickets} down and still short. What exactly were you saving the wickets for?`,
    );
  }
  if (result.scoringPenaltyPct > 0) {
    lines.push('Who needs bowlers in a chase? You, as it turns out.');
  }
  if (sixes >= 25) {
    lines.push(`${sixes} sixes. The ball spent more time in the stands than on the field.`);
  } else if (!result.chased && sixes <= 6) {
    lines.push(
      `${sixes} ${sixes === 1 ? 'six' : 'sixes'} all innings. Chasing 300 in singles is a brave plan.`,
    );
  }
  if (bigOver && bigOver.runs >= 30) {
    lines.push(
      `${bigOver.runs} off over ${bigOver.over}. That bowler is now a specialist fielder.`,
    );
  }
  if (deadOver && deadOver.runs <= 3) {
    lines.push(
      `Over ${deadOver.over} went for ${deadOver.runs}. In a chase of ${result.target}. Bold.`,
    );
  }
  return lines.length > 0 ? lines[(result.runs + result.balls + sixes) % lines.length] : '';
};

export function formatChaseShareText(league: League, run: ChaseRun): string {
  if (!run.result) {
    return '';
  }
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const xi = run.lineup
    .filter((slot) => slot.player)
    .map((slot) => `${slot.slot}. ${slot.player?.player} (${slot.team} ${slot.season})`);

  return [
    `Chase 300 · ${league}: ${formatChaseScore(run.result)} · ${chaseVerdict(run.result)}`,
    [chaseQuip(run.result), chaseStatQuip(run.result)].filter(Boolean).join(' '),
    ...xi,
    `${origin}/play?game=chase`,
  ].join('\n');
}
