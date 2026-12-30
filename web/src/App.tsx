import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import type { Role } from '../../shared/contract';
import { Layout } from './components/Layout';
import { Loading, LoadError } from './components/ui';
import { ApprovalsPage } from './pages/ApprovalsPage';
import { CasePage } from './pages/CasePage';
import { CasesPage } from './pages/CasesPage';
import { ClientsPage } from './pages/ClientsPage';
import { ImportPage } from './pages/ImportPage';
import { ForbiddenPage, NotFoundPage } from './pages/MessagePages';
import { NewRequestPage } from './pages/NewRequestPage';
import { SignInPage } from './pages/SignInPage';
import { UserContext, useSession, useUser } from './session';

export function App() {
  return (
    <Routes>
      <Route path="/sign-in" element={<SignInPage />} />
      <Route element={<SignedIn />}>
        <Route index element={<Navigate to="/cases" replace />} />
        <Route path="/cases" element={<CasesPage />} />
        <Route
          path="/cases/new"
          element={
            <Only roles={['TRADER', 'APPROVER']}>
              <NewRequestPage />
            </Only>
          }
        />
        <Route path="/cases/:id" element={<CasePage />} />
        <Route
          path="/approvals"
          element={
            <Only roles={['APPROVER']}>
              <ApprovalsPage />
            </Only>
          }
        />
        <Route path="/clients" element={<ClientsPage />} />
        <Route
          path="/import"
          element={
            <Only roles={['ADMIN']}>
              <ImportPage />
            </Only>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

/** Everything behind the sign-in. Who is not signed in goes there first and comes back to the same address. */
function SignedIn() {
  const { data: user, error, refetch } = useSession();
  const { pathname, search } = useLocation();
  if (user === null) {
    const next = pathname === '/' ? '' : `?${new URLSearchParams({ next: pathname + search })}`;
    return <Navigate to={`/sign-in${next}`} replace />;
  }
  if (!user) {
    return (
      <div className="alone">
        {error ? (
          <LoadError error={error} retry={() => void refetch()} />
        ) : (
          <Loading what="OTC Rescue" />
        )}
      </div>
    );
  }
  return (
    <UserContext value={user}>
      <Layout key={user.id} />
    </UserContext>
  );
}

function Only({ roles, children }: { roles: Role[]; children: ReactNode }) {
  return roles.includes(useUser().role) ? children : <ForbiddenPage />;
}
