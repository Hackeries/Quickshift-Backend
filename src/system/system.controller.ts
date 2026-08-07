import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { randomUUID } from 'node:crypto';
import { getRequestId } from '../common/context/request-context';
import { AppException } from '../common/errors/app-exception';
import { ErrorCode } from '../common/errors/error-codes';
import { Idempotent } from '../common/idempotency/idempotent.decorator';

/**
 * Minimal system endpoints used to demonstrate and test the Milestone 1 infrastructure
 * (error envelope, request-id propagation, idempotency). These are NOT domain endpoints;
 * they exist so the platform plumbing is exercisable end-to-end before any business
 * module is built. They can be removed once real state-changing endpoints exist.
 */
@ApiTags('system')
@Controller('system')
export class SystemController {
  @Get('request-id')
  @ApiOperation({ summary: 'Echo the current request id (proves request-id propagation).' })
  requestId() {
    return { requestId: getRequestId() };
  }

  @Post('echo')
  @Idempotent()
  @ApiOperation({
    summary:
      'Idempotent echo — returns a freshly generated token; retries with the same ' +
      'Idempotency-Key replay the original token instead of generating a new one.',
  })
  echo(@Body() body: unknown) {
    // The token changes on every genuine execution, so a replay is observable: an
    // identical retry returns the SAME token, proving the response was replayed.
    return { token: randomUUID(), echoed: body ?? null };
  }

  @Get('boom')
  @ApiOperation({ summary: 'Raises a domain error to demonstrate the error envelope.' })
  boom() {
    throw new AppException(ErrorCode.NOT_FOUND, {
      message: 'This is a demonstration error.',
      details: { hint: 'Inspect the error envelope shape and X-Request-Id header.' },
    });
  }
}
