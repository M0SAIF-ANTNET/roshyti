/** Roshyti fixtures: default small, --size=large, --dry-run (no DB),
 *  --as-of=YYYY-MM-DDTHH:mm:ssZ to rebase the otherwise fixed fixture dates.
 *  Intended only for a disposable demo/dev database. Never real stock or prices. */
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { AllocationStatus, InventoryChangeReason, OrderStatus, PaymentStatus, Prisma, PrismaClient, PrescriptionStatus, ReservationStatus, RoleName } from '@prisma/client';
import { haversineKm as distance } from '../src/common/utils/geo';
import { canTransition, deriveStatusFromAllocations } from '../src/modules/orders/order-state.machine';
import { canonicalPayload, payloadHash, signPayload } from '../src/common/prescriptions/signing';
import { DEMO_ADDRESSES, DISTRICTS, FAMILY_NAMES, FIRST_NAMES, MARKET_EXAMPLES, MEDICINES, PHARMACIES } from './seed-specs';

/**
 * Names for the extra district pharmacies. The platform's own name is not one of
 * them: a marketplace whose name fills four fifths of its shops reads as filler.
 */
/** Invented brands the catalogue is spread across; none of them is the platform. */
const CATALOGUE_BRANDS = ['Nileva', 'DeltaVia', 'Cairovia', 'Gizamed', 'Misrlina', 'SahraLab'];

const EXTRA_PHARMACY_NAMES = [
  'الأمل', 'الحياة', 'السلام', 'النهضة', 'الرواد', 'المروة', 'العروبة', 'الشرق',
  'الفردوس', 'الياسمين', 'النخيل', 'الوفاء', 'الأمانة', 'البركة', 'الكوثر', 'الصفا',
  'الهدى', 'الرضا', 'النجاة', 'الشفيع', 'المختار', 'الأندلس', 'القاهرة', 'النيل',
  'الزهور', 'الفتح', 'الإيمان', 'الصحة', 'العافية', 'الدواء', 'البستان', 'السنابل',
  'الندى', 'الميزان', 'التوفيق', 'الرعاية', 'الحكمة', 'السعادة', 'اليسر', 'الوفاق',
];


import { id, loadDataset, TABLES, type Table, uuid } from './seed-db';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const DEFAULT_AS_OF = '2026-12-22T18:00:00Z';
const ZERO = new Prisma.Decimal('0.00');
const money = (value: string) => new Prisma.Decimal(value);
const total = (values: Prisma.Decimal[]) => values.reduce((acc, value) => acc.plus(value), ZERO);
const pad = (n: number, width = 4) => String(n).padStart(width, '0');

/** Appends the EAN-13 check digit to a twelve-digit body. */
function ean13(body: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i += 1) sum += Number(body[i]) * (i % 2 === 0 ? 1 : 3);
  return body + String((10 - (sum % 10)) % 10);
}

const stamp = (date: Date) => ({ createdAt: date, updatedAt: date });
const SPLIT_FEE = money('20.00');
const PER_MINUTE = money('0.50');
const TRAVEL_PER_KM = money('6.00');
const SIM = 'طلب مسجل في النظام.';

function options(args: string[]) {
  let size: 'small' | 'large' = 'small';
  let dryRun = false;
  let asOf = DEFAULT_AS_OF;
  const seen = new Set<string>();
  for (const arg of args) {
    const key = arg.split('=')[0];
    if (seen.has(key)) throw new Error(`Duplicate flag: ${key}`);
    seen.add(key);
    if (arg === '--size=large' || arg === '--size=small') size = arg === '--size=large' ? 'large' : 'small';
    else if (arg === '--dry-run') dryRun = true;
    else if (arg.startsWith('--as-of=')) asOf = arg.slice('--as-of='.length);
    else throw new Error(`Unknown argument: ${arg}. Use --size=small|large [--dry-run] [--as-of=YYYY-MM-DDTHH:mm:ssZ].`);
  }
  const date = new Date(asOf);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(asOf) || !Number.isFinite(date.valueOf()) || date.toISOString() !== asOf.replace(/Z$/, '.000Z')) {
    throw new Error('--as-of must be a valid UTC timestamp, for example 2026-12-22T18:00:00Z');
  }
  return { size, dryRun, asOf: date };
}

/** Fixed-seed uint32 PRNG for fixtures; never used for authentication. */
function random(seed: number) {
  let state = seed >>> 0;
  const int = (min: number, max: number) => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return min + Math.floor(state * (max - min + 1) / 0x100000000);
  };
  const shuffle = <T>(items: readonly T[]) => {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const other = int(0, i);
      [result[i], result[other]] = [result[other], result[i]];
    }
    return result;
  };
  return { int, shuffle };
}

const ORDER_STATUSES = Object.values(OrderStatus);
const CONFIG = [
  { key: 'cancellationWindowMinutes', value: 30, description: 'Minutes after placing an order during which a patient may cancel' },
  { key: 'reservationTtlMinutes', value: 30, description: 'How long a stock reservation is held before the expiry sweep releases it' },
  { key: 'pharmacySplitPenalty', value: SPLIT_FEE.toFixed(2), description: 'Penalty in EGP for every pharmacy beyond the first' },
  { key: 'timePenaltyPerMinute', value: PER_MINUTE.toFixed(2), description: 'Penalty in EGP per minute of estimated fulfilment time' },
  { key: 'transportationCostPerKm', value: TRAVEL_PER_KM.toFixed(2), description: 'Pickup transportation cost in EGP per kilometre' },
]; // JSON stores Decimal amounts as strings; PlatformConfigService.getNumber accepts both.

export type SeedRows = ReturnType<typeof buildDataset>['rows'];
type PharmacyRow = Prisma.PharmacyCreateManyInput & { id: string; supportsDelivery: boolean; deliveryFee: Prisma.Decimal; deliveryRadiusKm: Prisma.Decimal; avgPreparationMinutes: number; latitude: Prisma.Decimal; longitude: Prisma.Decimal };
type AddressRow = Prisma.AddressCreateManyInput & { id: string; latitude: Prisma.Decimal; longitude: Prisma.Decimal };
type StockRow = Prisma.InventoryCreateManyInput & { id: string; price: Prisma.Decimal; quantity: number; reservedQuantity: number; lastCountedAt: Date };
type RxItem = Prisma.PrescriptionItemCreateManyInput & { id: string; quantity: number };
const keyOf = (pharmacy: string, medicine: string) => `${pharmacy}/${medicine}`;


export function buildDataset(size: 'small' | 'large', asOf: Date) {
  const large = size === 'large';
  const { int, shuffle } = random(0x524f5348);
  const at = (offset: number) => new Date(+asOf + offset);
  const origin = at(-100 * DAY);
  const roles = [
    { name: 'PATIENT', description: 'Patient / customer' },
    { name: 'PHARMACY', description: 'Pharmacy owner or staff' },
    // ADMIN keeps its original slot: existing demo databases already hold it at
    // that fixture id, and the DOCTOR role is appended after it.
    { name: 'ADMIN', description: 'Platform administrator' },
    { name: 'DOCTOR', description: 'Verified doctor who can issue electronic prescriptions' },
    // Appended after DOCTOR for the same reason: existing demo databases keep
    // the fixture ids they already have.
    { name: 'DELIVERY', description: 'Delivery courier who carries orders to the patient' },
  ].map((row, i) => ({ ...row, name: row.name as RoleName, id: id('roles', i), createdAt: origin }));
  const users: Prisma.UserCreateManyInput[] = [];
  const profiles: Prisma.CustomerProfileCreateManyInput[] = [];
  const addresses: AddressRow[] = [];
  const pharmacies: PharmacyRow[] = [];
  const staff: Prisma.PharmacyStaffCreateManyInput[] = [];
  const hours: Prisma.PharmacyOperatingHoursCreateManyInput[] = [];
  const identifiers: Prisma.MedicineIdentifierCreateManyInput[] = [];
  const inventory: StockRow[] = [];
  const history: Prisma.InventoryHistoryCreateManyInput[] = [];
  const prescriptions: Prisma.PrescriptionCreateManyInput[] = [];
  const rxItems: RxItem[] = [];
  const requests: Prisma.OptimizationRequestCreateManyInput[] = [];
  const plans: Prisma.FulfillmentPlanCreateManyInput[] = [];
  const planItems: Prisma.FulfillmentPlanItemCreateManyInput[] = [];
  const orders: Prisma.OrderCreateManyInput[] = [];
  const orderItems: Prisma.OrderItemCreateManyInput[] = [];
  const allocations: Prisma.PharmacyOrderAllocationCreateManyInput[] = [];
  const payments: Prisma.PaymentCreateManyInput[] = [];
  const tasks: Prisma.DeliveryTaskCreateManyInput[] = [];
  const events: Prisma.OrderStatusEventCreateManyInput[] = [];
  const reservations: Prisma.InventoryReservationCreateManyInput[] = [];

  const addUser = (index: number, role: number, email: string, phone: string, fullName: string) => {
    const user = { id: id('users', index), email, phone, fullName, passwordHash: '', roleId: roles[role].id, status: 'ACTIVE' as const, ...stamp(origin) };
    users.push(user);
    return user;
  };
  const admin = addUser(0, 2, 'admin@roshyti.demo', '+201000000001', 'مدير المنصة');
  // The courier demo account. No customer profile, no pharmacy: one account that
  // opens the delivery list.
  addUser(98, 4, 'delivery@roshyti.demo', '+201000000098', 'كابتن توصيل');
  const participants = Array.from({ length: large ? 60 : 2 }, (_, p) => {
    const original = p < 2;
    const name = p === 0 ? 'منى عبد الرحمن' : p === 1 ? 'كريم فؤاد' : `${FIRST_NAMES[(p - 2) % FIRST_NAMES.length]} ${FAMILY_NAMES[(p * 7 + Math.floor(p / 30)) % FAMILY_NAMES.length]}`;
    const user = addUser(original ? p + 1 : 100 + p, 0,
      original ? `patient${p === 0 ? '' : '2'}@roshyti.demo` : `patient-fixture-${pad(p + 1)}@roshyti.demo`,
      original ? (p === 0 ? '+201000000002' : '+201000000003') : `+20${['10', '11', '12', '15'][p % 4]}0000${pad(4000 + p)}`,
      `${name}`);
    const profileId = id('customer_profiles', p);
    profiles.push({ id: profileId, userId: user.id, ...stamp(origin) });
    const pins: AddressRow[] = [];
    const addAddress = (entry: Omit<AddressRow, 'id' | 'customerProfileId'>, slot: number) => {
      const address = { ...entry, id: id('addresses', p * 3 + slot), customerProfileId: profileId, isSimulated: true, ...stamp(origin) };
      addresses.push(address);
      pins.push(address);
    };
    if (original) {
      DEMO_ADDRESSES.filter((entry) => entry.patient === p).forEach(({ patient: _, latitude, longitude, ...rest }, i) =>
        addAddress({ ...rest, latitude: money(latitude), longitude: money(longitude) }, i));
    } else {
      for (let j = 0, length = int(1, 3); j < length; j++) {
        const [district, city, lat, lng] = DISTRICTS[(p * 7 + j * 11) % DISTRICTS.length];
        addAddress({ label: ['المنزل', 'العمل', 'العائلة'][j], recipientName: name, phone: user.phone,
          line1: `${int(2, 190)} شارع ${int(1, 28)}، الدور ${int(1, 8)}`, district, city, governorate: city,
          latitude: money((lat + int(-2200, 2200) / 1_000_000).toFixed(6)),
          longitude: money((lng + int(-2200, 2200) / 1_000_000).toFixed(6)), isDefault: j === 0 }, j);
      }
    }
    return { ...user, pins };
  });

  const specimens = [...PHARMACIES, ...(large ? DISTRICTS.map(([district, city, lat, lng], i) => ({
    key: `district-${i}`, name: `صيدلية ${EXTRA_PHARMACY_NAMES[i % EXTRA_PHARMACY_NAMES.length]} - ${district}`, license: `PH-EG-20${pad(11 + i)}`,
    phone: `+20100000${pad(111 + i)}`, addressLine: `${int(6, 180)} شارع فرعي - ${district}`,
    district, city, governorate: city, lat: lat + int(-2000, 2000) / 1_000_000, lng: lng + int(-2000, 2000) / 1_000_000,
    deliveryFee: String(int(1500, 6400)), radiusKm: int(4, 15), prepMinutes: int(10, 55),
  })) : [])];
  specimens.forEach((spec, p) => {
    const owner = addUser(3 + p, 1, `pharmacy${p === 0 ? '' : p + 1}@roshyti.demo`, spec.phone, `${spec.name} - مدير`);
    const pharmacyId = id('pharmacies', p);
    const closed = p >= 10 && p % 12 === 0;
    const supportsDelivery = !closed && (p < 10 || p % 7 !== 0);
    pharmacies.push({ id: pharmacyId, name: spec.name, licenseNumber: spec.license, ownerUserId: owner.id,
      status: closed ? 'SUSPENDED' : 'APPROVED', phone: spec.phone, email: owner.email, addressLine: spec.addressLine,
      district: spec.district, city: spec.city, governorate: spec.governorate,
      latitude: money(spec.lat.toFixed(6)), longitude: money(spec.lng.toFixed(6)),
      deliveryFee: p < 10 ? money(spec.deliveryFee) : money(spec.deliveryFee).div(100),
      deliveryRadiusKm: money(String(spec.radiusKm)), supportsDelivery, supportsPickup: !closed, avgPreparationMinutes: spec.prepMinutes,
      rating: money(String(p < 10 ? 360 + (p % 5) * 25 : int(340, 499))).div(100),
      isSimulated: true, approvedAt: origin, suspendedAt: closed ? at(-14 * DAY) : null,
      suspensionReason: closed ? 'الصيدلية مقفولة.' : null, ...stamp(origin),
    });
    staff.push({ id: id('pharmacy_staff', p), pharmacyId, userId: owner.id, position: 'Owner', isManager: true, createdAt: origin });
    for (let d = 0; d < 7; d++) {
      const isClosed = closed || (p >= 10 && p % 5 === 0 && d === 5);
      const start = d === 5 ? 14 : p < 10 ? 9 : (p % 5) + 7;
      const end = d === 5 ? 22 : p < 10 ? 23 : (p % 4) + 21;
      hours.push({ id: id('pharmacy_operating_hours', p * 7 + d), pharmacyId, dayOfWeek: d,
        openMinute: isClosed ? 0 : start * 60, closeMinute: isClosed ? 0 : end * 60, isClosed, createdAt: origin });
    }
  });

  const catalogue = [...MEDICINES, ...(large ? MARKET_EXAMPLES : [])];
  if (large) {
    const rxPool = shuffle(MEDICINES.filter((row) => row.rx));
    const otcPool = shuffle(MEDICINES.filter((row) => !row.rx));
    const rxNeeded = 133 - catalogue.filter((row) => row.rx).length;
    const variants = shuffle(Array.from({ length: 400 - catalogue.length }, (_, i) => i < rxNeeded));
    let ri = 0, oi = 0;
    for (const rx of variants) {
      const exemplar = rx ? rxPool[ri++ % rxPool.length] : otcPool[oi++ % otcPool.length];
      const serial = catalogue.length - MEDICINES.length - MARKET_EXAMPLES.length;
      const family = CATALOGUE_BRANDS[serial % CATALOGUE_BRANDS.length];
      const generic = exemplar.generic.replace(/[^a-z ]/gi, '');
      catalogue.push({ ...exemplar, brand: `${family} ${generic} ${pad(serial + 1, 3)}`, manufacturer: `${family} Labs` });
    }
  }
  const medicines = catalogue.map((entry, m) => {
    const medicineId = id('medicines', m);
    if (m < MEDICINES.length) {
      const hash = [...entry.brand + entry.strength].reduce((acc, char) => ((acc << 5) - acc + char.charCodeAt(0)) | 0, 0);
      identifiers.push({ id: id('medicine_identifiers', m * 2), medicineId, type: 'NATIONAL_CODE', value: pad(Math.abs(hash), 9), createdAt: origin });
    }
    // A real EAN-13 under the Egyptian GS1 prefix: twelve digits plus the check digit computed from them.
    identifiers.push({ id: id('medicine_identifiers', m * 2 + 1), medicineId, type: 'BARCODE', value: ean13(`622${pad(m + 1, 9)}`), createdAt: origin });
    const brandName = m < MEDICINES.length ? `${CATALOGUE_BRANDS[m % CATALOGUE_BRANDS.length]} ${entry.generic} ${entry.strength}` : entry.brand;
    return { id: medicineId, genericName: entry.generic, brandName, activeIngredient: entry.ingredient,
      strength: entry.strength, dosageForm: entry.form, packSize: entry.pack, manufacturer: entry.manufacturer,
      requiresPrescription: entry.rx, isSimulated: true, description: null, ...stamp(origin) } satisfies Prisma.MedicineCreateManyInput;
  });
  const unavailable = new Set(large ? medicines.slice(-8).map((m) => m.id) : []);
  const stockByMedicine = new Map<string, StockRow[]>();
  const stockAt = new Map<string, StockRow>();
  // Base in integer piastres is converted directly to Decimal EGP; all arithmetic on money is Decimal.
  const bases = medicines.map((_, i) => money(String(i % 31 === 0 ? int(17000, 78000) : int(850, 24000))).div(100));
  pharmacies.forEach((ph, p) => {
    const available = medicines.map((_, i) => i).filter((i) => !unavailable.has(medicines[i].id));
    const count = large ? int(120, 280) : 22 + (p % 6) * 4;
    const slice = large ? shuffle(available).slice(0, count) : Array.from({ length: count }, (_, i) => (p * 7 + i) % medicines.length);
    slice.forEach((m, slot) => {
      const roll = int(1, 100);
      const quantity = roll <= 7 ? 0 : roll <= 17 ? int(1, 3) : int(8, 90);
      const countedAt = at(-int(5, slot % 5 === 0 ? 24 * 26 * 60 : 3 * 24 * 60) * MINUTE);
      const row = { id: id('inventory', p * 400 + m), pharmacyId: ph.id, medicineId: medicines[m].id, quantity,
        reservedQuantity: 0, price: bases[m].mul(int(800, 1200)).div(1000).toDecimalPlaces(2), currency: 'EGP',
        batchNumber: `SIM-V2-${pad(p + 1)}-${pad(m + 1)}`, expiresAt: at(int(45, 720) * DAY), lastCountedAt: countedAt,
        createdAt: origin, updatedAt: countedAt };
      inventory.push(row);
      stockAt.set(keyOf(ph.id, row.medicineId), row);
      if (!stockByMedicine.has(row.medicineId)) stockByMedicine.set(row.medicineId, []);
      stockByMedicine.get(row.medicineId)!.push(row);
    });
  });

  const units = (rx: number, pos: number, medicine: number | null, quantity: number, createdAt: Date, includeForm = true) => {
    const m = medicine === null ? undefined : medicines[medicine];
    const row = { id: id('prescription_items', rx * 6 + pos), prescriptionId: id('prescriptions', rx), position: pos,
      medicineId: m?.id ?? null, rawName: m?.brandName ?? 'دوا غير موجود في الكتالوج', strength: m?.strength,
      dosageForm: includeForm ? m?.dosageForm : undefined, quantity, ...stamp(createdAt) };
    rxItems.push(row);
    return row;
  };
  const demoRxAt = at(-5 * DAY);
  const demoRx = [
    { patientId: participants[0].id, status: 'CONFIRMED' as const, doctorName: 'د. أحمد سمير', issuedAt: demoRxAt, confirmedAt: demoRxAt, notes: 'وصفة موقعة من الطبيب.' },
    { patientId: participants[0].id, status: 'DRAFT' as const, doctorName: 'د. هالة منصور', notes: 'مسودة - لم يتم التأكيد بعد.' },
    { patientId: participants[1].id, status: 'CONFIRMED' as const, doctorName: 'د. عمرو زكي', confirmedAt: demoRxAt },
  ];
  demoRx.forEach((row, i) => prescriptions.push({ id: id('prescriptions', i), ...row, ...stamp(demoRxAt) }));
  [0, 1, 2].forEach((m, i) => units(0, i, m, i + 1, demoRxAt));
  units(1, 0, 10, 1, demoRxAt, false);
  units(1, 1, null, 2, demoRxAt, false);
  [20, 21].forEach((m, i) => units(2, i, m, 1, demoRxAt));

  const standalone = large ? 40 : demoRx.length;
  const orderPrescriptions = large ? 200 - standalone : 0;
  const retries = large ? 300 - orderPrescriptions : 0;
  for (let r = demoRx.length; r < standalone; r++) {
    const patient = participants[r % participants.length];
    const status: PrescriptionStatus = r % 4 === 0 ? 'CANCELLED' : r % 4 === 1 ? 'DRAFT' : 'CONFIRMED';
    const createdAt = at(-int(2, 38) * DAY + int(0, 600) * MINUTE);
    const changedAt = new Date(+createdAt + HOUR);
    prescriptions.push({ id: id('prescriptions', r), patientId: patient.id, status, doctorName: 'د. هناء عادل',
      issuedAt: createdAt, confirmedAt: status === 'CONFIRMED' ? changedAt : null, cancelledAt: status === 'CANCELLED' ? changedAt : null,
      notes: SIM, createdAt, updatedAt: status === 'DRAFT' ? createdAt : changedAt });
    const selected = shuffle(medicines.slice(0, -8).map((_, i) => i)).slice(0, int(1, 6));
    if (r % 4 === 1 || r % 11 === 0) selected[0] = medicines.length - 1 - r % 8;
    selected.forEach((m, i) => units(r, i, m, int(1, 3), createdAt));
  }

  type StockAction = { stock: StockRow; quantity: number; action: 'reserve' | 'release' | 'consume'; date: Date; orderId: string };
  const stockActions: StockAction[] = [];
  const medicineIndex = new Map(medicines.map((m, i) => [m.id, i]));
  const eligible = pharmacies.filter((p) => p.status === 'APPROVED');
  const stockByPharmacy = new Map(eligible.map((p) => [p.id, inventory.filter((row) => row.pharmacyId === p.id && row.quantity >= 8)]));

  for (let r = 0; r < orderPrescriptions; r++) {
    const patient = participants[r % participants.length];
    const address = patient.pins[r % patient.pins.length];
    const target = ORDER_STATUSES[r % ORDER_STATUSES.length];
    const split = target === 'PHARMACY_CONFIRMATION' || target === 'PARTIALLY_FULFILLED' || (r % 9 === 0 && !['OUT_FOR_DELIVERY', 'READY_FOR_PICKUP'].includes(target));
    const ranked = eligible.map((ph) => ({ ph, km: distance(ph, address) })).sort((a, b) => a.km - b.km);
    const canDeliver = ranked.filter(({ ph, km }) => ph.supportsDelivery && km <= ph.deliveryRadiusKm.toNumber());
    const pickup = target === 'READY_FOR_PICKUP' || target !== 'OUT_FOR_DELIVERY' && (r % 4 === 0 || canDeliver.length < (split ? 2 : 1));
    const method = pickup ? 'PICKUP' : 'DELIVERY';
    const nearby = pickup ? ranked : canDeliver;
    assert(nearby.length >= (split ? 2 : 1), `No suitable nearby pharmacies for fixture ${r}`);
    // Rotate through the closest options to avoid sending every order to one branch.
    const chosen = shuffle(nearby.slice(0, 6)).slice(0, split ? 2 : 1);
    const selections: { stock: StockRow; qty: number; item: RxItem }[] = [];
    const selected = new Set<string>();
    const size = int(split ? 2 : 1, 6);
    const placedAt = ['COMPLETED', 'CANCELLED'].includes(target) ? at(-int(2, 47) * DAY + int(0, 1200) * MINUTE) : at(-int(15, 24) * MINUTE);
    const priorAt = at(+placedAt - +asOf - int(1, 3) * DAY);
    const rxAt = new Date(+(r < retries ? priorAt : placedAt) - HOUR);
    const rxNumber = standalone + r;
    for (let i = 0; i < size; i++) {
      const { ph } = chosen[i % chosen.length];
      const candidates = stockByPharmacy.get(ph.id)!.filter((row) => !selected.has(row.medicineId) && row.quantity - row.reservedQuantity >= 3);
      const row = candidates[int(0, candidates.length - 1)];
      assert(row, `No stock for fixture ${r}/${i}`);
      selected.add(row.medicineId);
      const qty = int(1, 3);
      selections.push({ stock: row, qty, item: units(rxNumber, i, medicineIndex.get(row.medicineId)!, qty, rxAt) });
    }
    const rxId = id('prescriptions', rxNumber);
    prescriptions.push({ id: rxId, patientId: patient.id, status: target === 'COMPLETED' ? 'FULFILLED' : target === 'CANCELLED' ? 'OPTIMIZED' : 'ORDERED',
      doctorName: `د. ${FIRST_NAMES[r % 30]} ${FAMILY_NAMES[r % 20]}`, notes: SIM, issuedAt: rxAt,
      confirmedAt: new Date(+rxAt + 5 * MINUTE), createdAt: rxAt, updatedAt: new Date(+placedAt + 12 * MINUTE) });

    const buildOrder = (status: OrderStatus, createdAt: Date, retry: boolean) => {
      const o = orders.length;
      const orderId = id('orders', o), requestId = id('optimization_requests', o), planId = id('fulfillment_plans', o);
      const orderAt = (offset: number) => new Date(+createdAt + offset * MINUTE);
      const paymentMethod = status === 'PAYMENT_PENDING' ? (o % 2 ? 'MOCK_CARD' : 'MOCK_WALLET') : (['CASH_ON_DELIVERY', 'MOCK_CARD', 'MOCK_WALLET'] as const)[o % 3];
      const cash = paymentMethod === 'CASH_ON_DELIVERY';
      const digital = cash ? [] : ['PAYMENT_PENDING' as const];
      const ready = pickup ? 'READY_FOR_PICKUP' : 'OUT_FOR_DELIVERY';
      const processing: OrderStatus[] = ['PENDING_CONFIRMATION', 'PHARMACY_CONFIRMATION', 'RESERVED', ...digital, 'PROCESSING'];
      const path: OrderStatus[] = status === 'CANCELLED' ? ['PENDING_CONFIRMATION', ...(o % 3 === 0 ? ['PHARMACY_CONFIRMATION' as const] : []), 'CANCELLED']
        : status === 'PARTIALLY_FULFILLED' ? ['PENDING_CONFIRMATION', 'PHARMACY_CONFIRMATION', status]
        : status === 'COMPLETED' || status === ready ? [...processing, ready, ...(status === 'COMPLETED' ? [status] : [])]
        : processing.slice(0, processing.indexOf(status) + 1);
      const eventAt = (state: OrderStatus) => path.includes(state) ? orderAt(2 * path.indexOf(state)) : null;
      const last = orderAt(2 * (path.length - 1));
      const partFee = (ph: PharmacyRow) => pickup ? ZERO : ph.deliveryFee;
      const subtotal = total(selections.map(({ stock, qty }) => stock.price.mul(qty)));
      const fees = total(chosen.map(({ ph }) => partFee(ph)));
      const travel = pickup ? total(chosen.map(({ km }) => money(km.toFixed(3)).mul(2).mul(TRAVEL_PER_KM))).toDecimalPlaces(2) : ZERO;
      const estimate = Math.max(...chosen.map(({ ph, km }) => ph.avgPreparationMinutes + Math.ceil(km * (pickup ? 3 : 4))));
      const splitPenalty = SPLIT_FEE.mul(chosen.length - 1), timePenalty = PER_MINUTE.mul(estimate);
      const penalties = splitPenalty.plus(timePenalty), amount = total([subtotal, fees, travel, penalties]);
      const datePart = `${String(createdAt.getFullYear() % 100).padStart(2, '0')}${pad(createdAt.getMonth() + 1, 2)}${pad(createdAt.getDate(), 2)}`;
      const orderNumber = `RSH-${datePart}-${pad(o + 1, 6)}`;
      requests.push({ id: requestId, patientId: patient.id, prescriptionId: rxId, addressId: address.id, fulfillmentMethod: method,
        status: 'SUCCEEDED', priority: 'BALANCED', requestPayload: { simulated: true }, responsePayload: { simulated: true },
        durationMs: int(15, 850), createdAt: orderAt(-2), completedAt: orderAt(-1) });
      plans.push({ id: planId, optimizationRequestId: requestId, kind: 'BALANCED', totalMedicineCost: subtotal, totalDeliveryCost: fees,
        totalTransportationCost: travel, splitPenalty, timePenalty, uncertaintyPenalty: ZERO, totalCost: amount,
        pharmacyCount: chosen.length, estimatedDeliveryMinutes: estimate, isFeasible: true, explanation: SIM, rank: 0, createdAt: orderAt(-1) });
      orders.push({ id: orderId, orderNumber, patientId: patient.id, prescriptionId: rxId, planId,
        status, fulfillmentMethod: method, paymentMethod, addressId: address.id, subtotal, deliveryFees: fees, transportationCost: travel,
        penalties, totalAmount: amount, currency: 'EGP', notes: retry ? 'محاولة سابقة، ألغاها المريض قبل إعادة الطلب.' : null,
        estimatedDeliveryMinutes: estimate, placedAt: createdAt, confirmedAt: eventAt('RESERVED'),
        completedAt: eventAt('COMPLETED'), cancelledAt: eventAt('CANCELLED'),
        cancellationReason: status === 'CANCELLED' ? 'أُلغي قبل الدفع.' : null, updatedAt: last });
      const paymentStatus: PaymentStatus = status === 'CANCELLED' ? (cash ? 'PENDING' : (o % 2 ? 'REFUNDED' : 'FAILED'))
        : status === 'COMPLETED' || !cash && ['PROCESSING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'].includes(status) ? 'PAID'
        : !cash && status === 'RESERVED' ? 'AUTHORIZED' : 'PENDING';
      payments.push({ id: id('payments', o), orderId, method: paymentMethod, status: paymentStatus, amount, currency: 'EGP',
        provider: cash ? 'cash' : 'mock', providerReference: cash ? null : `SIM-MOCK-${pad(o + 1, 6)}`,
        paidAt: paymentStatus === 'REFUNDED' ? orderAt(1) : paymentStatus === 'PAID' ? (cash ? last : eventAt('PROCESSING')) : null,
        failureReason: paymentStatus === 'FAILED' ? 'الدفع ماكملش.' : null, createdAt, updatedAt: last });
      path.forEach((toStatus, index) => {
        const owner = chosen[0].ph.ownerUserId;
        const actorRole = index === 0 || status === 'CANCELLED' && toStatus === 'CANCELLED' ? 'PATIENT' : 'PHARMACY';
        events.push({ id: id('order_status_events', o * 10 + index), orderId, fromStatus: path[index - 1] ?? null, toStatus,
          actorUserId: actorRole === 'PATIENT' ? patient.id : owner, actorRole, note: index === 0 ? 'الطلب اتعمل' : `حالة الطلب: ${toStatus}`,
          createdAt: orderAt(2 * index) });
      });
      const allocationByPharmacy = new Map<string, { id: string; status: AllocationStatus }>();
      chosen.forEach(({ ph }, p) => {
        const allocationId = id('pharmacy_order_allocations', o * 2 + p);
        const aStatus: AllocationStatus = status === 'CANCELLED' ? 'CANCELLED' : status === 'COMPLETED' ? 'FULFILLED'
          : status === ready ? 'READY' : status === 'PARTIALLY_FULFILLED' ? (p === 0 ? 'CONFIRMED' : 'REJECTED')
          : status === 'PENDING_CONFIRMATION' || status === 'PHARMACY_CONFIRMATION' && p > 0 ? 'PENDING_CONFIRMATION' : 'CONFIRMED';
        allocationByPharmacy.set(ph.id, { id: allocationId, status: aStatus });
        allocations.push({ id: allocationId, orderId, pharmacyId: ph.id, status: aStatus,
          subtotal: total(selections.filter(({ stock }) => stock.pharmacyId === ph.id).map(({ stock, qty }) => stock.price.mul(qty))),
          deliveryFee: partFee(ph), estimatedReadyMinutes: ph.avgPreparationMinutes,
          confirmedAt: aStatus === 'CONFIRMED' || aStatus === 'READY' || aStatus === 'FULFILLED' ? orderAt(status === 'PHARMACY_CONFIRMATION' ? 2 : 2 + p) : null,
          rejectedAt: aStatus === 'REJECTED' ? last : null, rejectionReason: aStatus === 'REJECTED' ? 'الصيدلية ماقدرتش توفّر الأصناف.' : null,
          readyAt: aStatus === 'READY' || aStatus === 'FULFILLED' ? eventAt(ready) : null,
          completedAt: aStatus === 'FULFILLED' ? last : null, createdAt, updatedAt: last });
        if (!pickup && (status === 'PROCESSING' || status === 'OUT_FOR_DELIVERY' || status === 'COMPLETED')) {
          tasks.push({ id: id('delivery_tasks', o * 2 + p), orderId, allocationId,
            status: status === 'COMPLETED' ? 'DELIVERED' : status === 'OUT_FOR_DELIVERY' ? 'IN_TRANSIT' : 'PENDING',
            courierName: status === 'PROCESSING' ? null : 'مندوب روشيتي', estimatedMinutes: estimate,
            pickedUpAt: eventAt('OUT_FOR_DELIVERY'), deliveredAt: eventAt('COMPLETED'), notes: SIM, createdAt: eventAt('PROCESSING')!, updatedAt: last });
        }
      });
      selections.forEach(({ stock, qty, item }, i) => {
        const m = medicines[medicineIndex.get(stock.medicineId)!];
        const line = { medicineId: stock.medicineId, prescriptionItemId: item.id, quantity: qty, unitPrice: stock.price, lineTotal: stock.price.mul(qty) };
        planItems.push({ ...line, id: id('fulfillment_plan_items', o * 6 + i), planId, pharmacyId: stock.pharmacyId, inventoryId: stock.id, createdAt: orderAt(-1) });
        orderItems.push({ ...line, id: id('order_items', o * 6 + i), orderId, nameSnapshot: `${m.brandName} ${m.strength} (${m.packSize})`, createdAt });
        const allocation = allocationByPharmacy.get(stock.pharmacyId)!;
        const reservationStatus: ReservationStatus = status === 'COMPLETED' ? 'CONSUMED' : status === 'CANCELLED' || allocation.status === 'REJECTED' ? 'RELEASED' : 'ACTIVE';
        reservations.push({ id: id('inventory_reservations', o * 6 + i), inventoryId: stock.id, orderId, pharmacyOrderAllocationId: allocation.id,
          quantity: qty, status: reservationStatus, createdAt, expiresAt: orderAt(30),
          consumedAt: reservationStatus === 'CONSUMED' ? last : null, releasedAt: reservationStatus === 'RELEASED' ? last : null });
        stockActions.push({ stock, quantity: qty, action: 'reserve', date: createdAt, orderId });
        if (reservationStatus === 'ACTIVE') stock.reservedQuantity += qty;
        else stockActions.push({ stock, quantity: qty, action: reservationStatus === 'CONSUMED' ? 'consume' : 'release', date: last, orderId });
      });
    };
    // Real cancellation returns the prescription to OPTIMIZED; every retry is
    // already terminal before the later checkout, using its own plan.
    if (r < retries) buildOrder('CANCELLED', priorAt, true);
    buildOrder(target, placedAt, false);
  }

  const actionsByStock = new Map<string, StockAction[]>();
  for (const action of stockActions) {
    if (!actionsByStock.has(action.stock.id)) actionsByStock.set(action.stock.id, []);
    actionsByStock.get(action.stock.id)!.push(action);
  }
  for (const row of inventory) {
    const actions = actionsByStock.get(row.id) ?? [];
    let quantity = row.quantity + actions.reduce((acc, action) => acc + (action.action === 'consume' ? action.quantity : 0), 0);
    // Include enough opening stock for historical fixture orders to run concurrently;
    // add a documented reconciliation for units not consumed by completed checkouts.
    const buffer = actions.reduce((acc, action) => acc + (action.action === 'reserve' ? action.quantity : 0), 0);
    quantity += buffer;
    let held = 0;
    const addHistory = (q: number, h: number, reason: InventoryChangeReason, date: Date, orderId?: string) => {
      history.push({ id: id('inventory_history', history.length), inventoryId: row.id, change: q - quantity,
        quantityBefore: quantity, quantityAfter: q, reservedBefore: held, reservedAfter: h, reason,
        note: SIM, referenceType: orderId ? 'Order' : null, referenceId: orderId ?? null, createdAt: date });
      quantity = q;
      held = h;
    };
    const initial = quantity;
    quantity = 0;
    addHistory(initial, 0, 'RESTOCK', origin);
    actions.sort((left, right) => +left.date - +right.date).forEach((action) => {
      if (action.action === 'reserve') addHistory(quantity, held + action.quantity, 'RESERVATION', action.date, action.orderId);
      else if (action.action === 'release') addHistory(quantity, held - action.quantity, 'RELEASE', action.date, action.orderId);
      else addHistory(quantity - action.quantity, held - action.quantity, 'SALE', action.date, action.orderId);
    });
    const last = actions.at(-1)?.date ?? origin;
    if (buffer) addHistory(row.quantity, held, 'CORRECTION', new Date(+last + 1));
    assert.equal(held, row.reservedQuantity);
    assert.equal(quantity, row.quantity);
    row.updatedAt = new Date(Math.max(+row.lastCountedAt, +last + (buffer ? 1 : 0)));
  }
  // Verified doctors. One approved doctor signs a real electronic prescription
  // below; the other two show the pending and rejected states.
  const doctorProfiles: Prisma.DoctorProfileCreateManyInput[] = [];
  const doctorSeeds = [
    { email: 'doctor@roshyti.demo', phone: '+201000000004', name: 'د. أحمد سمير', license: 'MD-EG-200001',
      specialty: 'باطنة', clinic: 'عيادة النيل', status: 'APPROVED' as const },
    { email: 'doctor-pending@roshyti.demo', phone: '+201000000005', name: 'د. هالة منصور', license: 'MD-EG-200002',
      specialty: 'أطفال', clinic: 'عيادة الأمل', status: 'PENDING' as const },
    { email: 'doctor-rejected@roshyti.demo', phone: '+201000000006', name: 'د. عمرو زكي', license: 'SIM-EG-MD-0003',
      specialty: 'قلب', clinic: 'مركز القلب', status: 'REJECTED' as const },
  ];
  const doctors = doctorSeeds.map((spec, d) => {
    const user = addUser(200 + d, 3, spec.email, spec.phone, spec.name);
    const profileId = id('doctor_profiles', d);
    doctorProfiles.push({ id: profileId, userId: user.id, fullName: spec.name, licenseNumber: spec.license,
      specialty: spec.specialty, clinicName: spec.clinic, clinicAddress: `شارع ${d + 4}، الدقي`,
      latitude: money((30.0381 + d * 0.004).toFixed(6)), longitude: money((31.2122 + d * 0.004).toFixed(6)),
      phone: spec.phone, status: spec.status, isSimulated: true,
      approvedAt: spec.status === 'APPROVED' ? origin : null,
      rejectedAt: spec.status === 'REJECTED' ? at(-3 * DAY) : null,
      rejectionReason: spec.status === 'REJECTED' ? 'مش قادرين نتحقق من الترخيص.' : null, ...stamp(origin) });
    return { ...user, profileId, spec };
  });

  // A signed electronic prescription for the first demo patient, so the
  // verification endpoint has a real signature to check out of the box.
  const signedDoctor = doctors[0];
  const signedItems = [
    { medicineId: medicines[0].id, medicineName: `${medicines[0].brandName} ${medicines[0].strength}`,
      quantity: 2, dosage: 'قرص كل 12 ساعة', instructions: 'بعد الأكل لمدة 7 أيام' },
    { medicineId: medicines[1].id, medicineName: `${medicines[1].brandName} ${medicines[1].strength}`,
      quantity: 1, dosage: 'قرص يومياً', instructions: 'قبل النوم' },
  ];
  const electronicRxId = id('prescriptions', 200);
  const electronicRxAt = at(-2 * DAY);
  const electronicPayload = canonicalPayload({
    prescriptionId: electronicRxId,
    doctorId: signedDoctor.profileId,
    doctorName: signedDoctor.spec.name,
    doctorLicenseNumber: signedDoctor.spec.license,
    issuedAt: electronicRxAt.toISOString().slice(0, 10),
    items: signedItems,
  });
  prescriptions.push({ id: electronicRxId, patientId: participants[0].id, status: 'CONFIRMED',
    origin: 'ELECTRONIC', doctorId: signedDoctor.profileId, doctorName: signedDoctor.spec.name,
    issuedAt: electronicRxAt, notes: `${SIM} وصفة إلكترونية موقعة.`, signature: signPayload(electronicPayload),
    signaturePayloadHash: payloadHash(electronicPayload), signedAt: electronicRxAt,
    verificationCode: 'RXSEED0001', claimCode: null, claimCodeExpiresAt: null, claimedAt: null,
    confirmedAt: electronicRxAt, createdAt: electronicRxAt, updatedAt: electronicRxAt });
  signedItems.forEach((item, i) => {
    rxItems.push({ id: id('prescription_items', 1200 + i), prescriptionId: electronicRxId, position: i,
      medicineId: item.medicineId, rawName: item.medicineName, strength: medicines[i].strength,
      dosageForm: medicines[i].dosageForm, quantity: item.quantity, dosage: item.dosage,
      instructions: item.instructions, createdAt: electronicRxAt, updatedAt: electronicRxAt });
  });

  const auditLogs: Prisma.AuditLogCreateManyInput[] = [{ id: id('audit_logs', 0), actorUserId: admin.id, actorRole: 'ADMIN' as const, action: 'seed.completed', entityType: 'Platform',
      entityId: 'demo-seed-v2', createdAt: asOf, metadata: { size, pharmacies: pharmacies.length, medicines: medicines.length, inventoryRows: inventory.length, note: SIM } }];
  const rows = {
    roles, users, customer_profiles: profiles, doctor_profiles: doctorProfiles,
    prescription_dispensing_checks: [] as Prisma.PrescriptionDispensingCheckCreateManyInput[],
    prescription_ocr_extractions: [] as Prisma.PrescriptionOcrExtractionCreateManyInput[], addresses, pharmacies, pharmacy_staff: staff, pharmacy_operating_hours: hours,
    medicines, medicine_identifiers: identifiers, inventory, prescriptions, prescription_items: rxItems, optimization_requests: requests,
    fulfillment_plans: plans, fulfillment_plan_items: planItems, orders, order_items: orderItems, pharmacy_order_allocations: allocations,
    payments, delivery_tasks: tasks, order_status_events: events, inventory_reservations: reservations, inventory_history: history,
    platform_config: CONFIG.map((row, i) => ({ ...row, id: id('platform_config', i), ...stamp(origin) })),
    audit_logs: auditLogs,
  } satisfies Record<Table, readonly {id?: string}[]>;
  return { rows, stockAt, stockByMedicine, bases, unavailable };
}

function group<T>(rows: readonly T[], by: (row: T) => string) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const k = by(row);
    const previous = groups.get(k);
    if (previous) previous.push(row);
    else groups.set(k, [row]);
  }
  return groups;
}
function distribution<T extends string>(keys: readonly T[], data: readonly T[]) {
  return Object.fromEntries(keys.map((key) => [key, data.filter((value) => value === key).length]));
}

function verifyDataset(dataset: ReturnType<typeof buildDataset>, config: ReturnType<typeof options>) {
  const { rows, stockAt, stockByMedicine, bases, unavailable } = dataset;
  const large = config.size === 'large';
  const checks: string[] = [];
  assert.equal(rows.pharmacies.length, large ? 50 : 10);
  assert.equal(rows.medicines.length, large ? 400 : 50);
  assert.equal(rows.customer_profiles.length, large ? 60 : 2);
  assert.equal(rows.prescriptions.length, large ? 201 : 4);
  assert.equal(rows.doctor_profiles.length, 3);
  assert.equal(rows.doctor_profiles.filter((d) => d.status === 'APPROVED').length, 1);
  assert.equal(rows.orders.length, large ? 300 : 0);
  const ids = new Set<string>();
  for (const [table, tableRows] of Object.entries(rows) as [Table, { id?: string }[]][]) {
    const [kind] = TABLES[table];
    for (const row of tableRows) {
      assert(row.id && row.id >= uuid(kind, 0) && row.id < uuid(kind + 1, 0) && !ids.has(row.id), `Bad/duplicate ID in ${table}`);
      ids.add(row.id);
    }
  }
  const unique = <T>(values: T[]) => assert.equal(new Set(values).size, values.length);
  unique(rows.users.map((u) => u.email));
  unique(rows.users.map((u) => u.phone));
  unique(rows.pharmacies.map((p) => p.licenseNumber));
  unique(rows.pharmacies.map((p) => `${p.latitude},${p.longitude}`));
  unique(rows.medicine_identifiers.map((m) => `${m.type}/${m.value}`));
  unique(rows.pharmacy_order_allocations.map((a) => `${a.orderId}/${a.pharmacyId}`));
  unique(rows.orders.map((o) => o.orderNumber));
  unique(rows.orders.map((o) => o.planId));
  assert(rows.users.every((u) => /^\+20(?:10|11|12|15)\d{8}$/.test(u.phone)));
  assert(rows.pharmacies.every((p) => p.isSimulated) && rows.medicines.every((m) => m.isSimulated) && rows.addresses.every((a) => a.isSimulated));
  const addressByProfile = group(rows.addresses, (a) => a.customerProfileId);
  const profileByUser = new Map(rows.customer_profiles.map((p) => [p.userId, p.id!]));
  const addressById = new Map(rows.addresses.map((a) => [a.id, a]));
  for (const profile of rows.customer_profiles) {
    const pins = addressByProfile.get(profile.id!) ?? [];
    assert(pins.length >= 1 && pins.length <= 3 && pins.filter((a) => a.isDefault).length === 1);
    assert(pins.every((a) => a.latitude.gte('29.80') && a.latitude.lte('30.30') && a.longitude.gte('30.88') && a.longitude.lte('31.68')));
  }
  const hoursByPharmacy = group(rows.pharmacy_operating_hours, (h) => h.pharmacyId);
  for (const pharmacy of rows.pharmacies) {
    const schedule = hoursByPharmacy.get(pharmacy.id)!;
    assert.equal(schedule.length, 7);
    assert.deepEqual(schedule.map((h) => h.dayOfWeek), [0, 1, 2, 3, 4, 5, 6]);
    assert(schedule.every((h) => h.isClosed ? h.openMinute === 0 && h.closeMinute === 0 : h.openMinute >= 0 && h.openMinute < h.closeMinute && h.closeMinute <= 1440));
    if (pharmacy.status === 'SUSPENDED') assert(!pharmacy.supportsDelivery && !pharmacy.supportsPickup && schedule.every((h) => h.isClosed));
  }
  assert.equal(rows.medicine_identifiers.filter((row) => row.type === 'BARCODE').length, rows.medicines.length);
  const rxRequired = rows.medicines.filter((m) => m.requiresPrescription).length;
  if (large) assert.equal(rxRequired, 133);
  checks.push('Target counts, unique keys, simulated flags, barcodes, coordinates, address defaults, weekly hours, and Rx-required ratio');

  const stockByPharmacy = group(rows.inventory, (r) => r.pharmacyId);
  const historyByStock = group(rows.inventory_history, (h) => h.inventoryId);
  const reservationByStock = group(rows.inventory_reservations, (r) => r.inventoryId);
  const medicines = new Map(rows.medicines.map((m, i) => [m.id, i]));
  const assertMoney = (...values: unknown[]) => {
    for (const v of values) assert(v instanceof Prisma.Decimal && v.gte(0) && v.decimalPlaces() <= 2, `Expected nonnegative two-decimal money: ${String(v)}`);
  };
  assertMoney(...rows.pharmacies.map((p) => p.deliveryFee));
  for (const stock of rows.inventory) {
    assertMoney(stock.price);
    assert(stock.reservedQuantity >= 0 && stock.reservedQuantity <= stock.quantity && stock.quantity >= 0);
    const base = bases[medicines.get(stock.medicineId)!];
    assert(stock.price.gte(base.mul('0.80').toDecimalPlaces(2)) && stock.price.lte(base.mul('1.20').toDecimalPlaces(2)));
    assert.equal(stock.reservedQuantity, (reservationByStock.get(stock.id) ?? []).filter((r) => r.status === 'ACTIVE').reduce((sum, r) => sum + r.quantity, 0));
    let previousQuantity = 0, previousReserved = 0, previousAt = 0;
    for (const h of historyByStock.get(stock.id)!) {
      assert.equal(h.quantityBefore, previousQuantity);
      assert.equal(h.reservedBefore, previousReserved);
      assert.equal(h.quantityAfter - h.quantityBefore, h.change);
      assert(h.reservedAfter >= 0 && h.reservedAfter <= h.quantityAfter && +h.createdAt! >= previousAt);
      [previousQuantity, previousReserved, previousAt] = [h.quantityAfter, h.reservedAfter, +h.createdAt!];
    }
    assert.equal(stock.quantity, previousQuantity);
    assert.equal(stock.reservedQuantity, previousReserved);
    assert(+stock.lastCountedAt <= +stock.updatedAt! && +stock.updatedAt! <= +config.asOf);
  }
  const coverage = rows.pharmacies.map((p) => stockByPharmacy.get(p.id)!.length);
  if (large) assert(coverage.every((count) => count >= 120 && count <= 280));
  assert.equal(stockAt.size, rows.inventory.length);
  assert(rows.inventory.some((r) => r.quantity === 0) && rows.inventory.some((r) => r.quantity > 0 && r.quantity <= 3));
  assert(rows.inventory.some((r) => +config.asOf - +r.lastCountedAt > 7 * DAY));
  checks.push('Unique inventory pairs, coverage bounds, base-price variation, Decimal money, nonnegative stock, active reservation totals, history replay, and freshness');

  const rxById = new Map(rows.prescriptions.map((r) => [r.id!, r]));
  const rxLines = group(rows.prescription_items, (i) => i.prescriptionId);
  const rxLineById = new Map(rows.prescription_items.map((i) => [i.id, i]));
  let noStockCount = 0;
  for (const rx of rows.prescriptions) {
    assert(rx.patientId && profileByUser.has(rx.patientId));
    const items = rxLines.get(rx.id!) ?? [];
    assert(items.length >= 1 && items.length <= 6);
    assert(items.every((i, index) => i.position === index && i.quantity > 0 && (i.medicineId == null || medicines.has(i.medicineId))));
    if (items.some((i) => i.medicineId && unavailable.has(i.medicineId))) noStockCount++;
  }
  if (large) assert(noStockCount > 0 && [...unavailable].every((m) => !stockByMedicine.has(m)));
  checks.push('Prescription ownership, one to six ordered items, catalogue references, and deliberately unstocked items');

  const orderStatuses = distribution(ORDER_STATUSES, rows.orders.map((o) => o.status!));
  if (large) assert(Object.values(orderStatuses).every((n) => n > 0));
  const pharmacyById = new Map(rows.pharmacies.map((p) => [p.id, p]));
  const requestById = new Map(rows.optimization_requests.map((r) => [r.id!, r]));
  const planById = new Map(rows.fulfillment_plans.map((p) => [p.id!, p]));
  const linesByPlan = group(rows.fulfillment_plan_items, (l) => l.planId);
  const itemsByOrder = group(rows.order_items, (i) => i.orderId);
  const allocationsByOrder = group(rows.pharmacy_order_allocations, (a) => a.orderId);
  const paymentByOrder = group(rows.payments, (p) => p.orderId);
  const reservationsByOrder = group(rows.inventory_reservations, (r) => r.orderId!);
  const eventByOrder = group(rows.order_status_events, (e) => e.orderId);
  const orderByRx = group(rows.orders, (o) => o.prescriptionId!);
  const deliveryByOrder = group(rows.delivery_tasks, (d) => d.orderId);
  for (const orders of orderByRx.values()) {
    orders.sort((a, b) => +a.placedAt! - +b.placedAt!);
    for (let i = 0; i < orders.length - 1; i++) {
      assert(orders[i].status === 'CANCELLED' && +orders[i].cancelledAt! < +orders[i + 1].placedAt!);
    }
  }
  for (const order of rows.orders) {
    const rx = rxById.get(order.prescriptionId!)!;
    const address = addressById.get(order.addressId!)!;
    const plan = planById.get(order.planId!)!;
    const request = requestById.get(plan.optimizationRequestId)!;
    assert.equal(rx.patientId, order.patientId);
    assert(+rx.confirmedAt! < +order.placedAt!);
    assert.equal(address.customerProfileId, profileByUser.get(order.patientId));
    assert.equal(order.fulfillmentMethod, request.fulfillmentMethod);
    assert.equal(order.patientId, request.patientId);
    assert.equal(order.prescriptionId, request.prescriptionId);
    assert.equal(order.addressId, request.addressId);
    assert(+request.createdAt! <= +request.completedAt! && +request.completedAt! <= +order.placedAt!);
    const items = itemsByOrder.get(order.id!)!;
    const lines = linesByPlan.get(plan.id!)!;
    const allocations = allocationsByOrder.get(order.id!)!;
    const payments = paymentByOrder.get(order.id!)!;
    const reservations = reservationsByOrder.get(order.id!)!;
    const delivery = deliveryByOrder.get(order.id!) ?? [];
    assert.equal(items.length, rxLines.get(order.prescriptionId!)!.length);
    assert.equal(items.length, lines.length);
    assert.equal(items.length, reservations.length);
    assert.equal(allocations.length, plan.pharmacyCount);
    assert.equal(payments.length, 1);
    for (const line of lines) {
      const item = items.find((i) => i.prescriptionItemId === line.prescriptionItemId)!;
      const allocation = allocations.find((a) => a.pharmacyId === line.pharmacyId)!;
      const rxLine = rxLineById.get(line.prescriptionItemId!)!;
      const stock = stockAt.get(keyOf(allocation.pharmacyId, line.medicineId))!;
      const reservation = reservations.find((r) => r.pharmacyOrderAllocationId === allocation.id && r.inventoryId === stock.id)!;
      assert(stock && stock.quantity > 0 && stock.id === line.inventoryId && stock.price.eq(item.unitPrice as Prisma.Decimal));
      assert(rxLine.prescriptionId === order.prescriptionId && rxLine.medicineId === item.medicineId && item.medicineId === line.medicineId);
      assert(rxLine.quantity === line.quantity && line.quantity === item.quantity && item.quantity === reservation.quantity);
      assertMoney(line.unitPrice, line.lineTotal, item.unitPrice, item.lineTotal);
      assert((line.unitPrice as Prisma.Decimal).mul(line.quantity).eq(line.lineTotal as Prisma.Decimal));
      assert((line.lineTotal as Prisma.Decimal).eq(item.lineTotal as Prisma.Decimal));
      const expectedReservation = order.status === 'COMPLETED' ? 'CONSUMED' : order.status === 'CANCELLED' || allocation.status === 'REJECTED' ? 'RELEASED' : 'ACTIVE';
      assert.equal(reservation.status, expectedReservation);
      assert(+reservation.createdAt! < +reservation.expiresAt);
      if (reservation.status === 'ACTIVE') assert(+reservation.expiresAt > +config.asOf && !reservation.consumedAt && !reservation.releasedAt);
    }
    for (const allocation of allocations) {
      const ph = pharmacyById.get(allocation.pharmacyId)!;
      const lineSum = total(lines.filter((l) => l.pharmacyId === ph.id).map((l) => l.lineTotal as Prisma.Decimal));
      assertMoney(allocation.subtotal, allocation.deliveryFee);
      assert(lineSum.gt(0) && lineSum.eq(allocation.subtotal as Prisma.Decimal) && ph.status === 'APPROVED');
      if (order.fulfillmentMethod === 'DELIVERY') assert(ph.supportsDelivery && distance(ph, address) <= ph.deliveryRadiusKm.toNumber() && ph.deliveryFee.eq(allocation.deliveryFee as Prisma.Decimal));
      else assert((allocation.deliveryFee as Prisma.Decimal).eq(0));
    }
    if (order.status === 'PHARMACY_CONFIRMATION' || order.status === 'PARTIALLY_FULFILLED') {
      assert.equal(deriveStatusFromAllocations(allocations.map((a) => ({ status: a.status! }))), order.status);
    }
    const lineTotal = total(items.map((i) => i.lineTotal as Prisma.Decimal));
    const deliveryFees = total(allocations.map((a) => a.deliveryFee as Prisma.Decimal));
    assertMoney(order.subtotal, order.deliveryFees, order.transportationCost, order.penalties, order.totalAmount, payments[0].amount,
      plan.totalMedicineCost, plan.totalDeliveryCost, plan.totalTransportationCost, plan.totalCost, plan.splitPenalty, plan.timePenalty, plan.uncertaintyPenalty);
    assert(lineTotal.eq(order.subtotal as Prisma.Decimal) && lineTotal.eq(plan.totalMedicineCost as Prisma.Decimal));
    assert(deliveryFees.eq(order.deliveryFees as Prisma.Decimal) && deliveryFees.eq(plan.totalDeliveryCost as Prisma.Decimal));
    assert((order.penalties as Prisma.Decimal).eq(total([plan.splitPenalty, plan.timePenalty, plan.uncertaintyPenalty] as Prisma.Decimal[])));
    assert((order.transportationCost as Prisma.Decimal).eq(plan.totalTransportationCost as Prisma.Decimal));
    assert(total([lineTotal, deliveryFees, order.transportationCost, order.penalties] as Prisma.Decimal[]).eq(order.totalAmount as Prisma.Decimal));
    assert((plan.totalCost as Prisma.Decimal).eq(order.totalAmount as Prisma.Decimal));
    assert((payments[0].amount as Prisma.Decimal).eq(order.totalAmount as Prisma.Decimal) && payments[0].method === order.paymentMethod);
    assert.equal(Boolean(order.cancelledAt), order.status === 'CANCELLED');
    assert.equal(Boolean(order.completedAt), order.status === 'COMPLETED');
    if (order.status === 'OUT_FOR_DELIVERY') assert(order.fulfillmentMethod === 'DELIVERY' && delivery.every((task) => task.status === 'IN_TRANSIT') && delivery.length === allocations.length);
    if (order.status === 'READY_FOR_PICKUP') assert(order.fulfillmentMethod === 'PICKUP' && delivery.length === 0);
    const timeline = eventByOrder.get(order.id!)!;
    assert.equal(timeline[0].toStatus, 'PENDING_CONFIRMATION');
    assert.equal(+timeline[0].createdAt!, +order.placedAt!);
    assert.equal(timeline.at(-1)!.toStatus, order.status);
    timeline.forEach((event, i) => {
      assert.equal(event.fromStatus, i ? timeline[i - 1].toStatus : null);
      if (i) assert(canTransition(event.fromStatus!, event.toStatus) && +event.createdAt! > +timeline[i - 1].createdAt!);
      assert(+event.createdAt! <= +config.asOf);
    });
  }
  if (large) checks.push('Order ownership, legal chronological state paths, cancelled retries, payment/fee totals, stock-backed allocations, and delivery radius');

  const prices = rows.inventory.map((row) => row.price);
  const activeStock = rows.inventory.filter((stock) => stock.quantity > 0);
  return {
    mode: config.dryRun ? 'dry-run' : 'load', size: config.size, asOf: config.asOf.toISOString(),
    rowCounts: { ...Object.fromEntries(Object.entries(rows).map(([name, values]) => [name, values.length])),
      refresh_tokens: 0, password_reset_tokens: 0, prescription_files: 0, notifications: 0 },
    priceRangeEGP: { min: Prisma.Decimal.min(...prices).toFixed(2), max: Prisma.Decimal.max(...prices).toFixed(2) },
    meanPharmaciesListingEachMedicine: (rows.inventory.length / rows.medicines.length).toFixed(2),
    meanPharmaciesWithPositiveStockPerMedicine: (activeStock.length / rows.medicines.length).toFixed(2),
    pharmacyCatalogueSharePercent: { min: 100 * Math.min(...coverage) / rows.medicines.length, max: 100 * Math.max(...coverage) / rows.medicines.length },
    pharmacyAvailability: { permanentlyClosed: rows.pharmacies.filter((p) => p.status === 'SUSPENDED').length,
      openForPickupOnly: rows.pharmacies.filter((p) => p.status === 'APPROVED' && !p.supportsDelivery).length },
    prescriptionRequired: rxRequired, egyptianMarketExamplePresentations: large ? MARKET_EXAMPLES.length : 0,
    prescriptionStatuses: distribution(Object.values(PrescriptionStatus), rows.prescriptions.map((r) => r.status!)),
    prescriptionsWithKnownUnstockedMedicine: noStockCount,
    prescriptionsWithUnmatchedItem: rows.prescriptions.filter((r) => rxLines.get(r.id!)!.some((i) => i.medicineId == null)).length,
    inventory: { zeroStockRows: rows.inventory.length - activeStock.length, lowStockRows: activeStock.filter((s) => s.quantity <= 3).length,
      reservedRows: rows.inventory.filter((s) => s.reservedQuantity > 0).length,
      countedMoreThanSevenDaysAgo: rows.inventory.filter((s) => +config.asOf - +s.lastCountedAt > 7 * DAY).length },
    orderStatuses, historicalCancelledRetries: rows.orders.filter((o) => o.notes !== SIM).length,
    checks: checks.map((check) => ({ check, result: 'PASS' })),
    // Credential hashes and IDs adopted from an existing database are outside this in-memory fingerprint.
    fixtureSha256: createHash('sha256').update(JSON.stringify(rows)).digest('hex'),
  };
}

async function main() {
  const config = options(process.argv.slice(2));
  const dataset = buildDataset(config.size, config.asOf);
  const summary = verifyDataset(dataset, config);
  if (!config.dryRun) {
    const prisma = new PrismaClient();
    try {
      await loadDataset(prisma, dataset.rows);
    } finally {
      await prisma.$disconnect();
    }
  }
  console.log(JSON.stringify(summary, null, 2));
  if (!config.dryRun) console.log('Existing demo logins: admin, patient, patient2, pharmacy, pharmacy2 through pharmacy10, doctor, and delivery at @roshyti.demo.');
}

if (require.main === module) {
  main().catch((error) => { console.error('Seed failed:', error); process.exitCode = 1; });
}
