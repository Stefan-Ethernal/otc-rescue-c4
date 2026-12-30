import { Link } from 'react-router';
import { Empty, PageHeader } from '../components/ui';
import { useUser } from '../session';
import { ROLE_WORDS } from '../words';

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" />
      <Empty title="There is nothing at this address.">
        <p>
          <Link to="/cases">Go to the cases</Link>
        </p>
      </Empty>
    </>
  );
}

export function ForbiddenPage() {
  const user = useUser();
  return (
    <>
      <PageHeader title="Not for your role" />
      <Empty title="You cannot use this page.">
        <p>
          You are signed in as {user.name}, {ROLE_WORDS[user.role].toLowerCase()}.{' '}
          <Link to="/cases">Go to the cases</Link>
        </p>
      </Empty>
    </>
  );
}
