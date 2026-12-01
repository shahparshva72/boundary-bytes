'use client';

import dynamic from 'next/dynamic';
import { parseAsString, useQueryState } from 'nuqs';
import { useMemo } from 'react';
import { useLeagueContext } from '@/contexts/LeagueContext';
import {
  useRunRateTrend,
  useSeasons,
  useTeamAverages,
  useTeamRunRateProgression,
} from '@/hooks/useStatsAPI';
import { Card, Select, Spinner } from './ui';
import type { SelectOption } from './ui/Select';

const ChartLoading = () => (
  <div className="flex min-h-96 items-center justify-center p-6 text-sm font-bold text-black">
    Loading chart...
  </div>
);

const RunRateTrendChart = dynamic(() => import('@/components/RunRateTrendChart'), {
  ssr: false,
  loading: ChartLoading,
});
const LeagueRunRateTrendChart = dynamic(() => import('@/components/LeagueRunRateTrendChart'), {
  ssr: false,
  loading: ChartLoading,
});
const TeamRunRateProgressionChart = dynamic(
  () => import('@/components/TeamRunRateProgressionChart'),
  { ssr: false, loading: ChartLoading },
);

export default function TeamRunRateTab() {
  const { scopeDescription, singleLeague } = useLeagueContext();
  const { data: teamsData, isLoading: teamsLoading } = useTeamAverages();
  const { data: seasonsData, isLoading: seasonsLoading } = useSeasons();

  const [selectedTeamValue, setSelectedTeamValue] = useQueryState(
    'rrTeam',
    parseAsString.withOptions({ clearOnDefault: true }),
  );
  const [selectedSeasonValue, setSelectedSeasonValue] = useQueryState(
    'rrSeason',
    parseAsString.withOptions({ clearOnDefault: true }),
  );

  const teamOptions: SelectOption[] = useMemo(() => {
    if (!teamsData?.data) {
      return [];
    }
    return teamsData.data.map((t: { team: string }) => ({ value: t.team, label: t.team }));
  }, [teamsData]);

  const seasonOptions: SelectOption[] = useMemo(() => {
    if (!seasonsData?.seasons) {
      return [];
    }
    return seasonsData.seasons.map((s: string) => ({ value: s, label: s }));
  }, [seasonsData]);

  const selectedTeam = selectedTeamValue
    ? { value: selectedTeamValue, label: selectedTeamValue }
    : null;
  const selectedSeason = selectedSeasonValue
    ? { value: selectedSeasonValue, label: selectedSeasonValue }
    : null;

  const {
    data: progressionData,
    isLoading: progressionLoading,
    error: progressionError,
  } = useTeamRunRateProgression(selectedTeam?.value || '', selectedSeason?.value || '');

  const {
    data: trendData,
    isLoading: trendLoading,
    error: trendError,
  } = useRunRateTrend(selectedTeam?.value || null, !singleLeague);
  const trendIsByLeague = Boolean(trendData?.data?.[0]?.league);

  const isLoadingSelectors = teamsLoading || seasonsLoading;
  const description = `View team run rate progression per over and seasonal trends across ${scopeDescription}.`;

  return (
    <div className="flex flex-col gap-4 w-full mx-auto">
      <p className="text-xs sm:text-sm font-bold text-black bg-[#4ECDC4] px-3 py-1.5 border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] text-center">
        {description}
      </p>

      <div className="flex flex-col sm:flex-row gap-2 sm:gap-4">
        <div className="flex-1">
          <label
            htmlFor="team-runrate-team-select"
            className="block text-sm font-bold text-black mb-1"
          >
            Select Team
          </label>
          <Select
            instanceId="team-runrate-team-select"
            inputId="team-runrate-team-select"
            options={teamOptions}
            value={selectedTeam}
            onChange={(newValue) => setSelectedTeamValue(newValue?.value || null)}
            placeholder={isLoadingSelectors ? 'Loading...' : 'Select a team'}
            isLoading={teamsLoading}
            isClearable
          />
        </div>
        <div className="flex-1">
          <label
            htmlFor="team-runrate-season-select"
            className="block text-sm font-bold text-black mb-1"
          >
            Select Season
          </label>
          <Select
            instanceId="team-runrate-season-select"
            inputId="team-runrate-season-select"
            options={seasonOptions}
            value={selectedSeason}
            onChange={(newValue) => setSelectedSeasonValue(newValue?.value || null)}
            placeholder={isLoadingSelectors ? 'Loading...' : 'Select a season'}
            isLoading={seasonsLoading}
            isClearable
          />
        </div>
      </div>

      <Card className="p-2 sm:p-4">
        <h2 className="text-base sm:text-lg font-black text-black mb-2 uppercase">
          Per-Over Run Rate Progression
        </h2>
        {progressionLoading && (
          <div className="flex justify-center py-8">
            <Spinner size="md" color="#1a202c" />
          </div>
        )}
        {progressionError && (
          <p className="text-center font-bold text-black py-4">Failed to load progression data</p>
        )}
        {!progressionLoading &&
        !progressionError &&
        selectedTeam &&
        selectedSeason &&
        progressionData ? (
          <>
            <TeamRunRateProgressionChart
              data={progressionData.data}
              team={progressionData.team}
              season={progressionData.season}
            />
            <div className="mt-2 p-2 bg-[#FFED66] border-2 border-black">
              <p className="text-xs font-bold text-black">
                Based on {progressionData.metadata.totalInnings} innings across{' '}
                {progressionData.metadata.totalMatches} matches
              </p>
            </div>
          </>
        ) : (
          !progressionLoading &&
          !progressionError && (
            <div className="p-8 bg-white border-2 border-black">
              <p className="text-center font-bold text-black">
                Select a team and season to view per-over run rate progression
              </p>
            </div>
          )
        )}
      </Card>

      <Card className="p-2 sm:p-4">
        <h2 className="text-base sm:text-lg font-black text-black mb-2 uppercase">
          Run Rate Trend Over Seasons
        </h2>
        {trendLoading && (
          <div className="flex justify-center py-8">
            <Spinner size="md" color="#1a202c" />
          </div>
        )}
        {trendError && (
          <p className="text-center font-bold text-black py-4">Failed to load trend data</p>
        )}
        {!trendLoading && !trendError && trendData ? (
          <>
            {trendIsByLeague ? (
              <LeagueRunRateTrendChart data={trendData.data} />
            ) : (
              <>
                <RunRateTrendChart data={trendData.data} team={trendData.team} />
                <div className="mt-2 p-2 bg-[#FFED66] border-2 border-black">
                  <p className="text-xs font-bold text-black">
                    {trendData.team
                      ? `Showing ${trendData.team} run rate trend`
                      : 'Showing league-wide run rate trend'}{' '}
                    across {trendData.metadata.totalSeasons} seasons
                  </p>
                </div>
              </>
            )}
          </>
        ) : (
          !trendLoading &&
          !trendError && (
            <div className="p-8 bg-white border-2 border-black">
              <p className="text-center font-bold text-black">No trend data available</p>
            </div>
          )
        )}
      </Card>
    </div>
  );
}
