import { useMutation } from '@tanstack/react-query';
import { NavLink, Outlet } from 'react-router';
import type { Role } from '../../../shared/contract';
import { api, ApiError } from '../api';
import { usePendingCount, useTeamName } from '../queries';
import { useUser } from '../session';
import { ROLE_WORDS } from '../words';

const LINKS: { to: string; label: string; icon: string; roles: Role[]; end?: boolean }[] = [
  {
    to: '/cases',
    label: 'Cases',
    icon: 'M4 6h16M4 12h16M4 18h10',
    roles: ['TRADER', 'APPROVER', 'ADMIN'],
    end: true,
  },
  {
    to: '/cases/new',
    label: 'New request',
    icon: 'M12 5v14M5 12h14',
    roles: ['TRADER', 'APPROVER'],
  },
  { to: '/approvals', label: 'Approvals', icon: 'M5 13l4 4L19 7', roles: ['APPROVER'] },
  {
    to: '/clients',
    label: 'Clients',
    icon: 'M4 20c0-4 3.5-6 8-6s8 2 8 6M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
    roles: ['TRADER', 'APPROVER', 'ADMIN'],
  },
  { to: '/import', label: 'Import', icon: 'M12 16V4M7 9l5-5 5 5M5 20h14', roles: ['ADMIN'] },
];

export function Layout() {
  const user = useUser();
  const teamName = useTeamName();
  const { data: pending } = usePendingCount(user.role === 'APPROVER');
  const signOut = useMutation({
    mutationFn: async () => {
      await api.signOut().catch((error: unknown) => {
        if (!(error instanceof ApiError && error.code === 'NOT_SIGNED_IN')) throw error;
      });
    },
    // Loading the page anew leaves nothing of this session in memory.
    onSuccess: () => window.location.assign('/sign-in'),
  });
  return (
    <div className="shell">
      <a className="skip-link" href="#content">
        Skip to the content
      </a>
      <header className="sidebar">
        <div className="brand">
          <img src="/favicon.svg" alt="" width="28" height="28" /> OTC Rescue
        </div>
        <nav className="main-nav" aria-label="Main">
          {LINKS.filter((link) => link.roles.includes(user.role)).map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end ?? false}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={link.icon} />
              </svg>
              <span>{link.label}</span>
              {link.to === '/approvals' && Boolean(pending) && (
                <span className="count" aria-label={`${pending} pending`}>
                  {pending}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="account">
          <div>
            <strong>{user.name}</strong>
            <span>
              {ROLE_WORDS[user.role]}
              {user.teamId && ` · ${teamName(user.teamId)}`}
            </span>
          </div>
          <button
            type="button"
            className="button button-dark"
            disabled={signOut.isPending}
            onClick={() => signOut.mutate()}
          >
            Sign out
          </button>
          {signOut.error && (
            <p className="account-error" role="alert">
              You are still signed in. {signOut.error.message}
            </p>
          )}
        </div>
      </header>
      <main id="content" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
