import { type CanActivate, type ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '../../shared/contract.js';
import { ApiError } from '../common/api-error.js';
import { type AppRequest, timeOf } from '../common/request.js';
import { AuthService } from './auth.service.js';

export const SESSION_COOKIE = 'otc_session';

const PUBLIC = 'public';
const ROLES = 'roles';

/** Anyone may call the route. All others need a session. */
export const Public = () => SetMetadata(PUBLIC, true);
/** Only these roles may call the route. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

/** Guards every route: first the session (401), then the role (403), before anything else is looked at. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AppRequest>();
    const now = timeOf(request);
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean | undefined>(PUBLIC, targets)) return true;

    const token = readCookie(request.headers.cookie, SESSION_COOKIE);
    const user = token ? await this.auth.findUser(token, now) : null;
    if (!token || !user) throw new ApiError('NOT_SIGNED_IN', 'Please sign in.');

    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, targets);
    if (roles && !roles.includes(user.role)) {
      throw new ApiError('FORBIDDEN', 'Your role does not allow this.');
    }
    request.user = user;
    request.sessionToken = token;
    return true;
  }
}

function readCookie(header: string | undefined, name: string): string | undefined {
  return header
    ?.split(';')
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}
