import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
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
import {
  amountLeft,
  centsOf,
  formatAmount,
  formatMoney,
  formatTime,
  parseTypedAmount,
} from '../format';
import { useCase, useCaseChanged, useDesks, useTeamName } from '../queries';
import { useUser } from '../session';
import { EVENT_WORDS, listNames, reasonSentence } from '../words';

type Action = 'approve' | 'reject' | 'settle' | 'cancel';

interface ActionWords {
  button: string;
  title: string;
  explanation: (c: CaseDto) => string;
  confirm: string;
  note?: { label: string; required: boolean };
  run: (c: CaseDto, note: string, amount: string) => Promise<CaseDto>;
}

const ACTIONS: Record<Action, ActionWords> = {
  approve: {
    button: 'Approve',
    title: 'Approve this case?',
    explanation: (c) =>
      'The consent and the desk are checked again now.' +
      (missingApprovals(c) > 1
        ? ' Yours is the first of two approvals: the case stays pending until a second approver has approved it.'
        : ''),
    confirm: 'Approve',
    run: ({ id }) => api.approve(id),
  },
  settle: {
    button: 'Settle',
    title: 'Settle this case',
    explanation: () =>
      'A settlement cannot be undone, and with the first one the case can no longer be cancelled.',
    confirm: 'Settle',
    note: { label: 'Reference of the settlement', required: true },
    run: ({ id }, note, amount) => api.settle(id, amount, note),
  },
  reject: {
    button: 'Reject',
    title: 'Reject this case?',
    explanation: () => 'A rejected case is final. Whoever created it sees your reason.',
    confirm: 'Reject',
    note: { label: 'Reason', required: true },
    run: ({ id }, note) => api.reject(id, note),
  },
  cancel: {
    button: 'Cancel case',
    title: 'Cancel this case?',
    explanation: () => 'A cancelled case is final.',
    confirm: 'Cancel the case',
    note: { label: 'Reason (optional)', required: false },
    run: ({ id }, note) => api.cancel(id, note),
  },
};

/** What the last step has led to. */
function doneWords(done: CaseEventType, c: CaseDto): string {
  switch (done) {
    case 'CREATED':
      return 'The case was created.';
    case 'APPROVED':
      return c.status === 'PENDING'
        ? 'Your approval is recorded. The case waits for one more.'
        : 'The case is approved.';
    case 'REJECTED':
      return 'The case is rejected.';
    case 'SETTLED':
      return c.status === 'PARTIALLY_SETTLED'
        ? `The settlement is recorded. ${formatMoney(leftOf(c), c.currency)} is left.`
        : 'The case is settled.';
    case 'CANCELLED':
      return 'The case is cancelled.';
  }
}

const missingApprovals = (c: CaseDto) =>
  c.status === 'PENDING' ? c.approvalsNeeded - c.approvals.length : 0;
const hasApproved = (c: CaseDto, user: UserDto) => c.approvals.some((a) => a.by.id === user.id);
const leftOf = (c: CaseDto) => amountLeft(c.amount, c.settledAmount);

/** What the server would let the person do. It decides itself; this only spares them the attempt. */
function actionsFor(c: CaseDto, user: UserDto): Action[] {
  if (user.role === 'ADMIN') return [];
  const isOwn = c.createdBy.id === user.id;
  const isApprover = user.role === 'APPROVER';
  const actions: Action[] = [];
  if (c.status === 'PENDING' && isApprover && !isOwn) {
    if (!hasApproved(c, user)) actions.push('approve');
    actions.push('reject');
  }
  if (c.status === 'APPROVED' || c.status === 'PARTIALLY_SETTLED') actions.push('settle');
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
      {done && isDoneCurrent && <Notice kind="success">{doneWords(done, c)}</Notice>}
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
          <Approvals c={c} />
          <Settled c={c} />
          {(waitingFor || actions.length > 0) && (
            <div className="case-actions">
              {waitingFor && <p>{waitingFor}</p>}
              <div>
                {actions.map((name) => (
                  <button
                    key={name}
                    type="button"
                    className={`button ${name === 'approve' || name === 'settle' ? 'button-primary' : 'button-danger'}`}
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
                <strong>
                  {EVENT_WORDS[event.type]}
                  {event.type === 'SETTLED' &&
                    `: ${formatMoney(settlementOf(c, index).amount, c.currency)}`}
                </strong>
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

/** The settlements and the events of this type tell of the same things in the same order. */
function settlementOf(c: CaseDto, eventIndex: number) {
  const before = c.events.slice(0, eventIndex).filter((e) => e.type === 'SETTLED').length;
  return c.settlements[before]!;
}

/** Who has approved and what is still missing. */
function Approvals({ c }: { c: CaseDto }) {
  const missing = missingApprovals(c);
  if (c.approvalsNeeded === 0) return null;
  const isOldRule = ['APPROVED', 'PARTIALLY_SETTLED', 'SETTLED'].includes(c.status);
  const excluded = [c.createdBy, ...c.approvals.map((a) => a.by)].map((p) => p.name);
  return (
    <section className="progress" aria-label="Approvals">
      <h2>
        Approvals
        <span>
          {c.approvals.length} of {c.approvalsNeeded}
        </span>
      </h2>
      <ul className="approval-list">
        {c.approvals.map((approval) => (
          <li key={approval.by.id} className="is-given">
            <strong>{approval.by.name}</strong>
            <span className="muted">{formatTime(approval.at)}</span>
          </li>
        ))}
        {missing > 0 && (
          <li>
            <strong>
              {missing === 1 ? 'One approval is missing' : 'Two approvals are missing'}
            </strong>
            <span className="muted">
              {missing === 1 ? 'From an approver' : 'From two approvers'} of the team other than{' '}
              {listNames(excluded)}
            </span>
          </li>
        )}
      </ul>
      {isOldRule && c.approvals.length < c.approvalsNeeded && (
        <p className="muted">One approval was enough when this case was approved.</p>
      )}
    </section>
  );
}

/** How much is settled and how much is left. */
function Settled({ c }: { c: CaseDto }) {
  if (!['APPROVED', 'PARTIALLY_SETTLED', 'SETTLED'].includes(c.status)) return null;
  // Only for the width of the bar; the amounts themselves are never rounded.
  const percent = (Number(c.settledAmount) / Number(c.amount)) * 100;
  return (
    <section className="progress" aria-label="Settlement">
      <h2>Settlement</h2>
      <div className="progress-bar" aria-hidden="true">
        <div style={{ width: `${percent}%` }} />
      </div>
      <dl className="progress-amounts">
        <div>
          <dt>Settled</dt>
          <dd>{formatMoney(c.settledAmount, c.currency)}</dd>
        </div>
        <div>
          <dt>Left</dt>
          <dd>{formatMoney(leftOf(c), c.currency)}</dd>
        </div>
      </dl>
    </section>
  );
}

function nextStep(c: CaseDto, user: UserDto): string | null {
  const isOwn = c.createdBy.id === user.id;
  if (c.status === 'PENDING') {
    if (user.role === 'APPROVER') {
      if (isOwn) {
        return missingApprovals(c) > 1
          ? 'You created this case, so two other approvers of your team have to decide.'
          : 'You created this case, so another approver of your team has to decide.';
      }
      return hasApproved(c, user)
        ? 'You have approved this case. It waits for another approver of your team; until then you can still reject it.'
        : 'This case waits for your decision.';
    }
    return missingApprovals(c) > 1
      ? 'This case waits for two approvers of the team.'
      : c.approvals.length > 0
        ? 'This case waits for a second approver of the team.'
        : 'This case waits for an approver of the team.';
  }
  if (c.status === 'PARTIALLY_SETTLED') {
    return user.role === 'ADMIN'
      ? 'This case is settled in part and waits for the rest.'
      : 'Settle the rest, in one or more parts, each with its reference.';
  }
  if (c.status === 'APPROVED') {
    return user.role === 'ADMIN'
      ? 'This case is approved and waits for its settlement.'
      : 'Once the trade is done, settle the case with the reference of the settlement, as a whole or in parts.';
  }
  return null;
}

/** Whether it is open what the server has done. */
const isUnanswered = (error: unknown) =>
  error instanceof ApiError && (error.code === 'CONNECTION' || error.code === 'INTERNAL_ERROR');

/** A settlement that was sent without an answer coming back. `known` is how many settlements the page knew then. */
interface Attempt {
  known: number;
  amount: string;
  reference: string;
}

function wasRecorded({ known, amount, reference }: Attempt, current: CaseDto, user: UserDto) {
  return current.settlements
    .slice(known)
    .some(
      (s) =>
        s.by.id === user.id && s.reference === reference && centsOf(s.amount) === centsOf(amount),
    );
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
  const user = useUser();
  const words = ACTIONS[action];
  const caseChanged = useCaseChanged();
  const { data: desks } = useDesks();
  const [note, setNote] = useState('');
  // Stays as it was shown when others settle a part meanwhile: nobody confirms an amount that they did not see.
  const [typedAmount, setTypedAmount] = useState(() => formatAmount(leftOf(c)));
  const [showProblem, setShowProblem] = useState(false);
  const unanswered = useRef<Attempt | null>(null);
  const amount = action === 'settle' ? parseTypedAmount(typedAmount) : null;
  const run = useMutation({
    mutationFn: async () => {
      if (action !== 'settle') return words.run(c, note.trim(), '');
      // The answer to the last attempt got lost. If the server did settle then, settling again would count twice.
      if (unanswered.current) {
        const current = await api.case(c.id);
        if (wasRecorded(unanswered.current, current, user)) return current;
      }
      unanswered.current = {
        known: c.settlements.length,
        amount: amount!,
        reference: note.trim(),
      };
      try {
        return await words.run(c, note.trim(), amount!);
      } catch (error) {
        if (!isUnanswered(error)) unanswered.current = null;
        throw error;
      }
    },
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
  const isOver =
    error instanceof ApiError &&
    (error.code === 'INVALID_STATE' || error.code === 'ALREADY_APPROVED');
  const amountProblem =
    action !== 'settle'
      ? undefined
      : !amount
        ? 'Write the amount like 600,000.00, more than zero.'
        : centsOf(amount) > centsOf(leftOf(c))
          ? `Only ${formatMoney(leftOf(c), c.currency)} is left.`
          : undefined;

  return (
    <Dialog title={words.title} busy={run.isPending} onClose={onClose}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setShowProblem(true);
          // After a lost answer, less may be left because of this very settlement. Then trying again finds that out.
          const isAmountFine = !amountProblem || (amount && unanswered.current);
          if (!isMissing && isAmountFine && !run.isPending) run.mutate();
        }}
      >
        <p>
          <strong>{c.id}</strong>: {c.clientName}, {c.side === 'BUY' ? 'buy' : 'sell'} {c.asset} for{' '}
          {formatMoney(c.amount, c.currency)} with {c.deskName}. {words.explanation(c)}
        </p>
        {action === 'settle' && !isOver && (
          <Field
            label={`Amount in ${c.currency}`}
            hint={`${formatMoney(leftOf(c), c.currency)} is left. Enter less to settle a part.`}
            error={showProblem ? amountProblem : undefined}
          >
            {(ids) => (
              <input
                {...ids}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                className="number"
                value={typedAmount}
                onChange={(event) => setTypedAmount(event.target.value)}
                onBlur={() => {
                  if (amount) setTypedAmount(formatAmount(amount));
                }}
              />
            )}
          </Field>
        )}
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
              <p>
                {error.message}
                {action === 'settle' &&
                  isUnanswered(error) &&
                  ' It is safe: it cannot settle the same twice.'}
              </p>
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
