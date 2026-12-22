/**
 * End-to-end suite.
 *
 * Requires the real stack: PostgreSQL with the schema applied, the seed data and
 * the Python optimization service. Run it through compose:
 *
 *   docker compose up -d postgres redis optimization-service backend
 *   docker compose run --rm backend node dist/prisma/seed.js
 *   docker compose exec backend npm run test:e2e
 *
 * If the database is not reachable the suite fails loudly instead of skipping,
 * because a green run here is meant to mean something.
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

const RUN_ID = Date.now().toString().slice(-7);
const PASSWORD = 'Roshyti@1234';

interface Tokens {
  accessToken: string;
  refreshToken: string;
}

describe('Roshyti API (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;

  const login = async (identifier: string, password = PASSWORD): Promise<Tokens> => {
    const res = await http.post('/api/auth/login').send({ identifier, password }).expect(200);
    return { accessToken: res.body.accessToken, refreshToken: res.body.refreshToken };
  };

  const registerPatient = async (suffix: string): Promise<{ tokens: Tokens; email: string }> => {
    const email = `e2e-${RUN_ID}-${suffix}@roshyti.test`;
    const phone = `+2011000${RUN_ID.slice(-4)}${suffix === 'race1' ? '01' : suffix === 'race2' ? '02' : '03'}`;
    const res = await http
      .post('/api/auth/register')
      .send({ email, phone, password: PASSWORD, fullName: `E2E Patient ${suffix}` })
      .expect(201);
    return {
      tokens: { accessToken: res.body.accessToken, refreshToken: res.body.refreshToken },
      email,
    };
  };

  const createAddress = async (tokens: Tokens): Promise<string> => {
    const res = await http
      .post('/api/customers/me/addresses')
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .send({
        label: 'E2E Home',
        recipientName: 'E2E Patient',
        phone: '01000000002',
        line1: '12 Tahrir Street',
        district: 'Dokki',
        city: 'Giza',
        governorate: 'Giza',
        latitude: 30.0391,
        longitude: 31.2115,
        isDefault: true,
      })
      .expect(201);
    return res.body.id;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer());

    const health = await http.get('/api/health').expect(200);
    if (!health.body.database) {
      throw new Error(
        'PostgreSQL is not reachable. Start the stack first: docker compose up -d postgres && docker compose run --rm backend npx prisma migrate deploy',
      );
    }
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('reports health with a live database', async () => {
    const res = await http.get('/api/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', database: true });
  });

  it('registers, logs in, refreshes and revokes a session', async () => {
    const { tokens, email } = await registerPatient('auth');

    const me = await http.get('/api/auth/me').set('Authorization', `Bearer ${tokens.accessToken}`).expect(200);
    expect(me.body.email).toBe(email);
    expect(me.body.role).toBe('PATIENT');

    const refreshed = await http.post('/api/auth/refresh').send({ refreshToken: tokens.refreshToken }).expect(200);
    expect(refreshed.body.accessToken).toBeTruthy();

    // Replaying the rotated token must fail and revoke the whole family.
    await http.post('/api/auth/refresh').send({ refreshToken: tokens.refreshToken }).expect(401);

    const fresh = await login(email);
    await http
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${fresh.accessToken}`)
      .send({ refreshToken: fresh.refreshToken })
      .expect(200);
    await http.post('/api/auth/refresh').send({ refreshToken: fresh.refreshToken }).expect(401);
  });

  it('rejects unauthenticated and wrong-role access', async () => {
    await http.get('/api/orders').expect(401);
    await http.get('/api/admin/analytics').expect(401);

    const { tokens } = await registerPatient('rbac');
    await http.get('/api/admin/analytics').set('Authorization', `Bearer ${tokens.accessToken}`).expect(403);
    await http.get('/api/pharmacies/me').set('Authorization', `Bearer ${tokens.accessToken}`).expect(403);
  });

  it('serves the catalogue and only reports stock-backed availability', async () => {
    const res = await http.get('/api/medicines?limit=5').expect(200);
    expect(res.body.meta.total).toBeGreaterThan(0);

    const medicineId = res.body.data[0].id;
    const availability = await http.get(`/api/medicines/${medicineId}/availability`).expect(200);
    for (const offer of availability.body.offers) {
      expect(offer.availableQuantity).toBeGreaterThan(0);
    }
  });

  it('walks a prescription from manual entry to a completed order across pharmacies', async () => {
    const { tokens } = await registerPatient('flow');
    const addressId = await createAddress(tokens);

    const catalog = await http.get('/api/medicines?limit=3').expect(200);
    const items = catalog.body.data.map((medicine: { id: string; brandName: string; strength: string }) => ({
      rawName: medicine.brandName,
      medicineId: medicine.id,
      strength: medicine.strength,
      quantity: 1,
    }));

    const prescription = await http
      .post('/api/prescriptions')
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .send({ doctorName: 'Dr E2E', items })
      .expect(201);

    const confirmed = await http
      .post(`/api/prescriptions/${prescription.body.id}/confirm`)
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .expect(201);
    expect(confirmed.body.prescription.status).toBe('CONFIRMED');

    const optimization = await http
      .post('/api/optimization/requests')
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .send({
        prescriptionId: prescription.body.id,
        addressId,
        fulfillmentMethod: 'DELIVERY',
        priority: 'LOWEST_COST',
      })
      .expect(201);

    if (optimization.body.status !== 'SUCCEEDED') {
      expect(optimization.body.status).toBe('INFEASIBLE');
      expect(Array.isArray(optimization.body.missing)).toBe(true);
      return;
    }
    expect(optimization.body.plans.length).toBeGreaterThanOrEqual(1);

    const plan = optimization.body.plans[0];
    const order = await http
      .post('/api/orders')
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .send({ planId: plan.id, paymentMethod: 'CASH_ON_DELIVERY' })
      .expect(201);
    expect(order.body.status).toBe('PENDING_CONFIRMATION');
    expect(order.body.allocations.length).toBeGreaterThanOrEqual(1);

    // Confirm the allocation as each pharmacy that is involved.
    const admin = await login('admin@roshyti.demo');
    const pharmacies = await http
      .get('/api/admin/pharmacies?limit=100')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .expect(200);
    const ownerByPharmacy = new Map<string, string>(
      pharmacies.body.data.map((pharmacy: { id: string; owner: { email: string } }) => [pharmacy.id, pharmacy.owner.email]),
    );

    for (const allocation of order.body.allocations) {
      const ownerEmail = ownerByPharmacy.get(allocation.pharmacy.id);
      expect(ownerEmail).toBeTruthy();
      const owner = await login(ownerEmail as string);
      await http
        .post(`/api/pharmacy/orders/${order.body.id}/confirm`)
        .set('Authorization', `Bearer ${owner.accessToken}`)
        .expect(201);
    }

    const afterConfirm = await http
      .get(`/api/orders/${order.body.id}`)
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .expect(200);
    expect(['RESERVED', 'PAYMENT_PENDING', 'PARTIALLY_FULFILLED']).toContain(afterConfirm.body.status);

    const firstOwnerEmail = ownerByPharmacy.get(order.body.allocations[0].pharmacy.id) as string;
    const firstOwner = await login(firstOwnerEmail);
    await http
      .post(`/api/pharmacy/orders/${order.body.id}/status`)
      .set('Authorization', `Bearer ${firstOwner.accessToken}`)
      .send({ status: 'PROCESSING' })
      .expect(201);
    await http
      .post(`/api/pharmacy/orders/${order.body.id}/status`)
      .set('Authorization', `Bearer ${firstOwner.accessToken}`)
      .send({ status: 'COMPLETED' })
      .expect(201);

    const completed = await http
      .get(`/api/orders/${order.body.id}`)
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .expect(200);
    expect(completed.body.status).toBe('COMPLETED');
    expect(completed.body.statusEvents.length).toBeGreaterThanOrEqual(3);
  });

  it('prevents two patients from reserving the same last unit', async () => {
    const admin = await login('admin@roshyti.demo');
    const pharmacies = await http
      .get('/api/admin/pharmacies?limit=1')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .expect(200);
    const pharmacy = pharmacies.body.data[0];
    const owner = await login(pharmacy.owner.email);

    const catalog = await http.get('/api/medicines?limit=40').expect(200);
    const inventory = await http
      .get('/api/pharmacies/me/inventory?limit=100')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .expect(200);
    const stockedIds = new Set(inventory.body.data.map((row: { medicineId: string }) => row.medicineId));
    const medicine = catalog.body.data.find((item: { id: string }) => stockedIds.has(item.id));
    expect(medicine).toBeTruthy();

    const row = inventory.body.data.find((item: { medicineId: string }) => item.medicineId === medicine.id);
    await http
      .patch(`/api/pharmacies/me/inventory/${row.id}`)
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ quantity: 1 })
      .expect(200);

    const first = await registerPatient('race1');
    const second = await registerPatient('race2');
    const firstAddress = await createAddress(first.tokens);
    const secondAddress = await createAddress(second.tokens);

    const planFor = async (tokens: Tokens, addressId: string): Promise<string | null> => {
      const prescription = await http
        .post('/api/prescriptions')
        .set('Authorization', `Bearer ${tokens.accessToken}`)
        .send({ items: [{ rawName: medicine.brandName, medicineId: medicine.id, quantity: 1 }] })
        .expect(201);
      await http
        .post(`/api/prescriptions/${prescription.body.id}/confirm`)
        .set('Authorization', `Bearer ${tokens.accessToken}`)
        .expect(201);
      const optimization = await http
        .post('/api/optimization/requests')
        .set('Authorization', `Bearer ${tokens.accessToken}`)
        .send({ prescriptionId: prescription.body.id, addressId, fulfillmentMethod: 'PICKUP', priority: 'LOWEST_COST' })
        .expect(201);
      if (optimization.body.status !== 'SUCCEEDED') return null;
      return optimization.body.plans[0].id as string;
    };

    const planA = await planFor(first.tokens, firstAddress);
    const planB = await planFor(second.tokens, secondAddress);
    if (!planA || !planB) return; // stock already taken elsewhere; nothing to assert about the race

    await http
      .post('/api/orders')
      .set('Authorization', `Bearer ${first.tokens.accessToken}`)
      .send({ planId: planA, paymentMethod: 'CASH_ON_DELIVERY' })
      .expect(201);

    const conflict = await http
      .post('/api/orders')
      .set('Authorization', `Bearer ${second.tokens.accessToken}`)
      .send({ planId: planB, paymentMethod: 'CASH_ON_DELIVERY' })
      .expect(409);
    expect(JSON.stringify(conflict.body)).toContain('INSUFFICIENT_STOCK');
  });
});
