import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { CASE_STATUSES } from '../../../shared/contract';
import { api, type CaseFilter } from '../api';
import { CaseTable } from '../components/CaseTable';
import { Empty, Field, LoadError, Loading, Notice, PageHeader, Pagination } from '../components/ui';
import { useCases, useDesks } from '../queries';
import { useUser } from '../session';
import { STATUS_WORDS } from '../words';

const SEARCH_DELAY_MS = 250;

export function CasesPage() {
  const user = useUser();
  const [params, setParams] = useSearchParams();
  const { data: desks } = useDesks();

  // The address holds the filters, so that a list can be sent as a link and the way back leads to the same one.
  const filter: CaseFilter = {
    status: CASE_STATUSES.find((s) => s === params.get('status')),
    deskId: params.get('deskId') ?? undefined,
    q: params.get('q') ?? undefined,
    mine: params.get('mine') === 'true' || undefined,
  };
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1);
  const { data, error, refetch, isPlaceholderData } = useCases({ ...filter, page });

  const change = (changes: Record<string, string>) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('page');
        for (const [name, value] of Object.entries(changes)) {
          if (value) next.set(name, value);
          else next.delete(name);
        }
        return next;
      },
      { replace: !('page' in changes) },
    );
  };

  const isNarrowed = Boolean(filter.status ?? filter.deskId ?? filter.q ?? filter.mine);
  const mayRequest = user.role !== 'ADMIN';
  return (
    <>
      <PageHeader
        title="Cases"
        intro={user.role === 'ADMIN' ? 'The cases of both teams.' : 'The cases of your team.'}
      >
        <ExportButton filter={filter} />
        {mayRequest && (
          <Link className="button button-primary" to="/cases/new">
            New request
          </Link>
        )}
      </PageHeader>
      <div className="filters" role="search">
        <SearchField value={filter.q ?? ''} onChange={(q) => change({ q })} />
        <Field label="Status">
          {(ids) => (
            <select
              {...ids}
              value={filter.status ?? ''}
              onChange={(event) => change({ status: event.target.value })}
            >
              <option value="">All statuses</option>
              {CASE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_WORDS[status]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Desk">
          {(ids) => (
            <select
              {...ids}
              value={filter.deskId ?? ''}
              onChange={(event) => change({ deskId: event.target.value })}
            >
              <option value="">All desks</option>
              {desks?.map((desk) => (
                <option key={desk.id} value={desk.id}>
                  {desk.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        {mayRequest && (
          <Field label="Owner">
            {(ids) => (
              <select
                {...ids}
                value={filter.mine ? 'true' : ''}
                onChange={(event) => change({ mine: event.target.value })}
              >
                <option value="">Whole team</option>
                <option value="true">Only me</option>
              </select>
            )}
          </Field>
        )}
        {isNarrowed && (
          <button
            type="button"
            className="button button-quiet"
            onClick={() => change({ q: '', status: '', deskId: '', mine: '' })}
          >
            Clear filters
          </button>
        )}
      </div>
      {error && !data ? (
        <LoadError error={error} retry={() => void refetch()} />
      ) : !data ? (
        <Loading what="cases" />
      ) : data.items.length > 0 ? (
        <div className={isPlaceholderData ? 'is-stale' : undefined}>
          {error && <Notice kind="warning">The list may be out of date. {error.message}</Notice>}
          <CaseTable cases={data.items} />
        </div>
      ) : data.total > 0 ? (
        <Empty title="This page is empty.">
          <p>The list has become shorter. Go back to an earlier page.</p>
        </Empty>
      ) : isNarrowed ? (
        <Empty title="No case matches.">
          <p>Search for part of a case number or of a client’s name, or clear the filters.</p>
        </Empty>
      ) : (
        <Empty title="There are no cases yet.">
          {mayRequest && (
            <p>
              When a trade failed, <Link to="/cases/new">look for another desk</Link>.
            </p>
          )}
        </Empty>
      )}
      {data && (
        <Pagination {...data} onChange={(to) => change({ page: to === 1 ? '' : String(to) })} />
      )}
    </>
  );
}

/** Searches while typing, but not for every letter. */
function SearchField({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const [typed, setTyped] = useState(value);
  const [shown, setShown] = useState(value);
  // The address changed by itself: the filters were cleared, or someone went back.
  if (shown !== value) {
    setShown(value);
    if (typed.trim() !== value) setTyped(value);
  }
  useEffect(() => {
    if (typed.trim() === value) return;
    const timer = setTimeout(() => onChange(typed.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  });
  return (
    <div className="grow">
      <Field label="Search">
        {(ids) => (
          <input
            {...ids}
            type="search"
            placeholder="Case number or client"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        )}
      </Field>
    </div>
  );
}

function ExportButton({ filter }: { filter: CaseFilter }) {
  const download = useMutation({
    mutationFn: () => api.exportCases(filter),
    onSuccess: (csv) => {
      // Excel takes a file for UTF-8 only with this mark at its start.
      const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `otc-rescue-cases-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    },
  });
  return (
    <>
      {download.error && (
        <span className="text-danger" role="alert">
          {download.error.message}
        </span>
      )}
      <button
        type="button"
        className="button"
        disabled={download.isPending}
        onClick={() => download.mutate()}
        title="All cases of the list as it is narrowed now, not only this page"
      >
        {download.isPending ? 'Preparing…' : 'Download CSV'}
      </button>
    </>
  );
}
