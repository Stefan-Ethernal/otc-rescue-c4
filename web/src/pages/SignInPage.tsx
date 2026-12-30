import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { api } from '../api';
import { Field, Notice } from '../components/ui';
import { startSession, useSession } from '../session';

export function SignInPage() {
  const [params] = useSearchParams();
  const { data: user } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const signIn = useMutation({
    mutationFn: () => api.signIn(email.trim(), password),
    onSuccess: startSession,
    onError: () => setPassword(''),
  });
  useEffect(() => {
    document.title = 'Sign in – OTC Rescue';
  }, []);

  const next = params.get('next');
  if (user) return <Navigate to={isOwnPath(next) ? next : '/cases'} replace />;
  return (
    <main className="sign-in">
      <section className="sign-in-card">
        <div className="brand">
          <img src="/favicon.svg" alt="" width="36" height="36" /> OTC Rescue
        </div>
        <h1>Sign in</h1>
        <p className="muted">
          {isOwnPath(next)
            ? 'Please sign in. You then get to the page you opened.'
            : 'Find another desk for a trade that failed, and follow it until it is settled.'}
        </p>
        {signIn.error && <Notice kind="error">{signIn.error.message}</Notice>}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!signIn.isPending) signIn.mutate();
          }}
        >
          <Field label="E-mail address">
            {(ids) => (
              <input
                {...ids}
                type="email"
                autoComplete="username"
                autoFocus
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            )}
          </Field>
          <Field label="Password">
            {(ids) => (
              <input
                {...ids}
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            )}
          </Field>
          <button type="submit" className="button button-primary" disabled={signIn.isPending}>
            {signIn.isPending ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  );
}

/** Whether the address is a place in this application, so that a link cannot lead somewhere else after signing in. */
function isOwnPath(path: string | null): path is string {
  return path !== null && /^\/(?![/\\])/.test(path);
}
