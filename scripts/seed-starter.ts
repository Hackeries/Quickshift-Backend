/* eslint-disable @typescript-eslint/no-explicit-any, no-console */
/**
 * Starter data seed — loads a sensible, market-benchmarked pricing setup so you get real quotes
 * immediately. Idempotent-ish: publishing a new pricing version each run is fine.
 *
 * Usage (server must be running):
 *   npm run seed:starter
 *   # or against a remote base URL / custom admin creds:
 *   BASE_URL=http://localhost:3000 ADMIN_EMAIL=admin@quickshift.local ADMIN_PASSWORD='...' npm run seed:starter
 *
 * NOTE ON NUMBERS: per-km rates, base fares, commission, and waiting/labour charges below are
 * INDICATIVE market references (India goods logistics, 2026), scaled by vehicle capacity. TDS is
 * left at 0 — set your confirmed statutory rate with your accountant. Adjust everything in
 * `admin/pricing`, `admin/commission-rules`, and `admin/company-settings` for your business.
 */

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3000';
const API = `${BASE_URL}/api/v1`;
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@quickshift.local';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'ChangeMe!Bootstrap1';

// Per-vehicle starter rates. baseFare (₹, includes 1 km), perKm (₹), gstPct, labour/hr, waiting.
// Scaled by capacity — a mini tempo is cheap, a crane is not.
const RATES: Array<{ code: string; baseFare: number; perKm: number; gstPct: number }> = [
  { code: 'two_wheeler', baseFare: 30, perKm: 8, gstPct: 5 },
  { code: 'tata_ace', baseFare: 250, perKm: 18, gstPct: 5 },
  { code: 'pickup', baseFare: 350, perKm: 22, gstPct: 5 },
  { code: 'mini_truck', baseFare: 450, perKm: 26, gstPct: 5 },
  { code: 'truck_14ft', baseFare: 600, perKm: 32, gstPct: 5 },
  { code: 'truck_17ft', baseFare: 800, perKm: 40, gstPct: 5 },
  { code: 'truck_22ft', baseFare: 1000, perKm: 48, gstPct: 5 },
  { code: 'trailer', baseFare: 1500, perKm: 55, gstPct: 5 },
  { code: 'hydra', baseFare: 2000, perKm: 60, gstPct: 12 },
  { code: 'crane', baseFare: 3000, perKm: 70, gstPct: 12 },
];

const COMMISSION: Array<{ categoryCode: string; commissionPct: number }> = [
  { categoryCode: 'home_shifting', commissionPct: 15 },
  { categoryCode: 'construction_material', commissionPct: 12 },
  { categoryCode: 'centering_shuttering', commissionPct: 12 },
  { categoryCode: 'machine_shifting', commissionPct: 15 },
  { categoryCode: 'non_trading', commissionPct: 0 }, // logistics-only, no goods margin
];

async function req(method: string, path: string, token?: string, body?: any) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    throw new Error(`${method} ${path} → ${res.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

async function main() {
  console.log(`\n🌱 Seeding starter data → ${BASE_URL}\n`);

  // 1. Admin login.
  console.log('• Logging in as admin…');
  const login = await req('POST', '/auth/admin/login', undefined, {
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
  });
  const token = login.accessToken;
  if (!token) throw new Error('No admin access token returned — check credentials.');
  console.log('  ✓ authenticated');

  // 2. Company settings (GST identity, TDS left at 0, sensible cancellation policy).
  console.log('• Setting company settings…');
  await req('PUT', '/admin/company-settings', token, {
    legalName: 'QuickShift Logistics Pvt Ltd',
    gstin: '07ABCDE1234F1Z5', // placeholder — replace with your real GSTIN
    invoicePrefix: 'QS',
    companyStateCode: 'DL',
    tdsRatePct: 0, // ← confirm with your accountant (likely 0 for PAN-verified small owner-drivers)
    ewayThreshold: 50000,
    pickupOtpRequired: true,
    cancellationFreeWindowSeconds: 300, // 5-minute free-cancel window
    cancelAssignedFee: 30, // flat fee once a driver is assigned
    cancelDispatchedFee: 60, // higher once the driver is en route
  });
  console.log('  ✓ company settings (TDS left at 0 — set yours)');

  // 3. Commission rules.
  console.log('• Setting commission rules…');
  for (const c of COMMISSION) {
    await req('PUT', '/admin/commission-rules', token, c);
    console.log(`  ✓ ${c.categoryCode} → ${c.commissionPct}%`);
  }

  // 4. Pricing version: draft → rates → publish.
  console.log('• Creating pricing version…');
  const draft = await req('POST', '/admin/pricing/versions', token, { notes: 'Starter market rates (seed)' });
  console.log(`  ✓ draft ${draft.id}`);

  const rates = RATES.map((r) => ({
    vehicleTypeCode: r.code,
    baseFare: r.baseFare,
    includedKm: 1,
    perKmSlabs: [{ uptoKm: null, perKm: r.perKm }],
    minimumFare: r.baseFare,
    loadingUnloadingPerLabour: 150,
    freeWaitingMinutes: 20,
    waitingPerMinute: 3,
    gstPct: r.gstPct,
  }));
  await req('PUT', `/admin/pricing/versions/${draft.id}/rates`, token, { rates });
  console.log(`  ✓ ${rates.length} vehicle rates set`);

  await req('POST', `/admin/pricing/versions/${draft.id}/publish`, token, {});
  console.log('  ✓ published (live)');

  console.log('\n✅ Done. Try a quote:');
  console.log('   POST /api/v1/bookings/quote  (as a customer) with a truck_14ft + construction_material\n');
  console.log('⚠️  Before production: replace the placeholder GSTIN, confirm the TDS rate with your');
  console.log('   accountant, and review the per-km/commission numbers for your market.\n');
}

main().catch((err) => {
  console.error('\n❌ Seed failed:', err.message);
  console.error('   Is the server running at ' + BASE_URL + '? Are the admin credentials correct?\n');
  process.exit(1);
});
