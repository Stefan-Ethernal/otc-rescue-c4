import {
  MutationCache,
  QueryCache,
  QueryClient,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { createContext, use } from 'react';
import type { UserDto } from '../../shared/contract';
import { api, ApiError } from './api';

const SESSION_KEY = ['session'];

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: forgetEndedSession }),
  mutationCache: new MutationCache({ onError: forgetEndedSession }),
  defaultOptions: {
    queries: {
      // An error with a code is an answer; asking again would give the same one.
      retry: (count, error) =>
        count < 2 && error instanceof ApiError && error.code === 'CONNECTION',
      // The browser may be wrong about being offline, and waiting for it would look like endless loading.
      networkMode: 'always',
    },
    mutations: { networkMode: 'always' },
  },
});

/** Any request may be the one that finds the session over. The person then signs in and comes back to the same place. */
function forgetEndedSession(error: Error): void {
  if (error instanceof ApiError && error.code === 'NOT_SIGNED_IN') {
    queryClient.setQueryData(SESSION_KEY, null);
  }
}

/** The person signed in, null when nobody is, undefined while that is not known yet. */
export function useSession() {
  const client = useQueryClient();
  return useQuery({
    queryKey: SESSION_KEY,
    queryFn: async () => {
      const before = client.getQueryData<UserDto | null>(SESSION_KEY);
      const user = await api.session().catch((error: unknown) => {
        if (error instanceof ApiError && error.code === 'NOT_SIGNED_IN') return null;
        throw error;
      });
      // Someone else signed in in another tab: nothing of the first person may stay on the screen.
      if (before && before.id !== user?.id) forgetData();
      return user;
    },
  });
}

export function startSession(user: UserDto): void {
  forgetData();
  queryClient.setQueryData(SESSION_KEY, user);
}

function forgetData(): void {
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== SESSION_KEY[0] });
}

export const UserContext = createContext<UserDto | null>(null);

/** The person signed in, on every page behind the sign-in. */
export function useUser(): UserDto {
  const user = use(UserContext);
  if (!user) throw new Error('useUser is used outside the signed-in part.');
  return user;
}
