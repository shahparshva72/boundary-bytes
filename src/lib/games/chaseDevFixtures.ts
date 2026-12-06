// Development only: worst-case data for Chase 300.
//
// With ?data=<mode> in the URL, the game's API calls are answered from the
// datasets below instead of the API (see chase.ts, which only loads this file
// in development). Each value is a real one from the loaded leagues, or a
// real limit: the longest player and team names, the biggest squad, the most
// positions one player batted in, the most deliveries bowled in one over.
// Rank and team counts are what a busy leaderboard would hold.
//
// The datasets are picked with the toggle in
// components/games/chase-300/dev/ChaseDataToggle.tsx.
import { useGameStore } from '@/stores/useGameStore';
import type {
  ChaseBattingRow,
  ChaseLeaderboardEntry,
  ChaseLeaderboardResponse,
  ChaseLeague,
  ChaseLineupSlot,
  ChaseOfferPlayer,
  ChaseOver,
  ChasePeriod,
  ChasePlayer,
  ChaseResult,
  ChaseRun,
} from './chase';

export const CHASE_DATA_MODES = ['live', 'worst', 'empty', 'one', 'huge', 'no-leagues'] as const;
export type ChaseDataMode = (typeof CHASE_DATA_MODES)[number];

export const CHASE_DATA_PARAM = 'data';

export function chaseDataMode(): ChaseDataMode {
  if (typeof window === 'undefined') {
    return 'live';
  }
  const value = new URLSearchParams(window.location.search).get(CHASE_DATA_PARAM);
  return CHASE_DATA_MODES.find((mode) => mode === value) ?? 'live';
}

const TARGET = 300;
const BOWLERS_REQUIRED = 5;
const RUN_ID = 'f1x7'.repeat(8);

// ---------------------------------------------------------------- builders

const slugOf = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function player(name: string, overrides: Partial<ChasePlayer> = {}): ChasePlayer {
  return {
    player: name,
    slug: slugOf(name),
    innings: 10,
    runs: 248,
    balls: 181,
    average: 27.6,
    strikeRate: 137.0,
    fours: 21,
    sixes: 12,
    positions: [4],
    isBowler: false,
    overs: '0.0',
    wickets: 0,
    economy: null,
    chaseStrikeRate: 176.4,
    ballsPerWicket: 18.2,
    ...overrides,
  };
}

const bowler = (name: string, overrides: Partial<ChasePlayer> = {}) =>
  player(name, {
    runs: 41,
    balls: 38,
    average: 8.2,
    strikeRate: 107.9,
    positions: [9],
    isBowler: true,
    role: 'bowler',
    overs: '38.0',
    wickets: 13,
    economy: 8.1,
    chaseStrikeRate: 128.3,
    ballsPerWicket: 9.6,
    ...overrides,
  });

const offered = (card: ChasePlayer, eligibleSlots: number[]): ChaseOfferPlayer => ({
  ...card,
  eligibleSlots,
});

type Picked = [slot: number, team: string, season: string, card: ChasePlayer];

function lineupOf(picks: Picked[]): ChaseLineupSlot[] {
  return Array.from({ length: 11 }, (_, index) => {
    const pick = picks.find(([slot]) => slot === index + 1);
    return pick
      ? { slot: index + 1, team: pick[1], season: pick[2], player: pick[3] }
      : { slot: index + 1, player: null };
  });
}

// play bats an XI through the deliveries ("0"-"6", "W", "wd"), the way the
// API's engine does, so the scorecard, over log and fall of wickets agree.
function play(names: string[], deliveries: string[][], bowlers: number): ChaseResult {
  const batting: ChaseBattingRow[] = names.map((name, index) => ({
    slot: index + 1,
    player: name,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    status: index < 2 ? 'not out' : 'did not bat',
  }));
  const fallOfWickets: ChaseResult['fallOfWickets'] = [];
  let [striker, nonStriker, next] = [0, 1, 2];
  let [score, out, legal] = [0, 0, 0];

  const overLog: ChaseOver[] = deliveries.map((balls, index) => {
    const before = { score, out };
    for (const ball of balls) {
      if (ball === 'wd') {
        score += 1;
        continue;
      }
      legal += 1;
      const row = batting[striker];
      row.balls += 1;
      if (ball === 'W') {
        out += 1;
        row.status = 'out';
        const over =
          legal % 6 === 0 ? `${legal / 6 - 1}.6` : `${Math.floor(legal / 6)}.${legal % 6}`;
        fallOfWickets.push({ wicket: out, player: row.player, score, over });
        if (next < names.length) {
          striker = next;
          batting[striker].status = 'not out';
          next += 1;
        }
        continue;
      }
      const runs = Number(ball);
      row.runs += runs;
      score += runs;
      row.fours += runs === 4 ? 1 : 0;
      row.sixes += runs === 6 ? 1 : 0;
      if (runs % 2 === 1) {
        [striker, nonStriker] = [nonStriker, striker];
      }
    }
    [striker, nonStriker] = [nonStriker, striker];
    return {
      over: index + 1,
      runs: score - before.score,
      wickets: out - before.out,
      score,
      out,
      balls,
    };
  });

  return {
    target: TARGET,
    runs: score,
    wickets: out,
    balls: legal,
    overs: `${Math.floor(legal / 6)}.${legal % 6}`,
    chased: score >= TARGET,
    bowlers,
    scoringPenaltyPct: Math.max(0, BOWLERS_REQUIRED - bowlers) * 8,
    batting,
    overLog,
    fallOfWickets,
  };
}

const namesOf = (picks: Picked[]) => picks.map(([, , , card]) => card.player);

function run(
  league: string,
  picks: Picked[],
  extra: Partial<ChaseRun> & Pick<ChaseRun, 'status'>,
): ChaseRun {
  return {
    id: RUN_ID,
    league,
    target: TARGET,
    picksMade: picks.length,
    rerollsLeft: 2,
    bowlers: picks.filter(([, , , card]) => card.isBowler).length,
    bowlersRequired: BOWLERS_REQUIRED,
    lineup: lineupOf(picks),
    offer: null,
    result: null,
    submitted: false,
    rank: null,
    ...extra,
  };
}

function entry(
  rank: number,
  id: string,
  score: [runs: number, wickets: number, balls: number],
  names: string[],
  team = 'Trinbago Knight Riders',
  season = '2019',
): ChaseLeaderboardEntry {
  const [runs, wickets, balls] = score;
  return {
    rank,
    id,
    runs,
    wickets,
    balls,
    overs: `${Math.floor(balls / 6)}.${balls % 6}`,
    chased: runs >= TARGET,
    lineup: names.map((name, index) => ({
      slot: index + 1,
      player: name,
      team,
      season,
      isBowler: index >= 6,
    })),
    submittedAt: '2026-12-05T18:30:00.000Z',
  };
}

// ------------------------------------------------------------------ values

// The 14 leagues the API serves, plus the Women's Caribbean Premier League:
// it is in leagues.json and is left out today only because it has 7 squads.
const ALL_LEAGUES: ChaseLeague[] = [
  ['IPL', 'Indian Premier League', 'male', 166, '2007/08', '2026'],
  ['BBL', 'Big Bash League', 'male', 119, '2011/12', '2025/26'],
  ['PSL', 'Pakistan Super League', 'male', 71, '2015/16', '2026'],
  ['CPL', 'Caribbean Premier League', 'male', 85, '2013', '2026'],
  ['SA20', 'SA20', 'male', 24, '2022/23', '2025/26'],
  ['ILT20', 'International League T20', 'male', 24, '2022/23', '2025/26'],
  ['MLC', 'Major League Cricket', 'male', 24, '2023', '2026'],
  ['BPL', 'Bangladesh Premier League', 'male', 80, '2011/12', '2025/26'],
  ['LPL', 'Lanka Premier League', 'male', 30, '2020/21', '2026'],
  ['NPL', 'Nepal Premier League', 'male', 16, '2024/25', '2025/26'],
  ['MSL', 'Mzansi Super League', 'male', 12, '2018/19', '2019/20'],
  ['WPL', "Women's Premier League", 'female', 20, '2022/23', '2025/26'],
  ['WBBL', "Women's Big Bash League", 'female', 81, '2015/16', '2025/26'],
  ['WSL', "Women's Cricket Super League", 'female', 22, '2016', '2019'],
  ['WCL', "Women's Caribbean Premier League", 'female', 10, '2022', '2026'],
].map(([code, name, gender, squads, firstSeason, lastSeason]) => ({
  code,
  name,
  gender,
  squads,
  firstSeason,
  lastSeason,
})) as ChaseLeague[];

// The longest names in the loaded leagues (23 and 21 characters), names made
// unique with a number, hyphenated names, and the shortest (5 characters).
const LONG_NAMES = [
  'JPR Scantlebury-Searles',
  'Abdullah Al Mamun (2)',
  'Mohammad Enamul Haque',
  'Nazmul Hossain Shanto',
  'AN Davidson-Richards',
  'Mrittunjoy Chowdhury',
  'Khurram Shahzad (3)',
  'Shahadat Hossain Dipu',
  'Mahfuzur Rahman Rabby',
  'S Shanmuganathan',
  'Akbar-ur-Rehman',
];

// 27 characters is the longest team name; "&" must stay a literal ampersand.
const RED_STEEL = 'Trinidad & Tobago Red Steel';
const PATRIOTS = 'St Kitts and Nevis Patriots';
const RCB = 'Royal Challengers Bengaluru';

// ------------------------------------------------------------ worst case

const worstPicks: Picked[] = [
  [1, RED_STEEL, '2015', player('JPR Scantlebury-Searles', { chaseStrikeRate: 246.2 })],
  [2, RCB, '2025/26', player('Abdullah Al Mamun (2)', { chaseStrikeRate: 99.4 })],
  [3, 'Comilla Victorians', '2023/24', player('Mohammad Enamul Haque')],
  [4, PATRIOTS, '2017', player('B Lee')],
  [5, 'Antigua and Barbuda Falcons', '2025', player('Nazmul Hossain Shanto')],
  [6, 'Yorkshire Diamonds', '2019', player('AN Davidson-Richards')],
  [7, 'Quetta Gladiators', '2015/16', player('Akbar-ur-Rehman')],
  [8, 'Dhaka Capitals', '2025/26', player('Mrittunjoy Chowdhury')],
  // No slug: one player in the loaded leagues has none.
  [9, 'Colombo Kaps', '2026', player('Pinak Ghosh', { slug: undefined })],
];

const worstOffer: ChaseOfferPlayer[] = [
  // The most positions one player batted in for a team in a season is seven.
  offered(
    bowler('JPR Scantlebury-Searles', {
      role: 'part-timer',
      runs: 973,
      balls: 640,
      average: 81.1,
      strikeRate: 152.0,
      positions: [3, 4, 5, 6, 7, 8, 9],
      overs: '70.0',
      wickets: 24,
      economy: 14.1,
      chaseStrikeRate: 246.2,
      ballsPerWicket: 44.4,
    }),
    [10, 11],
  ),
  offered(player('MM Ali', { positions: [1, 2, 3, 4, 5, 7, 8] }), []),
  offered(player('Abdullah Al Mamun (2)', { positions: [2] }), []),
  // Never dismissed, and a tail-ender who never scored.
  offered(
    bowler('Shahadat Hossain Dipu', {
      runs: 14,
      balls: 4,
      average: null,
      strikeRate: 350.0,
      positions: [10, 11],
      chaseStrikeRate: 185.1,
      ballsPerWicket: 2.0,
    }),
    [10, 11],
  ),
  offered(
    bowler('B Lee', {
      runs: 0,
      balls: 3,
      average: 0,
      strikeRate: 0,
      positions: [11],
      overs: '10.0',
      wickets: 0,
      economy: 6.0,
      chaseStrikeRate: 99.4,
      ballsPerWicket: 8.7,
    }),
    [11],
  ),
  offered(bowler('Mahfuzur Rahman Rabby', { positions: [8, 9, 10, 11] }), [10, 11]),
  offered(player('Khurram Shahzad (3)', { positions: [10] }), [10]),
  offered(player('A Day', { positions: [1, 2] }), []),
  offered(player('S Shanmuganathan', { positions: [5, 6, 7] }), []),
  offered(bowler('Mohammad Nawaz (3)', { positions: [8, 9, 10] }), [10]),
  offered(player('H Das', { positions: [3] }), []),
  offered(bowler('Muhammad Naeem (2)', { positions: [11] }), [11]),
];

const worstDraft = run('CPL', worstPicks, {
  status: 'drafting',
  rerollsLeft: 1,
  offer: { team: RCB, season: '2025/26', players: worstOffer },
});

const worstFinalPicks: Picked[] = [
  ...worstPicks,
  [10, RCB, '2025/26', player('Khurram Shahzad (3)')],
  [11, RCB, '2025/26', player('Shahadat Hossain Dipu')],
];

// All out on the last ball of an over of 13 deliveries, the most bowled in
// one over in the loaded leagues.
const worstResult = play(
  namesOf(worstFinalPicks),
  [
    ['4', '1', 'W', '0', '6', '1'],
    ['0', '4', '4', 'wd', '1', 'W', '2'],
    ['6', '6', '0', '1', '1', '4'],
    ['W', '0', '0', '1', '4', '6'],
    ['1', '1', '2', '0', 'W', '4'],
    ['6', '0', '4', '1', '1', '0'],
    ['0', 'W', '1', '4', '1', '6'],
    ['2', '1', '0', '4', '0', '1'],
    ['4', '6', 'W', '0', '1', '1'],
    ['1', '0', '6', '4', '0', '2'],
    ['0', '1', '1', 'W', '4', '0'],
    ['6', '1', '0', '0', '4', '1'],
    ['1', 'W', '0', '2', '6', '0'],
    ['4', '0', '1', '1', '0', '6'],
    ['0', '2', '1', '4', '0', '1'],
    ['1', '6', '0', '0', '1', '4'],
    ['wd', '1', 'wd', 'wd', '4', 'W', 'wd', 'wd', '0', 'wd', '6', 'wd', 'W'],
  ],
  0,
);

const worstBoard = [
  entry(1, 'top-1', [301, 9, 120], LONG_NAMES, RED_STEEL, '2015'),
  entry(2, 'top-2', [305, 3, 120], ['B Lee', 'A Day', 'H Das', ...LONG_NAMES.slice(3)]),
  entry(3, 'mine-1', [299, 10, 119], LONG_NAMES, PATRIOTS, '2017'),
  entry(4, 'top-4', [299, 10, 120], [...LONG_NAMES].reverse(), RCB, '2025/26'),
  entry(5, 'top-5', [187, 10, 97], LONG_NAMES, 'Antigua and Barbuda Falcons', '2025'),
];
const worstMine = [
  worstBoard[2],
  entry(1284, 'mine-2', [241, 6, 120], LONG_NAMES, RCB, '2025/26'),
  entry(12345, 'mine-3', [99, 10, 61], [...LONG_NAMES].reverse(), RED_STEEL, '2014'),
];
const worstSubmitted = entry(
  48213,
  RUN_ID,
  [worstResult.runs, worstResult.wickets, worstResult.balls],
  namesOf(worstFinalPicks),
  RCB,
  '2025/26',
);

// ------------------------------------------------------------------- one

// Every count at exactly one: one league, one open position, one player who
// can be picked (in one position), one re-roll, one bowler short, one team
// on the board, and a chase that ends one run short.
const onePicks: Picked[] = [
  ...['V Kohli', 'CH Gayle', 'AB de Villiers', 'SK Raina', 'MS Dhoni', 'KA Pollard'].map(
    (name, index): Picked => [index + 1, 'Mumbai Indians', '2013', player(name)],
  ),
  ...['RA Jadeja', 'R Ashwin', 'SP Narine', 'SL Malinga'].map(
    (name, index): Picked => [index + 7, 'Mumbai Indians', '2013', bowler(name)],
  ),
];

const oneDraft = run('IPL', onePicks, {
  status: 'drafting',
  rerollsLeft: 1,
  offer: {
    team: 'Pune Warriors',
    season: '2013',
    players: [
      offered(player('RV Uthappa', { positions: [1] }), []),
      offered(player('AJ Finch', { positions: [2] }), []),
      offered(player('Yuvraj Singh', { positions: [4, 5] }), []),
      offered(player('SPD Smith', { positions: [3, 5, 6] }), []),
      offered(bowler('B Kumar', { positions: [9, 10] }), []),
      offered(
        player('AB Dinda', { runs: 1, balls: 1, average: 1, strikeRate: 100, positions: [11] }),
        [11],
      ),
    ],
  },
});

const oneFinalPicks: Picked[] = [...onePicks, [11, 'Pune Warriors', '2013', player('AB Dinda')]];

// 299/9: eight overs with a wicket, ten without, then 10 and 1 off the last two.
const oneResult = play(
  namesOf(oneFinalPicks),
  [
    ...Array.from({ length: 8 }, () => ['4', '1', '6', 'W', '4', '1']),
    ...Array.from({ length: 10 }, () => ['4', '1', '6', '0', '4', '1']),
    ['4', '1', '0', '4', '1', '0'],
    ['0', '0', 'W', '0', '1', '0'],
  ],
  4,
);

// -------------------------------------------------------- empty and huge

const emptyDraft = run('WCL', [], {
  status: 'drafting',
  offer: {
    team: 'Guyana Amazon Warriors',
    season: '2025',
    players: worstOffer.map((card) => ({ ...card, eligibleSlots: card.positions })),
  },
});

// A chase without losing a wicket: nine did not bat, no fall of wickets.
const emptyFinalPicks: Picked[] = [
  'HK Matthews',
  'DJS Dottin',
  'SR Taylor',
  'S Campbelle',
  'CA Henry',
  'Q Joseph',
  'A Fletcher',
  'S Connell',
  'K Ramharack',
  'AA Alleyne',
  'S Munisar',
].map(
  (name, index): Picked => [
    index + 1,
    'Guyana Amazon Warriors',
    '2025',
    index >= 6 ? bowler(name) : player(name),
  ],
);
const emptyResult = play(
  namesOf(emptyFinalPicks),
  [...Array.from({ length: 14 }, () => ['6', '4', '1', '6', '4', '0']), ['6']],
  5,
);

// The biggest squad in the loaded leagues has 28 players.
const SQUAD_OF_28 = [
  ...LONG_NAMES,
  'Mohammad Nawaz (3)',
  'Muhammad Naeem (2)',
  'Mohammad Irfan (5)',
  'Mohammad Imran (2)',
  'Junaid Siddique (2)',
  'Mohammad Farooq (2)',
  'Khurram Shahzad (2)',
  'C Wickramasinghe',
  'MM Ali',
  'S Prasanna',
  'AD Mathews',
  'Abishek Porel',
  'B Lee',
  'A Day',
  'H Das',
  'L Kua',
  'A Nel',
];
const hugeOffer: ChaseOfferPlayer[] = SQUAD_OF_28.map((name, index) => {
  const position = (index % 11) + 1;
  const card = index % 3 === 2 ? bowler(name) : player(name);
  return offered({ ...card, positions: [position] }, position >= 10 ? [position] : []);
});

const hugeDraft = run('IPL', worstPicks, {
  status: 'drafting',
  offer: { team: 'Brisbane Heat', season: '2021/22', players: hugeOffer },
});

// The board lists 50 teams, and this browser's own 25 below them.
const hugeBoard = Array.from({ length: 50 }, (_, index) =>
  entry(
    index + 1,
    `top-${index + 1}`,
    index < 12 ? [300 + (index % 6), 3 + (index % 7), 97 + index * 2] : [299 - index, 10, 120],
    index % 2 ? LONG_NAMES : [...LONG_NAMES].reverse(),
    index % 3 ? RCB : RED_STEEL,
    index % 2 ? '2025/26' : '2015',
  ),
);
const hugeMine = Array.from({ length: 25 }, (_, index) =>
  entry(
    51 + index * 1931,
    `mine-${index + 1}`,
    [248 - index * 6, 10, 120 - index],
    LONG_NAMES,
    PATRIOTS,
    '2017',
  ),
);

// ---------------------------------------------------------------- datasets

interface Dataset {
  leagues: ChaseLeague[];
  league: string;
  // Whether a game is already under way when the dataset is opened.
  startsDrafting: boolean;
  draft: ChaseRun;
  finished: ChaseRun;
  // What a submitted game looks like, or the error submitting it gets.
  submitted: { rank: number } | { error: string };
  board: (period: ChasePeriod, submitted: boolean) => Omit<ChaseLeaderboardResponse, 'league'>;
  // Entries on the board that belong to this browser.
  mineIds: string[];
}

const board = (
  period: ChasePeriod,
  total: number,
  data: ChaseLeaderboardEntry[],
  mine: ChaseLeaderboardEntry[],
) => ({ period, target: TARGET, total, data, mine });

const datasets: Record<Exclude<ChaseDataMode, 'live'>, Dataset> = {
  worst: {
    leagues: ALL_LEAGUES,
    league: 'CPL',
    startsDrafting: true,
    draft: worstDraft,
    finished: run('CPL', worstFinalPicks, { status: 'finished', result: worstResult }),
    submitted: { rank: 48213 },
    // Nobody has played today.
    board: (period, submitted) =>
      period === 'today'
        ? board(period, 0, [], [])
        : board(period, 48213, worstBoard, submitted ? [...worstMine, worstSubmitted] : worstMine),
    mineIds: worstMine.map((item) => item.id),
  },
  empty: {
    leagues: ALL_LEAGUES,
    league: 'WCL',
    startsDrafting: false,
    draft: emptyDraft,
    finished: run('WCL', emptyFinalPicks, { status: 'finished', result: emptyResult }),
    submitted: { rank: 1 },
    board: (period, submitted) => {
      const mine = entry(
        1,
        RUN_ID,
        [emptyResult.runs, 0, emptyResult.balls],
        namesOf(emptyFinalPicks),
        'Guyana Amazon Warriors',
        '2025',
      );
      return submitted ? board(period, 1, [mine], [mine]) : board(period, 0, [], []);
    },
    mineIds: [],
  },
  one: {
    leagues: ALL_LEAGUES.slice(0, 1),
    league: 'IPL',
    startsDrafting: true,
    draft: oneDraft,
    finished: run('IPL', oneFinalPicks, { status: 'finished', result: oneResult }),
    submitted: { rank: 1 },
    board: (period) =>
      board(
        period,
        1,
        [entry(1, 'top-1', [212, 6, 120], namesOf(oneFinalPicks), 'Mumbai Indians', '2013')],
        [],
      ),
    mineIds: [],
  },
  huge: {
    leagues: ALL_LEAGUES,
    league: 'IPL',
    startsDrafting: true,
    draft: hugeDraft,
    finished: run('IPL', worstFinalPicks, { status: 'finished', result: worstResult }),
    // As if it had been submitted from another tab.
    submitted: { error: 'This team is already on the leaderboard.' },
    board: (period) => board(period, 1284310, hugeBoard, hugeMine),
    mineIds: hugeMine.map((item) => item.id),
  },
  'no-leagues': {
    leagues: [],
    league: 'IPL',
    startsDrafting: false,
    draft: worstDraft,
    finished: worstDraft,
    submitted: { rank: 1 },
    board: (period) => board(period, 0, [], []),
    mineIds: [],
  },
};

// ------------------------------------------------------------- fake API

type Phase = 'none' | 'drafting' | 'finished' | 'submitted';

interface Progress {
  phase: Phase;
  rerollsLeft: number;
}

const progressKey = (mode: ChaseDataMode) => `chase-fixture-progress:${mode}`;
const storeKey = (mode: ChaseDataMode) => `boundary-bytes-games:fixture:${mode}`;

function readProgress(mode: Exclude<ChaseDataMode, 'live'>): Progress {
  const dataset = datasets[mode];
  try {
    const stored = window.sessionStorage.getItem(progressKey(mode));
    if (stored) {
      return JSON.parse(stored) as Progress;
    }
  } catch {
    // fall through to the dataset's start
  }
  return {
    phase: dataset.startsDrafting ? 'drafting' : 'none',
    rerollsLeft: dataset.draft.rerollsLeft,
  };
}

function writeProgress(mode: ChaseDataMode, progress: Progress) {
  window.sessionStorage.setItem(progressKey(mode), JSON.stringify(progress));
}

// resetChaseFixture puts a dataset back at its start.
export function resetChaseFixture(mode: ChaseDataMode) {
  window.sessionStorage.removeItem(progressKey(mode));
  window.localStorage.removeItem(storeKey(mode));
}

function currentRun(dataset: Dataset, progress: Progress): ChaseRun | null {
  switch (progress.phase) {
    case 'none':
      return null;
    case 'drafting':
      return { ...dataset.draft, rerollsLeft: progress.rerollsLeft };
    case 'finished':
      return dataset.finished;
    case 'submitted':
      return {
        ...dataset.finished,
        submitted: true,
        rank: 'rank' in dataset.submitted ? dataset.submitted.rank : null,
      };
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const notFound = () => json({ error: 'This game no longer exists. Start a new one.' }, 404);

function answer(mode: Exclude<ChaseDataMode, 'live'>, method: string, url: URL): Response {
  const dataset = datasets[mode];
  const progress = readProgress(mode);
  const path = url.pathname.replace(/^.*\/games\/chase/, '');
  const move = (next: Partial<Progress>) => {
    const updated = { ...progress, ...next };
    writeProgress(mode, updated);
    return json(currentRun(dataset, updated));
  };

  if (method === 'GET' && path === '/leagues') {
    return json({ target: TARGET, bowlersRequired: BOWLERS_REQUIRED, data: dataset.leagues });
  }
  if (method === 'GET' && path === '/leaderboard') {
    const period = (url.searchParams.get('period') ?? 'all') as ChasePeriod;
    return json({
      league: dataset.league,
      ...dataset.board(period, progress.phase === 'submitted'),
    });
  }
  if (method === 'POST' && path === '/runs') {
    return move({ phase: 'drafting', rerollsLeft: dataset.draft.rerollsLeft });
  }
  if (method === 'GET' && path.startsWith('/runs/')) {
    const current = currentRun(dataset, progress);
    return current ? json(current) : notFound();
  }
  if (progress.phase === 'none') {
    return notFound();
  }
  if (path.endsWith('/pick')) {
    return move({ phase: 'finished' });
  }
  if (path.endsWith('/reroll')) {
    return progress.rerollsLeft > 0
      ? move({ rerollsLeft: progress.rerollsLeft - 1 })
      : json({ error: 'You have no re-rolls left.' }, 409);
  }
  if (path.endsWith('/submit')) {
    return 'error' in dataset.submitted
      ? json({ error: dataset.submitted.error }, 409)
      : move({ phase: 'submitted' });
  }
  return json({ error: 'The requested resource was not found' }, 404);
}

// chaseDevFetch answers the game's API calls: from the API for live data,
// from the selected dataset otherwise.
export async function chaseDevFetch(input: RequestInfo | URL, init?: RequestInit) {
  const mode = chaseDataMode();
  if (mode === 'live') {
    return fetch(input, init);
  }
  const request = input instanceof Request ? input : new Request(input, init);
  // About what a nearby API takes, so loading states are seen.
  await new Promise((resolve) => setTimeout(resolve, 120));
  return answer(mode, request.method, new URL(request.url));
}

// A dataset keeps the browser's side of the game (the chosen league, the
// game in progress, the teams it submitted) under its own storage key, so
// real saved games are never touched.
function applyFixtureStore(mode: ChaseDataMode) {
  if (mode === 'live') {
    return;
  }
  const dataset = datasets[mode];
  const name = storeKey(mode);
  useGameStore.persist.setOptions({ name });
  if (window.localStorage.getItem(name)) {
    void useGameStore.persist.rehydrate();
    return;
  }
  useGameStore.setState({
    chaseLeague: dataset.league,
    chaseRunIds: dataset.startsDrafting ? { [dataset.league]: RUN_ID } : {},
    chaseSubmittedIds: { [dataset.league]: dataset.mineIds },
  });
}

if (typeof window !== 'undefined') {
  applyFixtureStore(chaseDataMode());
}
