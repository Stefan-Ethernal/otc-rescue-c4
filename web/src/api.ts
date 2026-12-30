import type {
  CaseDto,
  CasePage,
  CaseStatus,
  ClientDto,
  CreateCaseRequest,
  DeskDto,
  EligibilityDto,
  ErrorBody,
  ErrorCode,
  ImportLineError,
  ImportResult,
  IneligibilityReason,
  TeamDto,
  TeamMemberDto,
  TradeRequest,
  UserDto,
} from '../../shared/contract';

/** An error answered by the server, or `CONNECTION` when there was no usable answer at all. */
export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode | 'CONNECTION',
    message: string,
    private readonly details?: unknown,
  ) {
    super(message);
  }

  get reasons(): IneligibilityReason[] {
    return (this.details as { reasons?: IneligibilityReason[] } | undefined)?.reasons ?? [];
  }

  get lineErrors(): ImportLineError[] {
    return (this.details as { errors?: ImportLineError[] } | undefined)?.errors ?? [];
  }
}

async function send(method: string, path: string, body?: BodyInit, type?: string) {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      body,
      headers: type ? { 'Content-Type': type } : undefined,
    });
  } catch {
    throw new ApiError('CONNECTION', 'There is no connection to the server. Please try again.');
  }
  if (response.ok) return response;
  const error = (await response.json().catch(() => null)) as ErrorBody | null;
  if (!error?.code) {
    throw new ApiError(
      'CONNECTION',
      'The server cannot be reached at the moment. Please try again.',
    );
  }
  throw new ApiError(error.code, error.message, error.details);
}

async function read<T>(response: Promise<Response>): Promise<T> {
  try {
    return (await (await response).json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('CONNECTION', 'The connection broke off. Please try again.');
  }
}

const get = <T>(path: string) => read<T>(send('GET', path));
const post = <T>(path: string, body: unknown = {}) =>
  read<T>(send('POST', path, JSON.stringify(body), 'application/json'));

export interface CaseFilter {
  status?: CaseStatus | undefined;
  deskId?: string | undefined;
  q?: string | undefined;
  /** Only the cases that the person owns. */
  mine?: true | undefined;
}

function queryOf(values: object): string {
  const given = Object.entries(values).filter(([, v]) => v !== undefined && v !== '');
  return new URLSearchParams(given.map(([k, v]) => [k, String(v)])).toString();
}

const casePath = (id: string) => `/cases/${encodeURIComponent(id)}`;

export const api = {
  signIn: (email: string, password: string) => post<UserDto>('/session', { email, password }),
  signOut: () => send('DELETE', '/session'),
  session: () => get<UserDto>('/session'),
  teams: () => get<TeamDto[]>('/teams'),
  team: () => get<TeamMemberDto[]>('/team'),
  desks: () => get<DeskDto[]>('/desks'),
  clients: () => get<ClientDto[]>('/clients'),
  importClients: (file: ArrayBuffer) =>
    read<ImportResult>(send('POST', '/clients/import', file, 'text/csv')),
  eligibility: (request: TradeRequest) => post<EligibilityDto>('/eligibility', request),
  createCase: (request: CreateCaseRequest) => post<CaseDto>('/cases', request),
  cases: (filter: CaseFilter & { page: number; pageSize?: number }) =>
    get<CasePage>(`/cases?${queryOf(filter)}`),
  exportCases: async (filter: CaseFilter) =>
    (await send('GET', `/cases/export?${queryOf(filter)}`)).arrayBuffer(),
  case: (id: string) => get<CaseDto>(casePath(id)),
  approve: (id: string) => post<CaseDto>(`${casePath(id)}/approve`),
  reject: (id: string, reason: string) => post<CaseDto>(`${casePath(id)}/reject`, { reason }),
  settle: (id: string, amount: string, reference: string) =>
    post<CaseDto>(`${casePath(id)}/settle`, { amount, reference }),
  cancel: (id: string, reason?: string) =>
    post<CaseDto>(`${casePath(id)}/cancel`, reason ? { reason } : {}),
  handOver: (id: string, userId: string, note?: string) =>
    post<CaseDto>(`${casePath(id)}/handover`, { userId, ...(note ? { note } : {}) }),
};
