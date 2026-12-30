import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CaseDto, TradeRequest } from '../../shared/contract';
import { api, type CaseFilter } from './api';

/** Others work on the same cases, so what is on the screen is refreshed now and then. */
const REFRESH_MS = 20_000;

export const useDesks = () =>
  useQuery({ queryKey: ['desks'], queryFn: api.desks, staleTime: 5 * 60_000 });

export const useClients = () => useQuery({ queryKey: ['clients'], queryFn: api.clients });

/** The traders and approvers of the own team. */
export const useTeam = (enabled: boolean) =>
  useQuery({ queryKey: ['team'], queryFn: api.team, enabled });

/** The name of a team by its id. */
export function useTeamName(): (id: string) => string {
  const { data } = useQuery({ queryKey: ['teams'], queryFn: api.teams, staleTime: Infinity });
  return (id) => data?.find((team) => team.id === id)?.name ?? '';
}

export const useCases = (filter: CaseFilter & { page: number }) =>
  useQuery({
    queryKey: ['cases', 'list', filter],
    queryFn: () => api.cases(filter),
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_MS,
  });

export const useCase = (id: string) =>
  useQuery({
    queryKey: ['cases', 'one', id],
    queryFn: () => api.case(id),
    refetchInterval: (query) => (query.state.error ? false : REFRESH_MS),
  });

export const usePendingCount = (enabled: boolean) =>
  useQuery({
    queryKey: ['cases', 'pending-count'],
    queryFn: async () => (await api.cases({ status: 'PENDING', page: 1, pageSize: 1 })).total,
    refetchInterval: REFRESH_MS,
    enabled,
  });

export const useEligibility = (request: TradeRequest | null) =>
  useQuery({
    queryKey: ['eligibility', request],
    queryFn: () => api.eligibility(request!),
    enabled: request !== null,
    // The answer depends on the time and on what others do. An old one is never shown as if it were new.
    gcTime: 0,
  });

/** Takes over a case that the server just answered, and lets every list be read again. */
export function useCaseChanged() {
  const client = useQueryClient();
  return (changed?: CaseDto) => {
    if (changed) client.setQueryData(['cases', 'one', changed.id], changed);
    void client.invalidateQueries({ queryKey: ['cases'] });
  };
}
