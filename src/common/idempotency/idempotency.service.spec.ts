import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { IdempotencyKeyEntity } from './idempotency-key.entity';
import { IdempotencyService } from './idempotency.service';

function uniqueViolation(): QueryFailedError {
  const err = new QueryFailedError('INSERT', [], new Error('duplicate key'));
  (err as unknown as { code: string }).code = '23505';
  (err as unknown as { driverError: { code: string } }).driverError = { code: '23505' };
  return err;
}

describe('IdempotencyService', () => {
  let service: IdempotencyService;
  let repo: {
    create: jest.Mock;
    insert: jest.Mock;
    findOne: jest.Mock;
    update: jest.Mock;
    createQueryBuilder: jest.Mock;
  };

  beforeEach(async () => {
    repo = {
      create: jest.fn((e) => e),
      insert: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
      createQueryBuilder: jest.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        IdempotencyService,
        { provide: getRepositoryToken(IdempotencyKeyEntity), useValue: repo },
      ],
    }).compile();

    service = moduleRef.get(IdempotencyService);
  });

  describe('hashBody', () => {
    it('is stable for equal payloads and differs for different ones', () => {
      expect(service.hashBody({ a: 1 })).toEqual(service.hashBody({ a: 1 }));
      expect(service.hashBody({ a: 1 })).not.toEqual(service.hashBody({ a: 2 }));
    });

    it('treats undefined body as empty', () => {
      expect(service.hashBody(undefined)).toEqual(service.hashBody(undefined));
    });
  });

  describe('begin', () => {
    it('proceeds when the key is claimed for the first time (insert succeeds)', async () => {
      repo.insert.mockResolvedValue(undefined);

      const res = await service.begin('key-abcdefgh', 'POST', '/x', 'hash1', 24);

      expect(res).toEqual({ outcome: 'proceed' });
      expect(repo.insert).toHaveBeenCalledTimes(1);
    });

    it('replays a completed response for an identical retry', async () => {
      repo.insert.mockRejectedValue(uniqueViolation());
      repo.findOne.mockResolvedValue({
        requestHash: 'hash1',
        responseStatus: 201,
        responseBody: JSON.stringify({ token: 'abc' }),
      });

      const res = await service.begin('key-abcdefgh', 'POST', '/x', 'hash1', 24);

      expect(res).toEqual({ outcome: 'replay', status: 201, body: { token: 'abc' } });
    });

    it('returns in_progress when an identical request is still running', async () => {
      repo.insert.mockRejectedValue(uniqueViolation());
      repo.findOne.mockResolvedValue({ requestHash: 'hash1', responseStatus: null });

      const res = await service.begin('key-abcdefgh', 'POST', '/x', 'hash1', 24);

      expect(res).toEqual({ outcome: 'in_progress' });
    });

    it('returns conflict when the same key is reused with a different payload', async () => {
      repo.insert.mockRejectedValue(uniqueViolation());
      repo.findOne.mockResolvedValue({ requestHash: 'DIFFERENT', responseStatus: 200 });

      const res = await service.begin('key-abcdefgh', 'POST', '/x', 'hash1', 24);

      expect(res).toEqual({ outcome: 'conflict' });
    });

    it('rethrows non-unique-violation database errors', async () => {
      repo.insert.mockRejectedValue(new Error('connection reset'));

      await expect(service.begin('key-abcdefgh', 'POST', '/x', 'hash1', 24)).rejects.toThrow(
        'connection reset',
      );
    });
  });

  describe('complete', () => {
    it('persists the response for future replays', async () => {
      repo.update.mockResolvedValue(undefined);

      await service.complete('key-abcdefgh', 'POST', '/x', 200, { ok: true });

      expect(repo.update).toHaveBeenCalledWith(
        { idempotencyKey: 'key-abcdefgh', method: 'POST', path: '/x' },
        expect.objectContaining({
          responseStatus: 200,
          responseBody: JSON.stringify({ ok: true }),
        }),
      );
    });
  });
});
