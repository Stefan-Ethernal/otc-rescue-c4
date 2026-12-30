import { Controller, Delete, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { CookieOptions, Response } from 'express';
import { z } from 'zod';
import type { UserDto } from '../../shared/contract.js';
import { type AppRequest, CurrentUser, JsonBody, Now } from '../common/request.js';
import { storableText } from '../common/text.js';
import { Public, SESSION_COOKIE } from './auth.guard.js';
import { AuthService, SESSION_MS } from './auth.service.js';

const credentials = z.object({
  email: storableText.min(1, 'is missing').max(320, 'is too long'),
  password: z.string('must be a text').min(1, 'is missing').max(1000, 'is too long'),
});

@Controller('session')
export class SessionController {
  constructor(private readonly auth: AuthService) {}

  @Post()
  @Public()
  @HttpCode(200)
  async signIn(
    @JsonBody(credentials) body: z.output<typeof credentials>,
    @Now() now: Date,
    @Req() request: AppRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserDto> {
    const { user, token } = await this.auth.signIn(body.email, body.password, now);
    response.cookie(SESSION_COOKIE, token, { ...cookieOptions(request), maxAge: SESSION_MS });
    return user;
  }

  @Get()
  current(@CurrentUser() user: UserDto): UserDto {
    return user;
  }

  @Delete()
  @HttpCode(204)
  async signOut(
    @Req() request: AppRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.signOut(request.sessionToken!);
    response.clearCookie(SESSION_COOKIE, cookieOptions(request));
  }
}

/** `Secure` only over HTTPS, directly or behind a proxy: over plain HTTP the browser would drop the cookie. */
function cookieOptions(request: AppRequest): CookieOptions {
  const isHttps = request.secure || request.header('x-forwarded-proto') === 'https';
  return { httpOnly: true, sameSite: 'lax', path: '/', secure: isHttps };
}
