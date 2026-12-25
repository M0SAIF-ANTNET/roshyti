/** Persistence and safe reset for the seed. Importing this module does not connect to the database. */
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import type { SeedRows } from './seed';
import { MEDICINES, PHARMACIES } from './seed-specs';

const PASSWORD = 'Roshyti@1234';
/**
 * The accounts the README hands out. They are the only ones that get the shared
 * demo password; every other seeded person gets a random one so a fixture account
 * can never be signed into with a published password.
 */
const DEMO_EMAILS = new Set([
  'admin@roshyti.demo',
  'patient@roshyti.demo',
  'patient2@roshyti.demo',
  'pharmacy@roshyti.demo',
  ...Array.from({ length: 9 }, (_, i) => `pharmacy${i + 2}@roshyti.demo`),
  'doctor@roshyti.demo',
  'doctor-pending@roshyti.demo',
  'doctor-rejected@roshyti.demo',
  'delivery@roshyti.demo',
]);
const pad = (n: number, width = 4) => String(n).padStart(width, '0');
const money = (value: string) => new Prisma.Decimal(value);
export const TABLES = {
  roles: [1, 3], users: [2, 13], customer_profiles: [3, 2], addresses: [4, 6],
  pharmacies: [5, 10], pharmacy_staff: [6, 10], pharmacy_operating_hours: [7, 70],
  medicines: [8, 50], medicine_identifiers: [9, 100], inventory: [10, 0],
  prescriptions: [11, 0], prescription_items: [12, 0], optimization_requests: [13, 0],
  fulfillment_plans: [14, 0], fulfillment_plan_items: [15, 0], orders: [16, 0],
  order_items: [17, 0], pharmacy_order_allocations: [18, 0], payments: [19, 0],
  delivery_tasks: [20, 0], order_status_events: [21, 0], inventory_reservations: [22, 0],
  inventory_history: [23, 0], platform_config: [24, 5], audit_logs: [25, 0],
  doctor_profiles: [26, 0], prescription_dispensing_checks: [27, 0], prescription_ocr_extractions: [28, 0],
} as const;
export type Table = keyof typeof TABLES;
export const uuid = (kind: number, index: number) => `e8318d57-7a5c-4f67-a7f0-${pad(kind)}${pad(index, 8)}`;
export const id = (table: Table, index: number) => uuid(TABLES[table][0], index);

const LOAD_ORDER = Object.keys(TABLES) as Table[];
const RESET_ORDER = [...LOAD_ORDER].reverse().filter((name) => name !== 'roles' && name !== 'platform_config');
const bounds = (table: Table) => {
  const [kind, preserved] = TABLES[table];
  return [uuid(kind, preserved), uuid(kind + 1, 0)] as const;
};
const isFixture = (table: Table, candidate: string) => candidate >= uuid(TABLES[table][0], 0) && candidate < uuid(TABLES[table][0] + 1, 0);

async function guardForeignReferences(tx: Prisma.TransactionClient) {
  // pg_catalog supplies all inbound FKs, including new app tables and SET NULL /
  // CASCADE edges. Refuse to touch non-fixture dependents. This block uses only
  // hard-coded table/range literals; dynamic schema/FK identifiers use format %I.
  const ranges = RESET_ORDER.map((table) => `('${table}', '${bounds(table)[0]}'::uuid, '${bounds(table)[1]}'::uuid)`).join(',\n');
  const query = `DO $fixture$
    DECLARE edge record; has_external boolean; predicate text;
    BEGIN
      FOR edge IN
        WITH owned(tab, lo, hi) AS (VALUES ${ranges})
        SELECT f.conname, fk.cardinality, parent_ns.nspname AS parent_ns, parent.relname AS parent_rel,
          child_ns.nspname AS child_ns, child.relname AS child_rel, fa.attname AS child_col,
          pa.attname AS parent_col, p.lo AS parent_lo, p.hi AS parent_hi,
          c.lo AS child_lo, c.hi AS child_hi
        FROM pg_catalog.pg_constraint f
        JOIN pg_catalog.pg_class parent ON parent.oid = f.confrelid
        JOIN pg_catalog.pg_namespace parent_ns ON parent_ns.oid = parent.relnamespace
        JOIN pg_catalog.pg_class child ON child.oid = f.conrelid
        JOIN pg_catalog.pg_namespace child_ns ON child_ns.oid = child.relnamespace
        JOIN owned p ON p.tab = parent.relname AND parent_ns.nspname = current_schema()
        LEFT JOIN owned c ON c.tab = child.relname AND child_ns.nspname = current_schema()
        CROSS JOIN LATERAL (SELECT cardinality(f.conkey) AS cardinality) fk
        JOIN pg_catalog.pg_attribute fa ON fa.attrelid = child.oid AND fa.attnum = f.conkey[1]
        JOIN pg_catalog.pg_attribute pa ON pa.attrelid = parent.oid AND pa.attnum = f.confkey[1]
        WHERE f.contype = 'f'
        ORDER BY child_ns.nspname, child.relname, f.conname
      LOOP
        IF edge.cardinality <> 1 OR edge.parent_col <> 'id' THEN
          RAISE EXCEPTION 'Fixture reset needs review: unhandled foreign key %', edge.conname;
        END IF;
        -- Block concurrent child inserts while checking and deleting the parents.
        EXECUTE format('LOCK TABLE %I.%I IN SHARE ROW EXCLUSIVE MODE', edge.child_ns, edge.child_rel);
        predicate := CASE WHEN edge.child_lo IS NULL THEN 'TRUE'
          ELSE 'NOT (c.id >= $3 AND c.id < $4)' END;
        EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I.%I p JOIN %I.%I c ON c.%I = p.id WHERE p.id >= $1 AND p.id < $2 AND %s)',
           edge.parent_ns, edge.parent_rel, edge.child_ns, edge.child_rel, edge.child_col, predicate)
           INTO has_external USING edge.parent_lo, edge.parent_hi, edge.child_lo, edge.child_hi;
        IF has_external THEN
          RAISE EXCEPTION 'Fixture reset refused: % contains a non-fixture reference to %. Use a clean demo database.', edge.child_rel, edge.parent_rel;
        END IF;
      END LOOP;
    END $fixture$;`;
  await tx.$executeRawUnsafe(query);
}

async function clearGeneratedRows(tx: Prisma.TransactionClient) {
  await guardForeignReferences(tx);
  for (const table of RESET_ORDER) {
    const [first, stop] = bounds(table);
    await tx.$executeRaw(Prisma.sql`DELETE FROM ${Prisma.raw(`"${table}"`)} WHERE id >= ${first}::uuid AND id < ${stop}::uuid`);
  }
}

// IDs in v1 were DB-generated. Recognize those fixtures by the existing demo
// keys/signatures, preserve established accounts and defaults, and remove only
// stock whose exact v1 provenance and absence of app activity can be checked.
async function adoptLegacyAndSharedRows(tx: Prisma.TransactionClient, rows: SeedRows) {
  const aliases = new Map<string, string>();
  const ignored = new Set<string>();
  const adopt = (expected: string | undefined, actual: string) => { aliases.set(expected!, actual); };
  const actual = (value: string) => aliases.get(value) ?? value;
  const roleByName = new Map((await tx.role.findMany({ where: { name: { in: rows.roles.map((r) => r.name) } } })).map((r) => [r.name, r]));
  for (const row of rows.roles) if (roleByName.has(row.name)) adopt(row.id, roleByName.get(row.name)!.id);

  const sharedUsers = rows.users.filter((user) => user.id! < bounds('users')[0]);
  const userByEmail = new Map((await tx.user.findMany({ where: { email: { in: sharedUsers.map((u) => u.email) } }, include: { customerProfile: true } })).map((u) => [u.email, u]));
  for (const row of sharedUsers) {
    const user = userByEmail.get(row.email);
    if (!user) continue;
    adopt(row.id, user.id);
    // Same behavior as the original script: never reset users' passwords or account settings.
    if (user.roleId !== actual(row.roleId)) {
      // Refuse rather than escalating an ambiguous existing account. Existing valid demo accounts are untouched.
      throw new Error(`Existing demo account ${row.email} does not have its expected demo role. Use a clean demo database.`);
    }
    if (user.customerProfile) {
      const profile = rows.customer_profiles.find((p) => p.userId === row.id);
      if (profile) adopt(profile.id, user.customerProfile.id);
    }
  }

  const basePharmacies = rows.pharmacies.slice(0, PHARMACIES.length);
  const existingPharmacies = await tx.pharmacy.findMany({
    where: { licenseNumber: { in: basePharmacies.map((p) => p.licenseNumber) } },
    include: { staff: true, operatingHours: true },
  });
  for (const ph of basePharmacies) {
    const previous = existingPharmacies.find((p) => p.licenseNumber === ph.licenseNumber);
    if (!previous) continue;
    if (!previous.isSimulated || previous.ownerUserId !== actual(ph.ownerUserId)) throw new Error(`Demo license conflict: ${ph.licenseNumber}`);
    if (previous.status !== ph.status || previous.supportsDelivery !== ph.supportsDelivery || previous.supportsPickup !== ph.supportsPickup
      || !previous.latitude.eq(ph.latitude) || !previous.longitude.eq(ph.longitude) || !previous.deliveryFee.eq(ph.deliveryFee)
      || !previous.deliveryRadiusKm.eq(ph.deliveryRadiusKm) || previous.avgPreparationMinutes !== ph.avgPreparationMinutes) {
      throw new Error(`Original demo pharmacy ${ph.licenseNumber} has changed fulfillment settings. No changes made; use a clean demo database.`);
    }
    adopt(ph.id, previous.id);
    const owner = previous.staff.find((staff) => staff.userId === previous.ownerUserId);
    if (owner) adopt(rows.pharmacy_staff.find((s) => s.pharmacyId === ph.id && s.userId === ph.ownerUserId)?.id, owner.id);
    if (previous.operatingHours.length) {
      // Keep customized hours on pre-existing demo pharmacies too.
      rows.pharmacy_operating_hours.filter((h) => h.pharmacyId === ph.id).forEach((h) => ignored.add(h.id!));
    }
  }

  const baseMeds = rows.medicines.slice(0, MEDICINES.length);
  const national = rows.medicine_identifiers.filter((d) => d.type === 'NATIONAL_CODE');
  const sharedIdentifiers = rows.medicine_identifiers.filter((d) => d.id! < bounds('medicine_identifiers')[0]);
  const priorIdentifiers = await tx.medicineIdentifier.findMany({
    where: { OR: [
      { type: 'NATIONAL_CODE', value: { in: national.map((d) => d.value) } },
      { type: 'BARCODE', value: { in: sharedIdentifiers.filter((d) => d.type === 'BARCODE').map((d) => d.value) } },
    ] }, include: { medicine: true },
  });
  for (const code of national) {
    const known = priorIdentifiers.find((d) => d.type === code.type && d.value === code.value);
    if (!known) continue;
    const med = baseMeds.find((m) => m.id === code.medicineId)!;
    if (!known.medicine.isSimulated || known.medicine.brandName !== med.brandName || known.medicine.strength !== med.strength) {
      throw new Error(`Demo medicine identity conflict: ${code.value}`);
    }
    adopt(code.id, known.id);
    adopt(med.id, known.medicine.id);
  }
  for (const code of sharedIdentifiers.filter((d) => d.type === 'BARCODE')) {
    const previous = priorIdentifiers.find((d) => d.type === code.type && d.value === code.value);
    if (!previous) continue;
    if (previous.medicineId !== actual(code.medicineId)) throw new Error(`Demo barcode conflict: ${code.value}`);
    adopt(code.id, previous.id);
  }

  const anchors = rows.addresses.filter((a) => a.id < bounds('addresses')[0]);
  const oldAddresses = await tx.address.findMany({ where: { customerProfileId: { in: [...new Set(anchors.map((a) => actual(a.customerProfileId)))] } } });
  for (const address of anchors) {
    const known = oldAddresses.find((a) => a.customerProfileId === actual(address.customerProfileId) && a.isSimulated
      && a.line1 === address.line1 && a.label === address.label && a.phone === address.phone
      && a.latitude.eq(address.latitude) && a.longitude.eq(address.longitude));
    if (known) adopt(address.id, known.id);
  }

  const initial = rows.prescriptions.slice(0, 3);
  const priorPrescriptions = await tx.prescription.findMany({
    where: { patientId: { in: [...new Set(initial.map((r) => actual(r.patientId!)))] }, doctorName: { in: initial.map((r) => r.doctorName!) } },
    include: { items: { orderBy: { position: 'asc' } } },
  });
  for (const prescription of initial) {
    const lines = rows.prescription_items.filter((item) => item.prescriptionId === prescription.id);
    const prior = priorPrescriptions.find((p) => p.patientId === actual(prescription.patientId!) && p.doctorName === prescription.doctorName
      && p.items.length === lines.length && p.items.every((line, i) => line.rawName === lines[i].rawName && line.quantity === lines[i].quantity
        && line.medicineId === (lines[i].medicineId ? actual(lines[i].medicineId!) : null)));
    if (prior) {
      adopt(prescription.id, prior.id);
      lines.forEach((line, i) => adopt(line.id, prior.items[i].id));
    }
  }

  const config = await tx.platformConfig.findMany({ where: { key: { in: rows.platform_config.map((row) => row.key) } } });
  for (const setting of config) adopt(rows.platform_config.find((row) => row.key === setting.key)!.id, setting.id);

  const existingInventory = await tx.inventory.findMany({
    where: { pharmacyId: { in: existingPharmacies.map((p) => p.id) }, batchNumber: { startsWith: 'SIM-B' } },
    include: { history: true, _count: { select: { reservations: true, planItems: true } } },
  });
  const v1Ids: string[] = [];
  for (const stock of existingInventory) {
    const match = /^SIM-B(\d+)-(\d+)$/.exec(stock.batchNumber ?? '');
    if (!match || !stock.history.some((h) => h.note === 'Simulated seed stock')) continue;
    const p = Number(match[1]) - 1, offset = Number(match[2]) - 1;
    if (p < 0 || p >= basePharmacies.length || offset < 0 || offset >= 22 + (p % 6) * 4) continue;
    if (stock.pharmacyId !== actual(basePharmacies[p].id) || stock.medicineId !== actual(baseMeds[(p * 7 + offset) % baseMeds.length].id)) continue;
    const expectedQty = ((offset * 5 + p * 3) % 40) + 1;
    const expectedPrice = money(String((18 + ((offset * 7 + p * 3) % 130)) * 100 + (p % 4) * 250)).div(100);
    if (stock.quantity !== expectedQty || stock.reservedQuantity !== 0 || !stock.price.eq(expectedPrice) || stock.history.length !== 1
      || stock.history[0].reason !== 'RESTOCK' || stock.history[0].actorUserId || stock.history[0].change !== expectedQty
      || stock._count.reservations || stock._count.planItems) {
      throw new Error(`Legacy demo stock ${stock.batchNumber} has app activity or edits. No changes made; use a clean demo database.`);
    }
    v1Ids.push(stock.id);
  }
  if (v1Ids.length) {
    await tx.inventoryHistory.deleteMany({ where: { inventoryId: { in: v1Ids }, note: 'Simulated seed stock' } });
    await tx.inventory.deleteMany({ where: { id: { in: v1Ids } } });
  }
  return { aliases, ignored, existingDefault: new Set(oldAddresses.filter((row) => row.isDefault).map((row) => row.customerProfileId)) };
}

export async function loadDataset(prisma: PrismaClient, rows: SeedRows) {
  // Preserve published credentials for the 13 original accounts. Extra
  // fixture users get an unshared random password (not another public login).
  const demoHash = await bcrypt.hash(PASSWORD, 10);
  const fixtureHash = await bcrypt.hash(randomUUID(), 10);
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(33722026)::text`;
    await clearGeneratedRows(tx);
    const { aliases, ignored, existingDefault } = await adoptLegacyAndSharedRows(tx, rows);
    const put = async <T extends { id?: string }>(data: readonly T[], insert: (chunk: T[]) => Promise<Prisma.BatchPayload>) => {
      const insertable = data.filter((r) => !aliases.has(r.id!) && !ignored.has(r.id!));
      for (let i = 0; i < insertable.length; i += 500) {
        const chunk = insertable.slice(i, i + 500).map((row) => Object.fromEntries(Object.entries(row).map(([field, value]) =>
          [field, typeof value === 'string' && aliases.has(value) ? aliases.get(value) : value])) as T);
        const result = await insert(chunk);
        assert.equal(result.count, chunk.length);
      }
    };
    await put(rows.roles, (data) => tx.role.createMany({ data }));
    await put(rows.users.map((u) => ({ ...u, passwordHash: DEMO_EMAILS.has(u.email) ? demoHash : fixtureHash })), (data) => tx.user.createMany({ data }));
    await put(rows.customer_profiles, (data) => tx.customerProfile.createMany({ data }));
    await put(rows.doctor_profiles, (data) => tx.doctorProfile.createMany({ data }));
    await put(rows.addresses.map((a) => existingDefault.has(aliases.get(a.customerProfileId) ?? a.customerProfileId) ? { ...a, isDefault: false } : a), (data) => tx.address.createMany({ data }));
    await put(rows.pharmacies, (data) => tx.pharmacy.createMany({ data }));
    await put(rows.pharmacy_staff, (data) => tx.pharmacyStaff.createMany({ data }));
    await put(rows.pharmacy_operating_hours, (data) => tx.pharmacyOperatingHours.createMany({ data }));
    await put(rows.medicines, (data) => tx.medicine.createMany({ data }));
    await put(rows.medicine_identifiers, (data) => tx.medicineIdentifier.createMany({ data }));
    await put(rows.inventory, (data) => tx.inventory.createMany({ data }));
    await put(rows.prescriptions, (data) => tx.prescription.createMany({ data }));
    await put(rows.prescription_items, (data) => tx.prescriptionItem.createMany({ data }));
    await put(rows.optimization_requests, (data) => tx.optimizationRequest.createMany({ data }));
    await put(rows.fulfillment_plans, (data) => tx.fulfillmentPlan.createMany({ data }));
    await put(rows.fulfillment_plan_items, (data) => tx.fulfillmentPlanItem.createMany({ data }));
    await put(rows.orders, (data) => tx.order.createMany({ data }));
    await put(rows.order_items, (data) => tx.orderItem.createMany({ data }));
    await put(rows.pharmacy_order_allocations, (data) => tx.pharmacyOrderAllocation.createMany({ data }));
    await put(rows.payments, (data) => tx.payment.createMany({ data }));
    await put(rows.delivery_tasks, (data) => tx.deliveryTask.createMany({ data }));
    await put(rows.order_status_events, (data) => tx.orderStatusEvent.createMany({ data }));
    await put(rows.inventory_reservations, (data) => tx.inventoryReservation.createMany({ data }));
    await put(rows.inventory_history, (data) => tx.inventoryHistory.createMany({ data }));
    await put(rows.platform_config, (data) => tx.platformConfig.createMany({ data }));
    await put(rows.prescription_dispensing_checks, (data) => tx.prescriptionDispensingCheck.createMany({ data }));
    await put(rows.prescription_ocr_extractions, (data) => tx.prescriptionOcrExtraction.createMany({ data }));
    await put(rows.audit_logs, (data) => tx.auditLog.createMany({ data }));
  }, { maxWait: 15_000, timeout: 55_000 });
  }
