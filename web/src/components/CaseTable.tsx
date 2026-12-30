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
              </td>
              <td className="strong wrap">{c.clientName}</td>
              <td className="number amount">{formatMoney(c.amount, c.currency)}</td>
              <td className="nowrap">
                {c.side === 'BUY' ? 'Buy' : 'Sell'} {c.asset}
              </td>
              <td>{c.deskName}</td>
              {isAdmin && <td>{teamName(c.teamId)}</td>}
              <td className="nowrap created">
                {formatTime(c.createdAt)}
                <small>by {c.createdBy.id === user.id ? 'you' : c.createdBy.name}</small>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
