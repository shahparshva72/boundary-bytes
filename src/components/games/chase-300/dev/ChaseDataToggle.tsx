'use client';

import {
  CHASE_DATA_MODES,
  CHASE_DATA_PARAM,
  type ChaseDataMode,
  chaseDataMode,
  resetChaseFixture,
} from '@/lib/games/chaseDevFixtures';

// Development only: switches Chase 300 between the API and the worst-case
// datasets in chaseDevFixtures.ts. The choice lives in the URL (?data=...),
// and picking a dataset reloads the page so it starts from a clean state.

const labels: Record<ChaseDataMode, string> = {
  live: 'Live data',
  worst: 'Worst case',
  empty: 'Empty',
  one: 'One',
  huge: '75 rows',
  'no-leagues': 'No leagues',
};

export default function ChaseDataToggle() {
  const active = chaseDataMode();

  const select = (mode: ChaseDataMode) => {
    const url = new URL(window.location.href);
    if (mode === 'live') {
      url.searchParams.delete(CHASE_DATA_PARAM);
    } else {
      url.searchParams.set(CHASE_DATA_PARAM, mode);
    }
    resetChaseFixture(mode);
    window.location.assign(url);
  };

  return (
    <div
      role="group"
      aria-label="Chase 300 test data"
      style={{
        position: 'fixed',
        bottom: 12,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 1000,
        display: 'flex',
        gap: 2,
        padding: 3,
        maxWidth: 'calc(100vw - 16px)',
        overflowX: 'auto',
        borderRadius: 9,
        background: '#e5e5e5',
        boxShadow: '0 1px 4px rgba(0, 0, 0, 0.25)',
        fontFamily: 'system-ui, sans-serif',
        fontSize: 12,
        lineHeight: '16px',
      }}
    >
      {CHASE_DATA_MODES.map((mode) => (
        <button
          key={mode}
          type="button"
          aria-pressed={mode === active}
          onClick={() => select(mode)}
          style={{
            padding: '4px 10px',
            border: 0,
            borderRadius: 6,
            whiteSpace: 'nowrap',
            cursor: 'pointer',
            color: '#171717',
            background: mode === active ? '#fff' : 'transparent',
            boxShadow: mode === active ? '0 1px 2px rgba(0, 0, 0, 0.2)' : 'none',
          }}
        >
          {labels[mode]}
        </button>
      ))}
    </div>
  );
}
