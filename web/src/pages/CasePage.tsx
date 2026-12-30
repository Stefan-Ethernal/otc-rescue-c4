import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import {
  type CaseDto,
  type CaseEventType,
  NOTE_MAX_LENGTH,
  type UserDto,
} from '../../../shared/contract';
import { api, ApiError } from '../api';
import {
  Dialog,
  Empty,
  Facts,
  Field,
  LoadError,
  Loading,
  Notice,
  PageHeader,
  StatusBadge,
} from '../components/ui';
import { formatMoney, formatTime } from '../format';
import { useCase, useCaseChanged, useDesks, useTeamName } from '../queries';
import { useUser } from '../session';
import { EVENT_WORDS, reasonSentence } from '../words';

type Action = 'approve' | 'reject' | 'settle' | 'cancel';

interface ActionWords {
  button: string;
  title: string;
  explanation: string;
  confirm: string;
  note?: { label: string; required: boolean };
  run: (id: string, note: string) => Promise<CaseDto>;
}

const ACTIONS: Record<Action, ActionWords> = {
  approve: {
    button: 'Approve',
    title: 'Approve this case?',
    explanation: 'The consent and the desk are checked again now.',
    confirm: 'Approve',
    run: (id) => api.approve(id),
  },
  settle: {
    button: 'Settle',
    title: 'Settle this case',
    explanation: 'A settled case is final.',
    confirm: 'Settle',
    note: { label: 'Reference of the settlement', required: true },
    run: (id, note) => api.settle(id, note),
  },
  reject: {
    button: 'Reject',
    title: 'Reject this case?',
    explanation: 'A rejected case is final. Whoever created it sees your reason.',
    confirm: 'Reject',
    note: { label: 'Reason', required: true },
    run: (id, note) => api.reject(id, note),
  },
  cancel: {
    button: 'Cancel case',
    title: 'Cancel this case?',
    explanation: 'A cancelled case is final.',
    confirm: 'Cancel the case',
    note: { label: 'Reason (optional)', required: false },
    run: (id, note) => api.cancel(id, note),
  },
};

const DONE_WORDS: Record<CaseEventType, string> = {
  CREATED: 'The case was created.',
  APPROVED: 'The case is approved.',
  REJECTED: 'The case is rejected.',
  SETTLED: 'The case is settled.',
  CANCELLED: 'The case is cancelled.',
};

/** What the server would let the person do. It decides itself; this only spares them the attempt. */
function actionsFor(c: CaseDto, user: UserDto): Action[] {
  if (user.role === 'ADMIN') return [];
  const isOwn = c.createdBy.id === user.id;
  const isApprover = user.role === 'APPROVER';
  const actions: Action[] = [];
  if (c.status === 'PENDING' && isApprover && !isOwn) actions.push('approve', 'reject');
  if (c.status === 'APPROVED') actions.push('settle');
  if ((c.status === 'PENDING' || c.status === 'APPROVED') && (isApprover || isOwn)) {
    actions.push('cancel');
  }
  return actions;
}

export function CasePage() {
  const { id = '' } = useParams();
  const { data, error, refetch } = useCase(id);
  if (error instanceof ApiError && error.code === 'NOT_FOUND') {
    return (
      <>
        <PageHeader title="Case not found" />
        <Empty title={`There is no case ${id} for you.`}>
          <p>
            The number may be wrong, or the case belongs to another team.{' '}
            <Link to="/cases">Go to the cases</Link>
          </p>
        </Empty>
      </>
    );
  }
  if (data) return <CaseView key={data.id} c={data} />;
  return error ? (
    <LoadError error={error} retry={() => void refetch()} />
  ) : (
    <Loading what="the case" />
  );
}

function CaseView({ c }: { c: CaseDto }) {
  const user = useUser();
  const teamName = useTeamName();
  const location = useLocation();
  const [action, setAction] = useState<Action | null>(null);
  const [done, setDone] = useState<CaseEventType | null>(
    (location.state as { done?: CaseEventType } | null)?.done ?? null,
  );
  const actions = actionsFor(c, user);
  // Someone else may have moved the case on since; then the message would contradict the page.
  const isDoneCurrent = done === c.events.at(-1)?.type;
  const waitingFor = nextStep(c, user);

  return (
    <>
      <Link className="back-link" to="/cases">
        ← All cases
      </Link>
      <PageHeader title={c.id} intro={<StatusBadge status={c.status} />} />
      {done && isDoneCurrent && <Notice kind="success">{DONE_WORDS[done]}</Notice>}
      <div className="columns columns-case">
        <section className="card">
          <p className="case-amount">
            {c.side === 'BUY' ? 'Buy' : 'Sell'} {c.asset}
            <strong>{formatMoney(c.amount, c.currency)}</strong>
          </p>
          <Facts
            items={[
              ['Client', c.clientName],
              ['Desk', c.deskName],
              ['Fee', `${formatMoney(c.feeAmount, c.currency)} (${c.feePct}%)`],
              ['Team', teamName(c.teamId)],
              ['Created', `${formatTime(c.createdAt)} by ${c.createdBy.name}`],
            ]}
          />
          {(waitingFor || actions.length > 0) && (
            <div className="case-actions">
              {waitingFor && <p>{waitingFor}</p>}
              <div>
                {actions.map((name, index) => (
                  <button
                    key={name}
                    type="button"
                    className={`button${index === 0 && name !== 'cancel' ? ' button-primary' : name === 'cancel' || name === 'reject' ? ' button-danger' : ''}`}
                    onClick={() => setAction(name)}
                  >
                    {ACTIONS[name].button}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
        <section className="card">
          <h2>History</h2>
          <ol className="history">
            {c.events.map((event, index) => (
              <li key={index} className={`event event-${event.type.toLowerCase()}`}>
                <strong>{EVENT_WORDS[event.type]}</strong>
                <span className="muted">
                  {formatTime(event.at)} · {event.by.name}
                </span>
                {event.note && (
                  <blockquote>
                    <span className="muted">
                      {event.type === 'SETTLED' ? 'Reference: ' : 'Reason: '}
                    </span>
                    {event.note}
                  </blockquote>
                )}
              </li>
            ))}
          </ol>
        </section>
      </div>
      {action && (
        <ActionDialog
          c={c}
          action={action}
          onClose={() => setAction(null)}
          onDone={(changed) => {
            setAction(null);
            setDone(changed.events.at(-1)!.type);
          }}
        />
      )}
    </>
  );
}

function nextStep(c: CaseDto, user: UserDto): string | null {
  const isOwn = c.createdBy.id === user.id;
  if (c.status === 'PENDING') {
    if (user.role === 'APPROVER') {
      return isOwn
        ? 'You created this case, so another approver of your team has to decide.'
        : 'This case waits for your decision.';
    }
    return 'This case waits for an approver of the team.';
  }
  if (c.status === 'APPROVED') {
    return user.role === 'ADMIN'
      ? 'This case is approved and waits for its settlement.'
      : 'Once the trade is done, settle the case with the reference of the settlement.';
  }
  return null;
}

function ActionDialog({
  c,
  action,
  onClose,
  onDone,
}: {
  c: CaseDto;
  action: Action;
  onClose: () => void;
  onDone: (changed: CaseDto) => void;
}) {
  const words = ACTIONS[action];
  const caseChanged = useCaseChanged();
  const { data: desks } = useDesks();
  const [note, setNote] = useState('');
  const [showProblem, setShowProblem] = useState(false);
  const run = useMutation({
    mutationFn: () => words.run(c.id, note.trim()),
    onSuccess: (changed) => {
      caseChanged(changed);
      onDone(changed);
    },
    // The usual cause is that the case is no longer what the page shows.
    onError: () => caseChanged(),
  });
  const isMissing = Boolean(words.note?.required) && note.trim() === '';
  const { error } = run;
  const reasons = error instanceof ApiError ? error.reasons : [];
  const isOver = error instanceof ApiError && error.code === 'INVALID_STATE';

  return (
    <Dialog title={words.title} busy={run.isPending} onClose={onClose}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setShowProblem(true);
          if (!isMissing && !run.isPending) run.mutate();
        }}
      >
        <p>
          <strong>{c.id}</strong>: {c.clientName}, {c.side === 'BUY' ? 'buy' : 'sell'} {c.asset} for{' '}
          {formatMoney(c.amount, c.currency)} with {c.deskName}. {words.explanation}
        </p>
        {words.note && !isOver && (
          <Field
            label={words.note.label}
            error={showProblem && isMissing ? 'Please fill this in.' : undefined}
          >
            {(ids) => (
              <textarea
                {...ids}
                rows={action === 'settle' ? 1 : 3}
                maxLength={NOTE_MAX_LENGTH}
                autoFocus
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            )}
          </Field>
        )}
        {error && (
          <Notice
            kind="error"
            title={action === 'approve' && !isOver ? 'The case was not approved.' : undefined}
          >
            {reasons.length > 0 ? (
              <>
                <p>{c.deskName} cannot take the trade now, so the case stays pending:</p>
                <ul>
                  {reasons.map((reason) => (
                    <li key={reason}>
                      {reasonSentence(
                        reason,
                        desks?.find((d) => d.id === c.deskId),
                        { currency: c.currency, jurisdiction: undefined },
                      )}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              error.message
            )}
          </Notice>
        )}
        <div className="dialog-actions">
          <button type="button" className="button" disabled={run.isPending} onClick={onClose}>
            {isOver ? 'Close' : 'Back'}
          </button>
          {!isOver && (
            <button
              type="submit"
              className={`button ${action === 'reject' || action === 'cancel' ? 'button-danger-solid' : 'button-primary'}`}
              disabled={run.isPending}
            >
              {run.isPending ? 'Please wait…' : words.confirm}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
