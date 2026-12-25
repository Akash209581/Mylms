import { Controller, Get, INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { UserThrottlerGuard } from './user-throttler.guard';

@Controller()
class PingController {
  @Get('ping') ping() { return 'ok'; }
}

describe('UserThrottlerGuard', () => {
  let app: INestApplication;
  const original = process.env.JWT_SECRET;
  const token = (sub: number, secret = 'test-secret') => new JwtService({ secret }).sign({ sub });
  const ping = (headers: Record<string, string>) =>
    request(app.getHttpServer()).get('/ping').set(headers).then((r) => r.status);
  const as = (value: string) => ({ Authorization: `Bearer ${value}` });

  beforeEach(async () => {
    process.env.JWT_SECRET = 'test-secret';
    const module = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 2 }])],
      controllers: [PingController],
      providers: [{ provide: APP_GUARD, useClass: UserThrottlerGuard }],
    }).compile();
    app = module.createNestApplication();
    (app.getHttpAdapter().getInstance() as any).set('trust proxy', 'loopback');
    await app.init();
  });
  afterEach(async () => { process.env.JWT_SECRET = original; await app.close(); });

  it('limits each user separately on a shared address', async () => {
    const first = as(token(1));
    expect([await ping(first), await ping(first), await ping(first)]).toEqual([200, 200, 429]);
    expect(await ping(as(token(2)))).toBe(200);
  });

  it('does not let forged tokens escape the address limit', async () => {
    const statuses: number[] = [];
    for (const id of [1, 2, 3]) statuses.push(await ping(as(token(id, 'wrong-secret'))));
    expect(statuses).toEqual([200, 200, 429]);
  });

  it('separates visitors who are not signed in by the address the proxy reports', async () => {
    const from = (ip: string) => ping({ 'X-Forwarded-For': ip });
    expect([await from('203.0.113.1'), await from('203.0.113.1'), await from('203.0.113.1')]).toEqual([200, 200, 429]);
    expect(await from('203.0.113.2')).toBe(200);
  });
});
