import { useSearchParams } from 'react-router';
import {
  APPROVAL_THRESHOLD,
  type CaseSummaryDto,
  SECOND_APPROVAL_THRESHOLD,
} from '../../../shared/contract';
import { CaseTable } from '../components/CaseTable';
import { Empty, LoadError, Loading, PageHeader, Pagination } from '../components/ui';
import { formatAmount } from '../format';
import { hasEverOwned } from '../ownership';
import { useCases } from '../queries';
import { useUser } from '../session';

export function ApprovalsPage() {
  const user = useUser();
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1);
  const { data, error, refetch } = useCases({ status: 'PENDING', page });

  const isOwn = (c: CaseSummaryDto) => hasEverOwned(c, user.id);
  const isApproved = (c: CaseSummaryDto) => c.approvals.some((a) => a.by.id === user.id);
  const toDecide = data?.items.filter((c) => !isOwn(c) && !isApproved(c)) ?? [];
  const approved = data?.items.filter(isApproved) ?? [];
  const own = data?.items.filter(isOwn) ?? [];
  return (
    <>
      <PageHeader
        title="Approvals"
        intro={`Cases above ${formatAmount(APPROVAL_THRESHOLD)} wait here for an approver, those above ${formatAmount(SECOND_APPROVAL_THRESHOLD)} for two. Open one to approve or reject it.`}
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
                data.total > own.length + approved.length
                  ? 'Nothing for you on this page.'
                  : 'Nothing waits for you.'
              }
            >
              <p>New cases that need an approval appear here by themselves.</p>
            </Empty>
          )}
          {approved.length > 0 && (
            <section className="section">
              <h2>Approved by you</h2>
              <p className="muted">These wait for the approval of another approver of your team.</p>
              <CaseTable cases={approved} />
            </section>
          )}
          {own.length > 0 && (
            <section className="section">
              <h2>Created or owned by you</h2>
              <p className="muted">
                You own these or have owned them, so another approver of your team has to decide.
              </p>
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
