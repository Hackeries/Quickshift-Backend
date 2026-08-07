import { CancellationPolicyService } from './cancellation-policy.service';
import { BookingStatus } from '../booking.enums';

/* eslint-disable @typescript-eslint/no-explicit-any -- lightweight stubs for a pure-ish policy */

function makeService(settings: Record<string, unknown>) {
  const companySettings = { get: jest.fn().mockResolvedValue(settings) } as any;
  return new CancellationPolicyService(companySettings);
}

const booking = (over: any = {}): any => ({
  status: BookingStatus.ASSIGNED,
  assignedDriverId: 'driver-1',
  createdAt: new Date(Date.now() - 60_000),
  fareBreakdown: { serviceSubtotal: 300 },
  ...over,
});

const baseSettings = {
  cancellationFreeWindowSeconds: 0,
  cancelAssignedFee: 0,
  cancelAssignedFeePct: 0,
  cancelDispatchedFee: 0,
  cancelDispatchedFeePct: 0,
};

describe('CancellationPolicyService', () => {
  it('is always free before assignment (created)', async () => {
    const svc = makeService({ ...baseSettings, cancelAssignedFee: 100 });
    const q = await svc.quote(booking({ status: BookingStatus.CREATED, assignedDriverId: null }));
    expect(q.free).toBe(true);
    expect(q.fee).toBe(0);
  });

  it('is free within the configured grace window even after assignment', async () => {
    const svc = makeService({
      ...baseSettings,
      cancellationFreeWindowSeconds: 120,
      cancelAssignedFee: 100,
    });
    const q = await svc.quote(booking({ createdAt: new Date(Date.now() - 30_000) })); // 30s < 120s
    expect(q.free).toBe(true);
  });

  it('charges a flat fee after assignment once past the window', async () => {
    const svc = makeService({ ...baseSettings, cancelAssignedFee: 50 });
    const q = await svc.quote(booking());
    expect(q.free).toBe(false);
    expect(q.fee).toBe(50);
    expect(q.driverId).toBe('driver-1');
  });

  it('adds a percentage of the service subtotal to the flat fee', async () => {
    const svc = makeService({ ...baseSettings, cancelAssignedFee: 20, cancelAssignedFeePct: 10 });
    const q = await svc.quote(booking()); // 20 + 10% of 300 = 50
    expect(q.fee).toBe(50);
  });

  it('applies the dispatched-stage fee schedule', async () => {
    const svc = makeService({
      ...baseSettings,
      cancelDispatchedFee: 80,
      cancelDispatchedFeePct: 5,
    });
    const q = await svc.quote(booking({ status: BookingStatus.DISPATCHED })); // 80 + 5% of 300 = 95
    expect(q.fee).toBe(95);
  });

  it('is free when no fee is configured for the stage', async () => {
    const svc = makeService({ ...baseSettings });
    const q = await svc.quote(booking());
    expect(q.free).toBe(true);
    expect(q.fee).toBe(0);
  });
});
