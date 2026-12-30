import { Link } from 'react-router';
import type { CaseSummaryDto } from '../../../shared/contract';
import { formatMoney, formatTime } from '../format';
import { useTeamName } from '../queries';
import { useUser } from '../session';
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
            {isAdmin && <th>Team</th>}
            <th>Trade</th>
            <th className="number">Amount</th>
            <th>Desk</th>
            <th>Created</th>
          </tr>
        </thead>
        <tbody>
          {cases.map((c) => (
            <tr key={c.id} className="row-link">
              <td data-label="Case">
                <Link to={`/cases/${encodeURIComponent(c.id)}`}>{c.id}</Link>
              </td>
              <td data-label="Status">
                <StatusBadge status={c.status} />
              </td>
              <td data-label="Client" className="strong wrap">
                {c.clientName}
              </td>
              {isAdmin && <td data-label="Team">{teamName(c.teamId)}</td>}
              <td data-label="Trade">
                {c.side === 'BUY' ? 'Buy' : 'Sell'} {c.asset}
              </td>
              <td data-label="Amount" className="number">
                {formatMoney(c.amount, c.currency)}
              </td>
              <td data-label="Desk">{c.deskName}</td>
              <td data-label="Created">
                <span>
                  {formatTime(c.createdAt)}
                  <small>by {c.createdBy.id === user.id ? 'you' : c.createdBy.name}</small>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
