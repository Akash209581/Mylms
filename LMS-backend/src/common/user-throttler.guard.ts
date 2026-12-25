import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { JwtService } from '@nestjs/jwt';

const jwt = new JwtService({});

/**
 * Counts requests per signed-in user, so a class sharing one network address
 * cannot use up each other's limit. This guard runs before authentication, so
 * the token is verified here: an unverified one could be varied to dodge the limit.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    const token = req.cookies?.access_token || /^Bearer (.+)$/i.exec(req.headers?.authorization || '')?.[1];
    const secret = process.env.JWT_SECRET;
    if (token && secret) {
      try {
        const payload = jwt.verify(token, { secret, algorithms: ['HS256'] });
        if (payload?.sub) return `user:${payload.sub}`;
      } catch { /* invalid or expired: count by address */ }
    }
    return `ip:${req.ip}`;
  }
}
