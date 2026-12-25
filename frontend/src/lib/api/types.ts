/** Types mirroring the NestJS API exactly. Money is always a decimal string. */

export type Role = 'PATIENT' | 'PHARMACY' | 'ADMIN' | 'DOCTOR' | 'DELIVERY';
export type DoctorStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
export type PrescriptionOrigin = 'MANUAL' | 'SCANNED' | 'ELECTRONIC';
export type SignatureReason = 'OK' | 'NOT_ELECTRONIC' | 'UNSIGNED' | 'SIGNATURE_MISMATCH' | 'NO_DOCTOR';
export type UserStatus = 'ACTIVE' | 'SUSPENDED' | 'PENDING';
export type PharmacyStatus = 'PENDING' | 'APPROVED' | 'SUSPENDED' | 'REJECTED';
export type PrescriptionStatus =
  | 'DRAFT'
  | 'CONFIRMED'
  | 'OPTIMIZING'
  | 'OPTIMIZED'
  | 'ORDERED'
  | 'FULFILLED'
  | 'CANCELLED';
export type OrderStatus =
  | 'PENDING_CONFIRMATION'
  | 'PHARMACY_CONFIRMATION'
  | 'RESERVED'
  | 'PAYMENT_PENDING'
  | 'PROCESSING'
  | 'READY_FOR_PICKUP'
  | 'OUT_FOR_DELIVERY'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'PARTIALLY_FULFILLED';
export type AllocationStatus = 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'REJECTED' | 'READY' | 'FULFILLED' | 'CANCELLED';
export type FulfillmentMethod = 'PICKUP' | 'DELIVERY';
export type PaymentMethod = 'CASH_ON_DELIVERY' | 'MOCK_CARD' | 'MOCK_WALLET' | 'MANUAL_TRANSFER';
export type PaymentStatus = 'PENDING' | 'AUTHORIZED' | 'PAID' | 'FAILED' | 'REFUNDED';
export type OptimizationPriority = 'LOWEST_COST' | 'FASTEST' | 'MINIMUM_PHARMACIES' | 'BALANCED';
export type OptimizationStatus = 'PENDING' | 'SUCCEEDED' | 'INFEASIBLE' | 'FAILED';
export type PlanKind = 'LOWEST_COST' | 'FASTEST' | 'MINIMUM_PHARMACIES' | 'BALANCED';
export type DosageForm =
  | 'TABLET'
  | 'CAPSULE'
  | 'SYRUP'
  | 'SUSPENSION'
  | 'INJECTION'
  | 'CREAM'
  | 'OINTMENT'
  | 'DROPS'
  | 'SUPPOSITORY'
  | 'INHALER'
  | 'SPRAY'
  | 'PATCH'
  | 'POWDER'
  | 'SACHET'
  | 'OTHER';
export type IdentifierType = 'NATIONAL_CODE' | 'BARCODE' | 'MANUFACTURER_CODE';
export type NotificationType = 'ORDER_UPDATE' | 'PRESCRIPTION_UPDATE' | 'INVENTORY_ALERT' | 'ACCOUNT' | 'SYSTEM';
export type InventoryChangeReason =
  | 'MANUAL_ADJUSTMENT'
  | 'RESTOCK'
  | 'SALE'
  | 'RESERVATION'
  | 'RELEASE'
  | 'EXPIRY'
  | 'IMPORT'
  | 'CORRECTION';

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export interface ApiErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
  path?: string;
  timestamp?: string;
  /** Present on the 400 the prescription rule returns. */
  blockingMedicines?: BlockingMedicine[];
  /** Present on the 400 the order path returns. */
  prescriptionCheck?: 'MISSING' | 'NOT_CONFIRMED' | 'BAD_SIGNATURE' | 'EMPTY';
}

/** One medicine the server refused to plan or sell without a prescription. */
export interface BlockingMedicine {
  medicineId: string;
  name: string;
  reason: 'PRESCRIPTION_REQUIRED' | 'NOT_ON_CONFIRMED_PRESCRIPTION';
}

export interface AuthUser {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  role: Role;
  status: UserStatus;
}

export interface AuthResponse {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresIn: string;
  refreshTokenExpiresAt: string;
}

export interface MeResponse extends AuthUser {
  createdAt: string;
  lastLoginAt: string | null;
  profile: {
    id: string;
    dateOfBirth: string | null;
    gender: string | null;
    addresses: Address[];
  } | null;
  pharmacies: { id: string; name: string; status: PharmacyStatus; isManager: boolean; position: string | null }[];
}

export interface MedicineIdentifier {
  id: string;
  type: IdentifierType;
  value: string;
}

export interface Medicine {
  id: string;
  genericName: string;
  brandName: string;
  activeIngredient: string;
  strength: string;
  dosageForm: DosageForm;
  packSize: string;
  manufacturer: string;
  requiresPrescription: boolean;
  isControlled: boolean;
  description: string | null;
  isSimulated: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  identifiers?: MedicineIdentifier[];
}

export interface AvailabilityOffer {
  inventoryId: string;
  pharmacy: {
    id: string;
    name: string;
    city: string;
    district: string | null;
    latitude: string;
    longitude: string;
    deliveryFee: string;
    supportsDelivery: boolean;
    supportsPickup: boolean;
    isSimulated: boolean;
  };
  price: string;
  availableQuantity: number;
  updatedAt: string;
}

export interface MedicineAvailability {
  medicineId: string;
  offerCount: number;
  totalAvailable: number;
  offers: AvailabilityOffer[];
  disclaimer: string;
}

export interface PharmacySummary {
  id: string;
  name: string;
  city: string;
  district: string | null;
  addressLine: string;
  latitude: string;
  longitude: string;
  phone: string;
  deliveryFee: string;
  deliveryRadiusKm: string;
  supportsDelivery: boolean;
  supportsPickup: boolean;
  avgPreparationMinutes: number;
  rating: string | null;
  isSimulated: boolean;
  medicineCount: number;
  isOpenNow: boolean;
  opensInMinutes: number;
  distanceKm: number | null;
}

export interface OperatingHour {
  id?: string;
  dayOfWeek: number;
  openMinute: number;
  closeMinute: number;
  isClosed: boolean;
}

export interface PharmacyProfile {
  id: string;
  name: string;
  licenseNumber: string;
  ownerUserId: string;
  status: PharmacyStatus;
  phone: string;
  email: string | null;
  addressLine: string;
  district: string | null;
  city: string;
  governorate: string;
  latitude: string;
  longitude: string;
  deliveryFee: string;
  deliveryRadiusKm: string;
  supportsDelivery: boolean;
  supportsPickup: boolean;
  avgPreparationMinutes: number;
  rating: string | null;
  isSimulated: boolean;
  approvedAt: string | null;
  suspendedAt: string | null;
  suspensionReason: string | null;
  createdAt: string;
  updatedAt: string;
  operatingHours: OperatingHour[];
  isOpenNow: boolean;
  opensInMinutes: number;
  inventoryCount: number;
  lowStockCount: number;
}

export interface Address {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string | null;
  district: string | null;
  city: string;
  governorate: string;
  postalCode: string | null;
  latitude: string;
  longitude: string;
  isDefault: boolean;
  isSimulated: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PrescriptionItem {
  id: string;
  prescriptionId: string;
  medicineId: string | null;
  medicine?: Medicine | null;
  position: number;
  rawName: string;
  strength: string | null;
  dosageForm: DosageForm | null;
  quantity: number;
  /** Only set on a doctor-issued item. */
  dosage?: string | null;
  instructions?: string | null;
  notes: string | null;
}

/** A pharmacist at one pharmacy states they looked at the original document. */
export interface PrescriptionDispensingCheck {
  id: string;
  checkedAt: string;
  checkedByUserId: string;
  note: string | null;
  pharmacy?: { id: string; name: string } | null;
}

export interface PrescriptionFile {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  kind?: 'IMAGE' | 'PDF';
  createdAt: string;
}

export interface Prescription {
  id: string;
  /** Null while an electronic prescription is still an unclaimed claim-code draft. */
  patientId: string | null;
  status: PrescriptionStatus;
  origin?: PrescriptionOrigin;
  doctorId?: string | null;
  signature?: string | null;
  signaturePayloadHash?: string | null;
  signedAt?: string | null;
  /** Short code any pharmacy can check; never carries the patient or the medicines. */
  verificationCode?: string | null;
  claimCode?: string | null;
  claimCodeExpiresAt?: string | null;
  claimedAt?: string | null;
  dispensingChecks?: PrescriptionDispensingCheck[];
  doctor?: { id: string; fullName: string; licenseNumber: string; specialty?: string } | null;
  patient?: { id: string; fullName: string; phone: string; email?: string } | null;
  doctorName: string | null;
  issuedAt: string | null;
  notes: string | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: PrescriptionItem[];
  files: PrescriptionFile[];
  optimizationRequests?: OptimizationRequestSummary[];
  orders?: { id: string; orderNumber: string; status: OrderStatus; totalAmount: string; placedAt: string }[];
}

export interface ConfirmPrescriptionResult {
  prescription: Prescription;
  unmatchedItems: { id: string; rawName: string }[];
  note: string;
  ocr: string;
}

export interface OptimizationRequestSummary {
  id: string;
  status: OptimizationStatus;
  priority: OptimizationPriority;
  createdAt: string;
  fulfillmentMethod: FulfillmentMethod;
}

export interface PlanItem {
  id: string;
  planId: string;
  pharmacyId: string;
  medicineId: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
  pharmacy?: { id: string; name: string; city: string; district?: string | null; phone?: string; latitude?: string; longitude?: string };
  medicine?: { id: string; brandName: string; genericName: string; strength: string; packSize?: string };
}

export interface FulfillmentPlan {
  id: string;
  optimizationRequestId: string;
  kind: PlanKind;
  totalMedicineCost: string;
  totalDeliveryCost: string;
  totalTransportationCost: string;
  splitPenalty: string;
  timePenalty: string;
  uncertaintyPenalty: string;
  uncertainUnits: number;
  totalCost: string;
  pharmacyCount: number;
  estimatedDeliveryMinutes: number;
  isFeasible: boolean;
  unfulfilledItems: { medicineId: string; medicineName: string; missingQuantity: number }[] | null;
  explanation: string | null;
  rank: number;
  createdAt: string;
  items: PlanItem[];
  /** Present on GET /optimization/plans/:id */
  optimizationRequest?: {
    id: string;
    priority: OptimizationPriority;
    fulfillmentMethod: FulfillmentMethod;
    status: OptimizationStatus;
    prescriptionId: string;
  };
}

export interface OptimizationRequestDetail {
  id: string;
  patientId: string;
  /** Null when the request was a direct basket. */
  prescriptionId: string | null;
  kind?: 'PRESCRIPTION' | 'DIRECT';
  addressId: string | null;
  fulfillmentMethod: FulfillmentMethod;
  maxDeliveryMinutes: number | null;
  priority: OptimizationPriority;
  status: OptimizationStatus;
  requestPayload: unknown;
  responsePayload: unknown;
  solverMeta: {
    eligiblePharmacies?: number;
    excluded?: { pharmacyId: string; reason: string }[];
    solverStatus?: string;
    provenOptimal?: boolean;
    solveTimeMs?: number;
  } | null;
  errorMessage: string | null;
  durationMs: number | null;
  createdAt: string;
  completedAt: string | null;
  plans: FulfillmentPlan[];
}

export interface MissingItem {
  medicineId: string;
  medicineName: string;
  required: number;
  available: number;
}

export interface OptimizationResult {
  requestId: string;
  status: 'SUCCEEDED' | 'INFEASIBLE';
  plans: FulfillmentPlan[];
  missing: MissingItem[];
  reason: string | null;
  nextSteps: unknown[];
  diagnostics: OptimizationRequestDetail['solverMeta'];
  durationMs: number;
}

export interface OrderItem {
  id: string;
  orderId: string;
  medicineId: string;
  nameSnapshot: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
  medicine?: {
    id: string;
    brandName: string;
    genericName: string;
    strength: string;
    packSize: string;
    requiresPrescription?: boolean;
  };
}

export interface PharmacyOrderAllocation {
  id: string;
  orderId: string;
  pharmacyId: string;
  status: AllocationStatus;
  subtotal: string;
  deliveryFee: string;
  estimatedReadyMinutes: number | null;
  confirmedAt: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  readyAt: string | null;
  completedAt: string | null;
  /** Present on the pharmacy portal order detail view. */
  reservations?: { id: string; quantity: number; expiresAt: string }[];
  pharmacy?: {
    id: string;
    name: string;
    phone?: string;
    city: string;
    district: string | null;
    addressLine?: string;
    latitude?: string;
    longitude?: string;
  };
}

export interface Payment {
  id: string;
  orderId: string;
  method: PaymentMethod;
  status: PaymentStatus;
  amount: string;
  currency: string;
  provider: string;
  providerReference: string | null;
  paidAt: string | null;
  failureReason: string | null;
  createdAt: string;
}

export interface DeliveryTask {
  id: string;
  orderId: string;
  status: string;
  courierName: string | null;
  courierPhone: string | null;
  estimatedMinutes: number | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  notes: string | null;
}

export interface OrderStatusEvent {
  id: string;
  orderId: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  actorUserId: string | null;
  actorRole: Role | null;
  note: string | null;
  createdAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  patientId: string;
  /** Null on a direct over-the-counter purchase. */
  prescriptionId: string | null;
  origin?: 'PRESCRIPTION_PLAN' | 'DIRECT_PURCHASE';
  planId: string | null;
  status: OrderStatus;
  fulfillmentMethod: FulfillmentMethod;
  paymentMethod: PaymentMethod;
  addressId: string | null;
  subtotal: string;
  deliveryFees: string;
  transportationCost: string;
  penalties: string;
  totalAmount: string;
  currency: string;
  estimatedDeliveryMinutes: number | null;
  notes: string | null;
  cancellationReason: string | null;
  placedAt: string;
  confirmedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  items: OrderItem[];
  allocations: PharmacyOrderAllocation[];
  payments: Payment[];
  deliveryTasks: DeliveryTask[];
  statusEvents: OrderStatusEvent[];
  address: Address | null;
  prescription?: { id: string; status: PrescriptionStatus; doctorName: string | null; origin?: PrescriptionOrigin };
  patient?: { id: string; fullName: string; phone: string };
}

export interface CreateOrderResult extends Order {
  payment?: { paid: boolean; reference?: string; error?: string };
}

export interface InventoryRow {
  id: string;
  pharmacyId: string;
  medicineId: string;
  quantity: number;
  reservedQuantity: number;
  price: string;
  currency: string;
  batchNumber: string | null;
  expiresAt: string | null;
  lastCountedAt: string | null;
  createdAt: string;
  updatedAt: string;
  availableQuantity: number;
  medicine: { id: string; brandName: string; genericName: string; strength: string; dosageForm: DosageForm; packSize: string };
}

export interface InventoryHistoryRow {
  id: string;
  inventoryId: string;
  change: number;
  quantityBefore: number;
  quantityAfter: number;
  reservedBefore: number;
  reservedAfter: number;
  reason: InventoryChangeReason;
  referenceType: string | null;
  referenceId: string | null;
  note: string | null;
  actorUserId: string | null;
  createdAt: string;
}

export interface ImportResult {
  created: number;
  updated: number;
  failed: number;
  errors: { line: number; message: string }[];
}

export interface PharmacyAllocationListItem extends PharmacyOrderAllocation {
  order: {
    id: string;
    orderNumber: string;
    status: OrderStatus;
    fulfillmentMethod: FulfillmentMethod;
    placedAt: string;
    totalAmount: string;
    patient: { fullName: string; phone: string };
    address: { line1: string; district: string | null; city: string; phone: string } | null;
  };
  reservations: { id: string; quantity: number; expiresAt: string }[];
}

export interface PharmacyOrderDetail {
  allocation: PharmacyOrderAllocation;
  order: Order;
  myItems: OrderItem[];
  /** This pharmacy's own check of the original document, when it recorded one. */
  prescriptionCheck: { id: string; checkedAt: string; checkedByUserId: string; note: string | null } | null;
  /** False for a direct over-the-counter order, where the gate does not apply. */
  prescriptionRequired: boolean;
  patientContact: { name: string | null; phone: string | null };
}

/** The answer to a pharmacist recording a check, with the signature verdict beside it. */
export interface PrescriptionCheckResult {
  check: { id: string; prescriptionId: string; pharmacyId: string; checkedAt: string; note: string | null };
  prescriptionId: string;
  orderId: string;
  pharmacyId: string;
  electronicSignatureValid: boolean;
  signatureReason: SignatureReason;
  note: string;
}

export interface AdminAnalytics {
  users: { role: Role; count: number }[];
  orders: { byStatus: { status: OrderStatus; count: number }[]; last24h: number; completedRevenue: string; currency: string };
  prescriptions: { status: PrescriptionStatus; count: number }[];
  pharmacies: { status: PharmacyStatus; count: number }[];
  optimizationPlans: number;
  lowStockRows: number;
  topPharmacies: { pharmacyId: string; name: string; orders: number; subtotal: string | null }[];
  ordersPerDay: { day: string; orders: number; revenue: string }[];
}

export interface AdminUser {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  status: UserStatus;
  createdAt: string;
  lastLoginAt: string | null;
  role: { name: Role };
  _count: { orders: number; prescriptions: number };
}

export interface AdminPharmacy {
  id: string;
  name: string;
  licenseNumber: string;
  status: PharmacyStatus;
  city: string;
  district: string | null;
  phone: string;
  createdAt: string;
  approvedAt: string | null;
  suspendedAt: string | null;
  suspensionReason: string | null;
  owner: { id: string; fullName: string; email: string; phone: string };
  _count: { inventory: number; allocations: number };
}

export interface AdminOrder extends Order {
  _count: { items: number };
}

export interface AuditLogEntry {
  id: string;
  actorUserId: string | null;
  actorRole: Role | null;
  action: string;
  entityType: string;
  entityId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: unknown;
  createdAt: string;
  actor?: { id: string; fullName: string; email: string } | null;
}

export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  data: unknown;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsResponse extends Paginated<AppNotification> {
  meta: PageMeta & { unread: number };
}

export interface HealthResponse {
  status?: string;
  database?: string;
  uptime?: number;
  timestamp?: string;
  [key: string]: unknown;
}

/* ------------------------------------------------- doctors and e-prescriptions */

export interface DoctorProfile {
  id: string;
  userId: string;
  fullName: string;
  licenseNumber: string;
  specialty: string;
  clinicName: string;
  clinicAddress: string;
  latitude: string;
  longitude: string;
  phone: string;
  status: DoctorStatus;
  approvedAt: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  isSimulated: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DoctorProfileMe extends DoctorProfile {
  prescriptionsByStatus: { status: PrescriptionStatus; count: number }[];
  /** False until an administrator approves the profile. */
  canIssuePrescriptions: boolean;
}

export interface AdminDoctor extends DoctorProfile {
  user: { id: string; email: string; phone: string; status: UserStatus };
  _count: { prescriptions: number };
}

/** What the doctor endpoint returns after signing: the row, the signature, the codes. */
export interface IssuedPrescription {
  prescription: Prescription;
  signature: { algorithm: string; value: string; payloadHash: string; signedAt: string };
  verification: { code: string; checkAt: string; note: string };
  claimCode: { code: string; expiresAt: string; note: string } | null;
}

export interface ClaimedPrescription {
  prescription: Prescription;
  claimedAt: string;
  verification: { code: string | null; note: string };
}

/** The anonymous check: no patient, no medicine names, no dosage. */
export interface PrescriptionVerification {
  valid: boolean;
  status: 'VALID' | 'UNKNOWN' | 'INVALID_SIGNATURE';
  code: string;
  doctor?: { name: string | null; licenseNumber: string | null; specialty: string | null };
  issuedAt?: string | null;
  itemCount?: number;
  dispensed?: boolean;
  pharmacistChecked?: boolean;
  firstCheckedAt?: string | null;
  algorithm?: string;
  note: string;
}

export interface OcrQuality {
  isDocument: boolean;
  blurScore: number;
  contrastScore: number;
  resolutionPx: { width: number; height: number };
  isUsable: boolean;
  problems: string[];
}

export interface OcrSuggestion {
  catalogueId: string;
  medicine: {
    id: string;
    brandName: string;
    genericName: string;
    strength: string;
    packSize: string;
    requiresPrescription: boolean;
  } | null;
  text: string;
  normalized: string;
  confidence: number;
  score: number;
  tokenIndices: number[];
}

export interface PrescriptionOcrResult {
  extractionId: string;
  prescriptionId: string;
  fileId: string;
  usable: boolean;
  quality: OcrQuality;
  problems: string[];
  duplicate: {
    hash: string;
    seenBefore: boolean;
    firstSeenAt: string | null;
    previousExtractionId: string | null;
    previousPrescriptionId: string | null;
    note: string;
  };
  suggestions: OcrSuggestion[];
  suggestionCount: number;
  warnings: string[];
  manualEntryRecommended: boolean;
  rawText: string;
  requiresPharmacistConfirmation: boolean;
  authenticity: string;
  next: string;
}


/* ---------------------------------------------------------------- delivery */

export type DeliveryTaskStatus = 'PENDING' | 'ASSIGNED' | 'PICKED_UP' | 'IN_TRANSIT' | 'DELIVERED' | 'FAILED';

export interface CourierDeliveryTask {
  id: string;
  status: DeliveryTaskStatus;
  mine: boolean;
  orderId: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  total: string;
  itemCount: number;
  placedAt: string;
  estimatedMinutes: number | null;
  claimedAt: string | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  notes: string | null;
  pharmacy: { name: string; district: string | null; city: string; phone: string } | null;
  address: {
    label: string;
    recipientName: string;
    phone: string;
    line1: string;
    line2: string | null;
    district: string | null;
    city: string;
    governorate: string;
    latitude: string;
    longitude: string;
  } | null;
}

export interface DeliveryTaskBoard {
  assigned: CourierDeliveryTask[];
  available: CourierDeliveryTask[];
  delivered: CourierDeliveryTask[];
  counts: { assigned: number; available: number; delivered: number };
}

/* --------------------------------------------------------- pharmacy store */

/** One line of a pharmacy's public storefront catalogue. */
export interface StoreCatalogueRow {
  inventoryId: string;
  medicineId: string;
  brandName: string;
  genericName: string;
  activeIngredient: string;
  strength: string;
  dosageForm: DosageForm;
  packSize: string;
  manufacturer: string;
  requiresPrescription: boolean;
  price: string;
  available: number;
  isSimulated: boolean;
}

export interface StorePharmacy {
  id: string;
  name: string;
  city: string;
  district: string | null;
  addressLine: string;
  phone: string;
  latitude: string;
  longitude: string;
  deliveryFee: string;
  deliveryRadiusKm: string;
  supportsDelivery: boolean;
  supportsPickup: boolean;
  avgPreparationMinutes: number;
  rating: string | null;
  isSimulated: boolean;
  isOpenNow: boolean;
  opensInMinutes: number;
  operatingHours: OperatingHour[];
}

export interface PharmacyStore {
  pharmacy: StorePharmacy;
  data: StoreCatalogueRow[];
  meta: PageMeta;
}

/* -------------------------------------------------------------- payments */

export interface PaymentsConfig {
  provider: 'paymob' | 'mock';
  testMode: boolean;
  card: boolean;
  wallet: boolean;
  note: string;
  transfer: { enabled: boolean; numbers: string[]; name: string };
}

export interface PaymentStart {
  mode: 'live' | 'test' | 'paid';
  paid: boolean;
  redirectUrl: string | null;
  note?: string;
}
