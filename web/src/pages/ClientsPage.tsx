import { useState } from 'react';
import { Link } from 'react-router';
import { searchKey } from '../../../shared/search';
import { Empty, Field, LoadError, Loading, PageHeader, Pagination } from '../components/ui';
import { formatDay } from '../format';
import { useClients, useTeamName } from '../queries';
import { useUser } from '../session';

const PAGE_SIZE = 50;

export function ClientsPage() {
  const user = useUser();
  const teamName = useTeamName();
  const isAdmin = user.role === 'ADMIN';
  const { data, error, refetch } = useClients();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const wanted = searchKey(search.trim());
  const found = data?.filter(
    (c) => searchKey(c.name).includes(wanted) || c.id.toLowerCase().includes(wanted),
  );
  return (
    <>
      <PageHeader
        title="Clients"
        intro={
          isAdmin
            ? 'The clients of both teams.'
            : 'The clients of your team. Without a valid consent nothing can be requested for a client.'
        }
      >
        {isAdmin && (
          <Link className="button button-primary" to="/import">
            Import clients
          </Link>
        )}
      </PageHeader>
      <div className="filters" role="search">
        <div className="grow">
          <Field label="Search">
            {(ids) => (
              <input
                {...ids}
                type="search"
                placeholder="Name or id"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
            )}
          </Field>
        </div>
      </div>
      {error && !data ? (
        <LoadError error={error} retry={() => void refetch()} />
      ) : !found ? (
        <Loading what="clients" />
      ) : found.length === 0 ? (
        <Empty title={wanted ? 'No client matches.' : 'There are no clients yet.'} />
      ) : (
        <>
          <div className="table-frame">
            <table className="cards-on-phone">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Id</th>
                  {isAdmin && <th>Team</th>}
                  <th>Jurisdiction</th>
                  <th>Consent</th>
                  {!isAdmin && <th>Action</th>}
                </tr>
              </thead>
              <tbody>
                {found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((client) => (
                  <tr key={client.id}>
                    <td data-label="Client" className="strong wrap">
                      {client.name}
                    </td>
                    <td data-label="Id" className="muted wrap">
                      {client.id}
                    </td>
                    {isAdmin && <td data-label="Team">{teamName(client.teamId)}</td>}
                    <td data-label="Jurisdiction">{client.jurisdiction}</td>
                    <td data-label="Consent">
                      {client.consentValid ? (
                        <span className="consent consent-valid">
                          Valid through {formatDay(client.consentExpiresOn)}
                        </span>
                      ) : (
                        <span className="consent consent-expired">
                          Expired after {formatDay(client.consentExpiresOn)}
                        </span>
                      )}
                    </td>
                    {!isAdmin && (
                      <td className="row-action">
                        {client.consentValid && (
                          <Link
                            to={`/cases/new?${new URLSearchParams({ clientId: client.id })}`}
                            aria-label={`New request for ${client.name}`}
                          >
                            New request
                          </Link>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={found.length} onChange={setPage} />
        </>
      )}
    </>
  );
}
