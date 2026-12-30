import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { UserDto } from '../../shared/contract.js';
import { ApiError } from '../common/api-error.js';
import { type Db, lockName, PrismaService } from '../common/prisma.service.js';
import { config } from '../config.js';
import type { User } from '../generated/prisma/client.js';
import { UNUSABLE_HASH, verifyPassword } from './password.js';

export const SESSION_MS = 8 * 60 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;
const WRONG_PASSWORDS_ALLOWED = 5;

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Known and unknown addresses take the same way through here, with the same answers and the same work, so that
   * nobody learns which ones exist.
   */
  async signIn(
    address: string,
    password: string,
    now: Date,
  ): Promise<{ user: UserDto; token: string }> {
    const email = address.toLowerCase();
    if (await this.isLocked(this.prisma, email, now)) throw tooManyAttempts();

    const user = await this.prisma.user.findUnique({ where: { email } });
    const isRight = await verifyPassword(password, user?.passwordHash ?? UNUSABLE_HASH);
    const token = randomBytes(32).toString('base64url');

    // The outcome is thrown after the transaction, because throwing inside would undo what it recorded.
    const outcome = await this.prisma.$transaction(async (tx) => {
      await lockName(tx, `sign-in:${email}`);
      // Again, now that no other attempt can come between: many at once must not get more than five guesses.
      if (await this.isLocked(tx, email, now)) return 'LOCKED';
      if (!user || !isRight) {
        await this.recordFailure(tx, email, now);
        return 'WRONG';
      }
      await tx.signInFailure.deleteMany({ where: { email } });
      await tx.session.create({
        data: { tokenHash: hashToken(token), userId: user.id, signedInAt: now },
      });
      return 'SIGNED_IN';
    });
    if (outcome === 'LOCKED') throw tooManyAttempts();
    if (outcome === 'WRONG' || !user) {
      throw new ApiError('WRONG_CREDENTIALS', 'The e-mail address or the password is wrong.');
    }
    await this.removeOldRecords();
    return { user: toUserDto(user), token };
  }

  /** The person whose session it is, if the session is still valid at that time. */
  async findUser(token: string, now: Date): Promise<UserDto | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });
    if (!session || now.getTime() >= session.signedInAt.getTime() + SESSION_MS) return null;
    return toUserDto(session.user);
  }

  async signOut(token: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }

  private async isLocked(db: Db, email: string, now: Date): Promise<boolean> {
    const lock = await db.signInLock.findFirst({
      where: { email, lockedAt: { lte: now, gt: new Date(now.getTime() - LOCK_MS) } },
    });
    return lock !== null;
  }

  private async recordFailure(tx: Db, email: string, now: Date): Promise<void> {
    const { count } = await tx.signInFailure.upsert({
      where: { email },
      create: { email, count: 1 },
      update: { count: { increment: 1 } },
    });
    if (count < WRONG_PASSWORDS_ALLOWED) return;
    await tx.signInLock.create({ data: { email, lockedAt: now } });
    await tx.signInFailure.delete({ where: { email } });
  }

  /**
   * Expired sessions and locks are of no use and only take room. With the test clock they are, because a later request
   * may carry an earlier time.
   */
  private async removeOldRecords(): Promise<void> {
    if (config.testClock) return;
    const now = Date.now();
    await this.prisma.session.deleteMany({
      where: { signedInAt: { lt: new Date(now - SESSION_MS) } },
    });
    await this.prisma.signInLock.deleteMany({
      where: { lockedAt: { lt: new Date(now - LOCK_MS) } },
    });
  }
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function tooManyAttempts(): ApiError {
  return new ApiError(
    'TOO_MANY_ATTEMPTS',
    'Too many wrong passwords. Signing in with this address is blocked for 15 minutes.',
  );
}

function toUserDto({ id, name, email, role, teamId }: User): UserDto {
  return { id, name, email, role, teamId };
}
