import { useMutation } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  APPROVAL_THRESHOLD,
  ASSETS,
  type ClientDto,
  type DeskDto,
  type EligibleDesk,
  SECOND_APPROVAL_THRESHOLD,
  SIDES,
  type TradeRequest,
} from '../../../shared/contract';
import { api, ApiError } from '../api';
import { ClientPicker } from '../components/ClientPicker';
import {
  Dialog,
  Empty,
  Facts,
  Field,
  LoadError,
  Loading,
  Notice,
  PageHeader,
} from '../components/ui';
import { formatAmount, formatDay, formatMoney, formatTime, parseTypedAmount } from '../format';
import { useCaseChanged, useClients, useDesks, useEligibility } from '../queries';
import { forgetRequestId, requestIdFor } from '../request-id';
import { useUser } from '../session';
import { reasonSentence } from '../words';

const NAMES = ['clientId', 'side', 'asset', 'currency', 'amount'] as const;
type Entry = Record<(typeof NAMES)[number], string>;

export function NewRequestPage() {
  const clients = useClients();
  const desks = useDesks();
  const error = clients.error ?? desks.error;
  return (
    <>
      <PageHeader
        title="New request"
        intro="Enter the trade that failed and see which desks can take it."
      />
      {clients.data && desks.data ? (
        <NewRequest clients={clients.data} desks={desks.data} />
      ) : error ? (
        <LoadError
          error={error}
          retry={() => {
            void clients.refetch();
            void desks.refetch();
          }}
        />
      ) : (
        <Loading what="clients and desks" />
      )}
    </>
  );
}

function NewRequest({ clients, desks }: { clients: ClientDto[]; desks: DeskDto[] }) {
  // The address holds the trade that was checked last. So it survives a reload and signing in again.
  const [params, setParams] = useSearchParams();
  const checkedEntry = Object.fromEntries(NAMES.map((n) => [n, params.get(n) ?? ''])) as Entry;
  const [entry, setEntry] = useState<Entry>(checkedEntry);
  const [showProblems, setShowProblems] = useState(false);
  const [chosen, setChosen] = useState<EligibleDesk | null>(null);

  const currencies = [...new Set(desks.flatMap((d) => d.currencies))].sort();
  const problems = problemsOf(entry, clients);
  const checked = toRequest(checkedEntry, clients);
  const current = toRequest(entry, clients);
  const isCurrent = JSON.stringify(checked) === JSON.stringify(current);
  const eligibility = useEligibility(checked);

  const client = clients.find((c) => c.id === entry.clientId);
  const set = (name: keyof Entry) => (value: string) => setEntry({ ...entry, [name]: value });
  const problem = (name: keyof Entry) => (showProblems ? problems[name] : undefined);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setShowProblems(true);
    if (!current) return;
    if (isCurrent) void eligibility.refetch();
    else setParams({ ...current }, { replace: true });
  };

  return (
    <>
      <form className="card trade-form" onSubmit={submit} noValidate>
        <Field label="Client" error={problem('clientId')}>
          {(ids) => (
            <ClientPicker
              {...ids}
              clients={clients}
              value={entry.clientId}
              onChange={set('clientId')}
            />
          )}
        </Field>
        <Choice
          label="Side"
          options={SIDES.map((side) => ({ value: side, label: side === 'BUY' ? 'Buy' : 'Sell' }))}
          value={entry.side}
          onChange={set('side')}
          error={problem('side')}
        />
        <Choice
          label="Asset"
          options={ASSETS.map((asset) => ({ value: asset, label: asset }))}
          value={entry.asset}
          onChange={set('asset')}
          error={problem('asset')}
        />
        <Field label="Currency" error={problem('currency')}>
          {(ids) => (
            <select
              {...ids}
              value={entry.currency}
              onChange={(event) => set('currency')(event.target.value)}
            >
              <option value="">Choose</option>
              {currencies.map((currency) => (
                <option key={currency}>{currency}</option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Amount" error={problem('amount')}>
          {(ids) => (
            <input
              {...ids}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              className="number"
              placeholder="0.00"
              value={entry.amount}
              onChange={(event) => set('amount')(event.target.value)}
              onBlur={() => {
                const amount = parseTypedAmount(entry.amount);
                if (amount) set('amount')(formatAmount(amount));
              }}
            />
          )}
        </Field>
        {client && !client.consentValid ? (
          <Notice kind="error" title={`Nothing can be requested for ${client.name}.`}>
            The client’s consent was valid through {formatDay(client.consentExpiresOn)}. It has to
            be renewed first.
          </Notice>
        ) : (
          <button type="submit" className="button button-primary">
            {eligibility.isFetching ? 'Checking…' : 'Find desks'}
          </button>
        )}
      </form>

      {checked && !isCurrent && (
        <Notice kind="info">The trade has changed. Find desks again to see who can take it.</Notice>
      )}
      {checked && isCurrent && (
        <Results
          eligibility={eligibility}
          request={checked}
          jurisdiction={client?.jurisdiction}
          desks={desks}
          onChoose={setChosen}
        />
      )}
      {checked && chosen && client && (
        <ConfirmDialog
          request={checked}
          client={client}
          desk={chosen}
          desks={desks}
          onClose={() => {
            setChosen(null);
            void eligibility.refetch();
          }}
        />
      )}
    </>
  );
}

function Results({
  eligibility,
  request,
  jurisdiction,
  desks,
  onChoose,
}: {
  eligibility: ReturnType<typeof useEligibility>;
  request: TradeRequest;
  jurisdiction: string | undefined;
  desks: DeskDto[];
  onChoose: (desk: EligibleDesk) => void;
}) {
  const { data, error } = eligibility;
  if (error) return <LoadError error={error} retry={() => void eligibility.refetch()} />;
  if (!data) return <Loading what="desks" />;
  const { eligible, ineligible } = data;
  return (
    <div aria-live="polite">
      <section className="section">
        <div className="section-head">
          <h2>
            {eligible.length === 0
              ? 'No desk can take this trade now'
              : eligible.length === 1
                ? 'One desk can take this trade'
                : `${eligible.length} desks can take this trade`}
          </h2>
          <p className="muted">Checked {formatTime(data.asOf)}</p>
        </div>
        {eligible.length === 0 ? (
          <Empty title="Every desk has a reason against it.">
            <p>See below what stands in the way. A desk that is closed may take the trade later.</p>
          </Empty>
        ) : (
          <ul className="desks">
            {eligible.map((desk, index) => (
              <li key={desk.deskId} className="card desk">
                <div className="desk-name">
                  <h3>{desk.deskName}</h3>
                  {index === 0 && eligible.length > 1 && <span className="tag">Lowest fee</span>}
                </div>
                <div className="desk-fee">
                  <strong>{formatMoney(desk.feeAmount, request.currency)}</strong>
                  <span className="muted">Fee, {desk.feePct}% of the amount</span>
                </div>
                <button
                  type="button"
                  className={`button${index === 0 ? ' button-primary' : ''}`}
                  aria-label={`Choose ${desk.deskName}`}
                  onClick={() => onChoose(desk)}
                >
                  Choose
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {ineligible.length > 0 && (
        <section className="section">
          <h2>Cannot take it</h2>
          <ul className="desks">
            {ineligible.map((desk) => (
              <li key={desk.deskId} className="card desk desk-out">
                <h3>{desk.deskName}</h3>
                <ul>
                  {desk.reasons.map((reason) => (
                    <li key={reason}>
                      {reasonSentence(
                        reason,
                        desks.find((d) => d.id === desk.deskId),
                        { currency: request.currency, jurisdiction },
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function ConfirmDialog({
  request,
  client,
  desk,
  desks,
  onClose,
}: {
  request: TradeRequest;
  client: ClientDto;
  desk: EligibleDesk;
  desks: DeskDto[];
  onClose: () => void;
}) {
  const user = useUser();
  const navigate = useNavigate();
  const caseChanged = useCaseChanged();
  const order = { ...request, deskId: desk.deskId };
  const [requestId] = useState(() => requestIdFor(user.id, order));
  const create = useMutation({
    mutationFn: () => api.createCase({ ...order, requestId }),
    onSuccess: async (created) => {
      forgetRequestId(user.id, order);
      caseChanged(created);
      await navigate(`/cases/${created.id}`, { replace: true, state: { done: 'CREATED' } });
    },
  });

  const needsTwo = Number(request.amount) > Number(SECOND_APPROVAL_THRESHOLD);
  const needsApproval = Number(request.amount) > Number(APPROVAL_THRESHOLD);
  const { error } = create;
  const reasons = error instanceof ApiError ? error.reasons : [];
  // The rules said no: the same trade will not go through by trying again. Anything else may.
  const isRefused =
    error instanceof ApiError && error.code !== 'CONNECTION' && error.code !== 'INTERNAL_ERROR';
  return (
    <Dialog title="Confirm the request" busy={create.isPending} onClose={onClose}>
      <Facts
        items={[
          ['Client', client.name],
          ['Trade', `${request.side === 'BUY' ? 'Buy' : 'Sell'} ${request.asset}`],
          ['Amount', <strong>{formatMoney(request.amount, request.currency)}</strong>],
          ['Desk', desk.deskName],
          ['Fee', `${formatMoney(desk.feeAmount, request.currency)} (${desk.feePct}%)`],
        ]}
      />
      {!error && (
        <Notice kind="info">
          {needsTwo
            ? `Amounts above ${formatAmount(SECOND_APPROVAL_THRESHOLD)} need two approvals. The case waits until two approvers of your team, other than you, have approved it.`
            : needsApproval
              ? `Amounts above ${formatAmount(APPROVAL_THRESHOLD)} need an approval. The case waits until an approver of your team, other than you, has decided.`
              : 'No approval is needed. The case can be settled right away.'}
        </Notice>
      )}
      {error && (
        <Notice
          kind="error"
          title={isRefused ? 'No case was created.' : 'We could not confirm the request.'}
        >
          {reasons.length > 0 ? (
            <>
              <p>{desk.deskName} cannot take the trade any more:</p>
              <ul>
                {reasons.map((reason) => (
                  <li key={reason}>
                    {reasonSentence(
                      reason,
                      desks.find((d) => d.id === desk.deskId),
                      { currency: request.currency, jurisdiction: client.jurisdiction },
                    )}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>
              {error.message}
              {!isRefused && ' Trying again is safe: it cannot create a second case.'}
            </p>
          )}
        </Notice>
      )}
      <div className="dialog-actions">
        <button type="button" className="button" disabled={create.isPending} onClick={onClose}>
          Back
        </button>
        {!isRefused && (
          <button
            type="button"
            className="button button-primary"
            disabled={create.isPending}
            onClick={() => create.mutate()}
          >
            {create.isPending ? 'Creating…' : error ? 'Try again' : 'Create the case'}
          </button>
        )}
      </div>
    </Dialog>
  );
}

/** Few options, all visible at once. */
function Choice({
  label,
  options,
  value,
  onChange,
  error,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  error: string | undefined;
}) {
  const name = label.toLowerCase();
  return (
    <fieldset className="field choice" aria-describedby={error ? `${name}-error` : undefined}>
      <legend>{label}</legend>
      <div className="choice-options">
        {options.map((option) => (
          <label key={option.value}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      {error && (
        <p className="field-error" id={`${name}-error`}>
          {error}
        </p>
      )}
    </fieldset>
  );
}

function problemsOf(entry: Entry, clients: ClientDto[]): Partial<Entry> {
  const problems: Partial<Entry> = {};
  if (!clients.some((c) => c.id === entry.clientId))
    problems.clientId = 'Choose a client from the list.';
  if (!SIDES.some((s) => s === entry.side)) problems.side = 'Choose a side.';
  if (!ASSETS.some((a) => a === entry.asset)) problems.asset = 'Choose an asset.';
  if (!/^[A-Z]{3}$/.test(entry.currency)) problems.currency = 'Choose a currency.';
  if (!parseTypedAmount(entry.amount)) {
    problems.amount = entry.amount.trim()
      ? 'Write the amount like 600,000.00, more than zero and with up to 12 digits.'
      : 'Enter an amount.';
  }
  return problems;
}

/** The entry as the API takes it, or null while something is missing. */
function toRequest(entry: Entry, clients: ClientDto[]): TradeRequest | null {
  if (Object.keys(problemsOf(entry, clients)).length > 0) return null;
  if (!clients.find((c) => c.id === entry.clientId)?.consentValid) return null;
  return {
    clientId: entry.clientId,
    side: entry.side as TradeRequest['side'],
    asset: entry.asset as TradeRequest['asset'],
    currency: entry.currency,
    amount: normalised(parseTypedAmount(entry.amount)!),
  };
}

/** `0600000.5` and `600,000.50` are the same trade and must be recognised as such. */
function normalised(amount: string): string {
  const [whole = '', fraction = ''] = amount.split('.');
  return `${whole.replace(/^0+(?=\d)/, '')}.${fraction.padEnd(2, '0')}`;
}
