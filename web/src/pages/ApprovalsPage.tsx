import { useSearchParams } from 'react-router';
import type { CaseSummaryDto } from '../../../shared/contract';
import { CaseTable } from '../components/CaseTable';
import { Empty, LoadError, Loading, PageHeader, Pagination } from '../components/ui';
import { useCases } from '../queries';
import { useUser } from '../session';

export function ApprovalsPage() {
  const user = useUser();
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1);
  const { data, error, refetch } = useCases({ status: 'PENDING', page });

  const isOwn = (c: CaseSummaryDto) => c.createdBy.id === user.id;
  const toDecide = data?.items.filter((c) => !isOwn(c)) ?? [];
  const own = data?.items.filter(isOwn) ?? [];
  return (
    <>
      <PageHeader
        title="Approvals"
        intro="Cases above 500,000.00 wait here for an approver. Open one to approve or reject it."
      />
      {error && !data ? (
        <LoadError error={error} retry={() => void refetch()} />
      ) : !data ? (
        <Loading what="cases" />
      ) : (
        <>
          {toDecide.length > 0 ? (
            <CaseTable cases={toDecide} />
          ) : (
            <Empty
              title={
                data.total > own.length ? 'Nothing for you on this page.' : 'Nothing waits for you.'
              }
            >
              <p>New cases that need an approval appear here by themselves.</p>
            </Empty>
          )}
          {own.length > 0 && (
            <section className="section">
              <h2>Created by you</h2>
              <p className="muted">Another approver of your team has to decide on these.</p>
              <CaseTable cases={own} />
            </section>
          )}
          <Pagination
            {...data}
            onChange={(to) => setParams(to === 1 ? {} : { page: String(to) })}
          />
        </>
      )}
    </>
  );
}
