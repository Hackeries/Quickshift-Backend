import { ArgumentsHost, BadRequestException, HttpStatus, NotFoundException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { requestContext } from '../context/request-context';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { AppException } from './app-exception';
import { ErrorCode } from './error-codes';

function makeHost(): {
  host: ArgumentsHost;
  status: jest.Mock;
  json: jest.Mock;
} {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const response = { status };
  const request = { originalUrl: '/api/v1/thing', method: 'POST' };
  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  const runWithContext = (fn: () => void) => requestContext.run({ requestId: 'req-123' }, fn);

  it('renders an AppException with its code, message, details and requestId', () => {
    const { host, status, json } = makeHost();
    runWithContext(() =>
      filter.catch(
        new AppException(ErrorCode.NOT_FOUND, { message: 'missing', details: { id: 1 } }),
        host,
      ),
    );

    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    const body = json.mock.calls[0][0];
    expect(body.error.code).toBe(ErrorCode.NOT_FOUND);
    expect(body.error.message).toBe('missing');
    expect(body.error.details).toEqual({ id: 1 });
    expect(body.error.requestId).toBe('req-123');
    expect(body.error.path).toBe('/api/v1/thing');
    expect(typeof body.error.timestamp).toBe('string');
  });

  it('maps a Nest NotFoundException to NOT_FOUND', () => {
    const { host, status, json } = makeHost();
    runWithContext(() => filter.catch(new NotFoundException('nope'), host));

    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(json.mock.calls[0][0].error.code).toBe(ErrorCode.NOT_FOUND);
  });

  it('maps ValidationPipe BadRequest (array message) to VALIDATION_FAILED with field details', () => {
    const { host, status, json } = makeHost();
    const validationErr = new BadRequestException({
      message: ['name must be a string', 'age must be a number'],
      error: 'Bad Request',
      statusCode: 400,
    });
    runWithContext(() => filter.catch(validationErr, host));

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    const body = json.mock.calls[0][0];
    expect(body.error.code).toBe(ErrorCode.VALIDATION_FAILED);
    expect(body.error.details).toEqual({
      fields: ['name must be a string', 'age must be a number'],
    });
  });

  it('never leaks internal detail from a TypeORM QueryFailedError', () => {
    const { host, status, json } = makeHost();
    const dbErr = new QueryFailedError('SELECT ...', [], new Error('relation does not exist'));
    runWithContext(() => filter.catch(dbErr, host));

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    const body = json.mock.calls[0][0];
    expect(body.error.code).toBe(ErrorCode.INTERNAL);
    expect(JSON.stringify(body)).not.toContain('relation does not exist');
  });

  it('maps an unknown error to an opaque INTERNAL', () => {
    const { host, status, json } = makeHost();
    runWithContext(() => filter.catch(new Error('kaboom'), host));

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    const body = json.mock.calls[0][0];
    expect(body.error.code).toBe(ErrorCode.INTERNAL);
    expect(JSON.stringify(body)).not.toContain('kaboom');
  });
});
