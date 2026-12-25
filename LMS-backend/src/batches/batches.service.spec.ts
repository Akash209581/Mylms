import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { BatchesService } from './batches.service';

describe('BatchesService', () => {
  const db = { query: jest.fn(), transaction: jest.fn() };
  const service = new BatchesService(db as any);
  const trainer = { sub: 7, role: 'INSTRUCTOR', collegeId: 1 };
  const records = [{ studentId: 1, status: 'PRESENT' }];
  const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

  beforeEach(() => jest.resetAllMocks());

  it.each([
    ['trainer', trainer, 'b.trainer_id = $1', [7]],
    ['college admin', { sub: 8, role: 'ADMIN', collegeId: 3 }, 'b.college_id = $1', [3]],
    ['admin without a college', { sub: 8, role: 'ADMIN' }, 'WHERE FALSE', []],
    ['super admin', { sub: 9, role: 'SUPERADMIN' }, 'WHERE TRUE', []],
  ])('limits the batch list for a %s', async (_name, user, condition, params) => {
    db.query.mockResolvedValue([]);
    await service.list(user);
    expect(db.query.mock.calls[0][0]).toContain(condition);
    expect(db.query.mock.calls[0][1]).toEqual(params);
  });

  it('does not delete a batch outside the user scope', async () => {
    db.query.mockResolvedValue([]);
    await expect(service.remove(trainer, 5)).rejects.toThrow(NotFoundException);
    expect(db.query).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['future', { startsAt: inHours(2), status: 'SCHEDULED' }],
    ['cancelled', { startsAt: inHours(-2), status: 'CANCELLED' }],
  ])('refuses attendance for a %s class', async (_name, session) => {
    db.query.mockResolvedValue([{ id: 1, batchId: 2, ...session }]);
    await expect(service.saveAttendance(trainer, 1, { records })).rejects.toThrow(BadRequestException);
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it.each(['ABSENT', null])('refuses a rating when attendance is %s', async (attendance) => {
    db.query.mockResolvedValue([{ status: 'COMPLETED', attendance }]);
    await expect(service.rate(1, 1, { rating: 5 })).rejects.toThrow(ForbiddenException);
    expect(db.query).toHaveBeenCalledTimes(1);
  });

  it('hides poll counts until the student votes or the poll closes', async () => {
    const poll = { options: ['a', 'b'], status: 'ACTIVE', myVote: null };
    db.query
      .mockResolvedValueOnce([{ ...poll, id: 1 }, { ...poll, id: 2, myVote: 0 }, { ...poll, id: 3, status: 'CLOSED' }])
      .mockResolvedValueOnce([1, 2, 3].map((poll_id) => ({ poll_id, idx: 0, n: 4 })));
    expect((await service.myPolls(1)).map((p) => p.counts)).toEqual([null, [4, 0], [4, 0]]);
  });
});
