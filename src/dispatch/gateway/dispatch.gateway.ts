import { Logger } from '@nestjs/common';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { AuthAudience } from '../../common/auth/auth.constants';
import { TokenService } from '../../auth/tokens/token.service';

/**
 * Realtime push for dispatch (Master Spec §8: Socket.IO). Drivers join room `driver:{userId}`
 * to receive offers; customers join `customer:{customerId}` to receive booking status. The
 * handshake is authenticated with the same app JWT used for REST (passed as
 * `auth.token` or `Authorization` header), so only the intended recipient joins a room.
 *
 * This is a push channel only — accept/reject go through REST for a clean, testable,
 * idempotent write path. The gateway never trusts the client for identity beyond the token.
 */
@WebSocketGateway({ cors: { origin: true, credentials: true } })
export class DispatchGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(DispatchGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(private readonly tokens: TokenService) {}

  async handleConnection(client: Socket): Promise<void> {
    try {
      const raw =
        (client.handshake.auth?.token as string | undefined) ??
        this.bearer(client.handshake.headers?.authorization);
      if (!raw) {
        client.disconnect(true);
        return;
      }
      const payload = await this.tokens.verifyAccess(raw, AuthAudience.APP);
      // Room per identity; the caller can only ever receive its own messages.
      client.join(`${payload.role}:${payload.sub}`);
      client.data.principal = payload;
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    void client;
  }

  private bearer(header?: string): string | undefined {
    if (!header) return undefined;
    const [scheme, token] = header.split(' ');
    return scheme?.toLowerCase() === 'bearer' ? token : undefined;
  }

  emitDriverOffer(driverUserId: string, payload: Record<string, unknown>): void {
    this.server?.to(`driver:${driverUserId}`).emit('dispatch.offer', payload);
  }

  emitBookingStatus(customerId: string, bookingId: string, payload: Record<string, unknown>): void {
    this.server?.to(`customer:${customerId}`).emit('booking.status', { bookingId, ...payload });
  }
}
