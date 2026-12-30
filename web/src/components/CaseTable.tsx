import { Link } from 'react-router';
import type { CaseSummaryDto } from '../../../shared/contract';
import { amountLeft, formatAmount, formatMoney, formatTime } from '../format';
import { useTeamName } from '../queries';
import { useUser } from '../session';
import { listNames } from '../words';
import { StatusBadge } from './ui';

/** Cases as a table; on a phone each row becomes a card. */
export function CaseTable({ cases }: { cases: CaseSummaryDto[] }) {
  const user = useUser();
  const teamName = useTeamName();
  const isAdmin = user.role === 'ADMIN';
  return (
    <div className="table-frame">
      <table className="cards-on-phone case-table">
        <thead>
          <tr>
            <th>Case</th>
            <th>Status</th>
            <th>Client</th>
            <th className="number">Amount</th>
            <th>Trade</th>
            <th>Desk</th>
            {isAdmin && <th>Team</th>}
            <th>Created</th>
          </tr>
        </thead>
        <tbody>
          {cases.map((c) => (
            <tr key={c.id} className="row-link">
              <td>
                <Link to={`/cases/${encodeURIComponent(c.id)}`}>{c.id}</Link>
              </td>
              <td>
                <StatusBadge status={c.status} />
                {c.status === 'PENDING' && (
                  <small className="approvals">
                    {c.approvals.length} of {c.approvalsNeeded}{' '}
                    {c.approvalsNeeded === 1 ? 'approval' : 'approvals'}
                    {c.approvals.length > 0 &&
                      `: ${listNames(c.approvals.map((a) => (a.by.id === user.id ? 'you' : a.by.name)))}`}
                  </small>
                )}
              </td>
              <td className="strong wrap">{c.clientName}</td>
              <td className="number amount">
                {formatMoney(c.amount, c.currency)}
                {c.status === 'PARTIALLY_SETTLED' && (
                  <small>
                    {formatAmount(c.settledAmount)} settled
                    <br />
                    {formatAmount(amountLeft(c.amount, c.settledAmount))} left
                  </small>
                )}
              </td>
              <td className="nowrap">
                {c.side === 'BUY' ? 'Buy' : 'Sell'} {c.asset}
              </td>
              <td>{c.deskName}</td>
              {isAdmin && <td>{teamName(c.teamId)}</td>}
              <td className="nowrap created">
                {formatTime(c.createdAt)}
                <small>by {c.createdBy.id === user.id ? 'you' : c.createdBy.name}</small>
                {c.owner.id !== c.createdBy.id && (
                  <small>now with {c.owner.id === user.id ? 'you' : c.owner.name}</small>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
