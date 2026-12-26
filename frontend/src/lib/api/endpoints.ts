import { getAccessToken } from '@/lib/auth/token-store';
import { resolveApiBase, toApiError } from './base';
import { apiFetch } from './client';
import type {
  Address,
  AdminDoctor,
  AdminAnalytics,
  AdminOrder,
  AdminPharmacy,
  AdminUser,
  AllocationStatus,
  AppNotification,
  AuditLogEntry,
  AuthResponse,
  ClaimedPrescription,
  ConfirmPrescriptionResult,
  CourierDeliveryTask,
  DeliveryTaskBoard,
  CreateOrderResult,
  DoctorProfileMe,
  FulfillmentPlan,
  ImportResult,
  InventoryHistoryRow,
  InventoryRow,
  IssuedPrescription,
  MeResponse,
  Medicine,
  MedicineAvailability,
  NotificationsResponse,
  OptimizationRequestDetail,
  OptimizationResult,
  Order,
  OrderStatus,
  OrderStatusEvent,
  Paginated,
  PharmacyAllocationListItem,
  PharmacyOrderDetail,
  PharmacyProfile,
  PaymentStart,
  PharmacyStore,
  PharmacySummary,
  PaymentsConfig,
  Prescription,
  PrescriptionCheckResult,
  PrescriptionOcrResult,
  PrescriptionVerification,
  PrescriptionStatus,
  UserStatus,
  OperatingHour,
} from './types';

/* ------------------------------------------------------------------ auth */

export interface RegisterPatientInput {
  email: string;
  phone: string;
  password: string;
  fullName: string;
}

export interface RegisterPharmacyInput extends RegisterPatientInput {
  pharmacyName: string;
  licenseNumber: string;
  addressLine: string;
  district: string;
  city: string;
  governorate: string;
  latitude: number;
  longitude: number;
  deliveryFee?: number;
  deliveryRadiusKm?: number;
}

export interface RegisterDoctorInput extends RegisterPatientInput {
  licenseNumber: string;
  specialty: string;
  clinicName: string;
  clinicAddress: string;
  latitude?: number;
  longitude?: number;
}

export const authApi = {
  login: (identifier: string, password: string) =>
    apiFetch<AuthResponse>('/auth/login', { method: 'POST', body: { identifier, password }, auth: false }),
  registerPatient: (input: RegisterPatientInput) =>
    apiFetch<AuthResponse>('/auth/register', { method: 'POST', body: input, auth: false }),
  registerCourier: (input: RegisterPatientInput) =>
    apiFetch<AuthResponse>('/auth/register/courier', { method: 'POST', body: input, auth: false }),
  registerPharmacy: (input: RegisterPharmacyInput) =>
    apiFetch<AuthResponse>('/auth/register/pharmacy', { method: 'POST', body: input, auth: false }),
  /** The account and its doctor profile start PENDING; login is refused until approval. */
  registerDoctor: (input: RegisterDoctorInput) =>
    apiFetch<AuthResponse>('/auth/register/doctor', { method: 'POST', body: input, auth: false }),
  me: () => apiFetch<MeResponse>('/auth/me'),
  logout: (refreshToken: string) => apiFetch<{ success: true }>('/auth/logout', { method: 'POST', body: { refreshToken } }),
  requestReset: (identifier: string) =>
    apiFetch<{ message: string; delivery: string; devOnlyOtp?: string }>('/auth/password-reset/request', {
      method: 'POST',
      body: { identifier },
      auth: false,
    }),
  confirmReset: (identifier: string, code: string, newPassword: string) =>
    apiFetch<{ success: true }>('/auth/password-reset/confirm', {
      method: 'POST',
      body: { identifier, code, newPassword },
      auth: false,
    }),
};

/* ------------------------------------------------------------- customers */

export interface CustomerProfileResponse {
  id: string;
  dateOfBirth: string | null;
  gender: string | null;
  nationalIdLast4: string | null;
  notes: string | null;
  user: { id: string; fullName: string; email: string; phone: string };
  addresses: Address[];
}

export const customersApi = {
  profile: () => apiFetch<CustomerProfileResponse>('/customers/me'),
  updateProfile: (input: { fullName?: string; dateOfBirth?: string; gender?: string }) =>
    apiFetch<CustomerProfileResponse>('/customers/me', { method: 'PATCH', body: input }),
  addresses: () => apiFetch<Address[]>('/customers/me/addresses'),
  createAddress: (input: AddressInput) =>
    apiFetch<Address>('/customers/me/addresses', { method: 'POST', body: input }),
  updateAddress: (id: string, input: Partial<AddressInput>) =>
    apiFetch<Address>(`/customers/me/addresses/${id}`, { method: 'PATCH', body: input }),
  deleteAddress: (id: string) => apiFetch<{ success: true }>(`/customers/me/addresses/${id}`, { method: 'DELETE' }),
  setDefaultAddress: (id: string) => apiFetch<Address>(`/customers/me/addresses/${id}/default`, { method: 'POST' }),
};

export interface AddressInput {
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2?: string;
  district?: string;
  city: string;
  governorate: string;
  postalCode?: string;
  latitude: number;
  longitude: number;
  isDefault?: boolean;
}

/* -------------------------------------------------------------- medicines */

export interface MedicineSearchParams {
  q?: string;
  page?: number;
  limit?: number;
  dosageForm?: string;
  requiresPrescription?: boolean;
}

export const medicinesApi = {
  search: (params: MedicineSearchParams) =>
    apiFetch<Paginated<Medicine>>('/medicines', { query: { ...params }, auth: false }),
  findOne: (id: string) => apiFetch<Medicine>(`/medicines/${id}`, { auth: false }),
  availability: (id: string) => apiFetch<MedicineAvailability>(`/medicines/${id}/availability`, { auth: false }),
  create: (input: MedicineInput) => apiFetch<Medicine>('/medicines', { method: 'POST', body: input }),
  update: (id: string, input: Partial<MedicineInput> & { isActive?: boolean }) =>
    apiFetch<Medicine>(`/medicines/${id}`, { method: 'PATCH', body: input }),
  deactivate: (id: string) => apiFetch<Medicine>(`/medicines/${id}`, { method: 'DELETE' }),
};

export interface MedicineInput {
  genericName: string;
  brandName: string;
  activeIngredient: string;
  strength: string;
  dosageForm: string;
  packSize: string;
  manufacturer: string;
  requiresPrescription: boolean;
  isControlled: boolean;
  description?: string;
}

/* ------------------------------------------------------------- pharmacies */

export interface PharmacySearchParams {
  q?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  fulfillmentMethod?: string;
  openNow?: boolean;
}

export const pharmaciesApi = {
  list: (params: PharmacySearchParams) =>
    apiFetch<{ data: PharmacySummary[]; meta: { total: number } }>('/pharmacies', { query: { ...params }, auth: false }),
  findOne: (id: string) => apiFetch<PharmacySummary & { operatingHours: OperatingHour[] }>(`/pharmacies/${id}`, { auth: false }),
  /** Public storefront: the pharmacy plus the catalogue it has in stock. */
  store: (id: string, params: { q?: string; page?: number; limit?: number; otcOnly?: boolean } = {}) =>
    apiFetch<PharmacyStore>(`/pharmacies/${id}/store`, { query: { ...params }, auth: false }),
  mine: () => apiFetch<PharmacyProfile>('/pharmacies/me'),
  updateMine: (input: Record<string, unknown>) => apiFetch<PharmacyProfile>('/pharmacies/me', { method: 'PATCH', body: input }),
  hours: () => apiFetch<OperatingHour[]>('/pharmacies/me/hours'),
  replaceHours: (hours: OperatingHour[]) =>
    apiFetch<OperatingHour[]>('/pharmacies/me/hours', { method: 'PUT', body: { hours } }),
};

/* ----------------------------------------------------------- prescriptions */

export interface PrescriptionItemInput {
  rawName: string;
  medicineId?: string;
  strength?: string;
  dosageForm?: string;
  quantity: number;
  notes?: string;
}

export const prescriptionsApi = {
  list: (params: { page?: number; limit?: number; status?: PrescriptionStatus | '' }) =>
    apiFetch<Paginated<Prescription>>('/prescriptions', { query: { ...params } }),
  findOne: (id: string) => apiFetch<Prescription>(`/prescriptions/${id}`),
  create: (input: { doctorName?: string; issuedAt?: string; notes?: string; items: PrescriptionItemInput[] }) =>
    apiFetch<Prescription>('/prescriptions', { method: 'POST', body: input }),
  update: (id: string, input: { doctorName?: string; issuedAt?: string; notes?: string }) =>
    apiFetch<Prescription>(`/prescriptions/${id}`, { method: 'PATCH', body: input }),
  addItem: (id: string, input: PrescriptionItemInput) =>
    apiFetch<Prescription['items'][number]>(`/prescriptions/${id}/items`, { method: 'POST', body: input }),
  updateItem: (id: string, itemId: string, input: Partial<PrescriptionItemInput>) =>
    apiFetch<Prescription['items'][number]>(`/prescriptions/${id}/items/${itemId}`, { method: 'PATCH', body: input }),
  removeItem: (id: string, itemId: string) =>
    apiFetch<{ success: true }>(`/prescriptions/${id}/items/${itemId}`, { method: 'DELETE' }),
  confirm: (id: string) => apiFetch<ConfirmPrescriptionResult>(`/prescriptions/${id}/confirm`, { method: 'POST' }),
  cancel: (id: string) => apiFetch<Prescription>(`/prescriptions/${id}/cancel`, { method: 'POST' }),
  uploadFile: (id: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiFetch<Prescription['files'][number]>(`/prescriptions/${id}/files`, { method: 'POST', formData });
  },
  deleteFile: (id: string, fileId: string) =>
    apiFetch<{ success: true }>(`/prescriptions/${id}/files/${fileId}`, { method: 'DELETE' }),
  fileUrl: (id: string, fileId: string) => `/prescriptions/${id}/files/${fileId}`,
  /** Redeems a claim code a doctor issued; the prescription becomes this patient's. */
  claim: (code: string) =>
    apiFetch<ClaimedPrescription>('/prescriptions/claim', { method: 'POST', body: { code } }),
  /** Anonymous: a pharmacy can check a code without an account. Always answers 200. */
  verify: (code: string) =>
    apiFetch<PrescriptionVerification>(`/prescriptions/verify/${encodeURIComponent(code)}`, { auth: false }),
  /**
   * Sends the photo or PDF to the OCR endpoint. It never adds an item: the
   * suggestions come back for the patient to accept one at a time.
   */
  ocr: (id: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiFetch<PrescriptionOcrResult>(`/prescriptions/${id}/ocr`, { method: 'POST', formData });
  },
};

/* ---------------------------------------------------------------- doctors */

export interface DoctorPrescriptionInput {
  patientPhone?: string;
  patientEmail?: string;
  issueClaimCode?: boolean;
  issuedAt?: string;
  notes?: string;
  items: { medicineId: string; quantity: number; dosage?: string; instructions?: string }[];
}

export const doctorsApi = {
  profile: () => apiFetch<DoctorProfileMe>('/doctor/profile'),
  prescriptions: (params: { page?: number; limit?: number }) =>
    apiFetch<Paginated<Prescription>>('/doctor/prescriptions', { query: { ...params } }),
  prescription: (id: string) => apiFetch<Prescription>(`/doctor/prescriptions/${id}`),
  /** Signs on the server. Exactly one of patientPhone, patientEmail or issueClaimCode. */
  issue: (input: DoctorPrescriptionInput) =>
    apiFetch<IssuedPrescription>('/doctor/prescriptions', { method: 'POST', body: input }),
};

/* ----------------------------------------------------------- optimization */

export interface CreateOptimizationInput {
  /** A confirmed prescription, or omit it and send items for a direct purchase. */
  prescriptionId?: string;
  items?: { medicineId: string; quantity: number }[];
  addressId?: string;
  fulfillmentMethod: 'DELIVERY' | 'PICKUP';
  maxDeliveryMinutes?: number;
  priority?: string;
}

export const optimizationApi = {
  create: (input: CreateOptimizationInput) =>
    apiFetch<OptimizationResult>('/optimization/requests', { method: 'POST', body: input }),
  getRequest: (id: string) => apiFetch<OptimizationRequestDetail>(`/optimization/requests/${id}`),
  listPlans: (id: string) =>
    apiFetch<{ requestId: string; status: string; plans: FulfillmentPlan[] }>(`/optimization/requests/${id}/plans`),
  getPlan: (planId: string) => apiFetch<FulfillmentPlan>(`/optimization/plans/${planId}`),
};

/* ------------------------------------------------------------------ orders */

export const ordersApi = {
  create: (input: { planId: string; addressId?: string; paymentMethod: string; notes?: string }) =>
    apiFetch<CreateOrderResult>('/orders', { method: 'POST', body: input }),
  createFromStore: (input: {
    pharmacyId: string;
    items: { medicineId: string; quantity: number }[];
    fulfillmentMethod: 'PICKUP' | 'DELIVERY';
    addressId?: string;
    paymentMethod: string;
    notes?: string;
  }) => apiFetch<CreateOrderResult>('/orders/store', { method: 'POST', body: input }),
  list: (params: { page?: number; limit?: number; status?: OrderStatus | '' }) =>
    apiFetch<Paginated<Order>>('/orders', { query: { ...params } }),
  findOne: (id: string) => apiFetch<Order>(`/orders/${id}`),
  timeline: (id: string) => apiFetch<OrderStatusEvent[]>(`/orders/${id}/timeline`),
  cancel: (id: string, reason?: string) => apiFetch<Order>(`/orders/${id}/cancel`, { method: 'POST', body: { reason } }),
  pay: (id: string) => apiFetch<{ paid: boolean; reference?: string; error?: string }>(`/orders/${id}/payment`, { method: 'POST' }),
  startPayment: (id: string) => apiFetch<PaymentStart>(`/orders/${id}/payment/start`, { method: 'POST' }),
  /** Manual transfer: the patient attaches the screenshot of what they sent. */
  uploadTransferProof: (id: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiFetch<{ ok: boolean; uploadedAt: string }>(`/orders/${id}/payment/proof`, {
      method: 'POST',
      formData: form,
    });
  },
};

/* --------------------------------------------------------------- payments */

export const paymentsApi = {
  /** Which payment modes the platform offers right now: test or live. */
  config: () => apiFetch<PaymentsConfig>('/payments/config', { auth: false }),
  /** The transfer screenshot as an authenticated blob URL. */
  proof: async (paymentId: string) => {
    const token = await getAccessToken();
    const response = await fetch(`${resolveApiBase()}/payments/${paymentId}/proof`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      cache: 'no-store',
    });
    if (!response.ok) throw await toApiError(response);
    return URL.createObjectURL(await response.blob());
  },
};

export const pharmacyPaymentsApi = {
  confirmTransfer: (orderId: string) =>
    apiFetch<{ ok: boolean; status: string }>(`/pharmacy/orders/${orderId}/payment/confirm`, { method: 'POST' }),
  rejectTransfer: (orderId: string, reason: string) =>
    apiFetch<{ ok: boolean; status: string }>(`/pharmacy/orders/${orderId}/payment/reject`, {
      method: 'POST',
      body: { reason },
    }),
};

/* --------------------------------------------------------------- inventory */

export interface InventoryParams {
  page?: number;
  limit?: number;
  q?: string;
  lowStock?: boolean;
}

export const inventoryApi = {
  list: (params: InventoryParams) => apiFetch<Paginated<InventoryRow>>('/pharmacies/me/inventory', { query: { ...params } }),
  create: (input: { medicineId: string; quantity: number; price: number; batchNumber?: string; expiresAt?: string }) =>
    apiFetch<InventoryRow>('/pharmacies/me/inventory', { method: 'POST', body: input }),
  update: (
    id: string,
    input: { quantity?: number; price?: number; batchNumber?: string; expiresAt?: string },
  ) => apiFetch<InventoryRow>(`/pharmacies/me/inventory/${id}`, { method: 'PATCH', body: input }),
  remove: (id: string) => apiFetch<{ success: true }>(`/pharmacies/me/inventory/${id}`, { method: 'DELETE' }),
  history: (id: string) => apiFetch<InventoryHistoryRow[]>(`/pharmacies/me/inventory/${id}/history`),
  importCsv: (csv: string) =>
    apiFetch<ImportResult>('/pharmacies/me/inventory/import', { method: 'POST', body: { csv } }),
  reservations: () => apiFetch<unknown[]>('/pharmacies/me/inventory/reservations'),
};

/* --------------------------------------------------------- pharmacy portal */

export const pharmacyPortalApi = {
  orders: (params: {
    page?: number;
    limit?: number;
    status?: OrderStatus | '';
    allocationStatus?: AllocationStatus | '';
  }) => apiFetch<Paginated<PharmacyAllocationListItem>>('/pharmacy/orders', { query: { ...params } }),
  order: (id: string) => apiFetch<PharmacyOrderDetail>(`/pharmacy/orders/${id}`),
  confirm: (id: string) => apiFetch<{ status: OrderStatus }>(`/pharmacy/orders/${id}/confirm`, { method: 'POST' }),
  reject: (id: string, reason: string) =>
    apiFetch<{ status: OrderStatus }>(`/pharmacy/orders/${id}/reject`, { method: 'POST', body: { reason } }),
  updateStatus: (id: string, status: OrderStatus, note?: string) =>
    apiFetch<{ status: OrderStatus }>(`/pharmacy/orders/${id}/status`, { method: 'POST', body: { status, note } }),
  /** Required before the allocation can reach ready or completed. */
  prescriptionCheck: (id: string, note?: string) =>
    apiFetch<PrescriptionCheckResult>(`/pharmacy/orders/${id}/prescription-check`, { method: 'POST', body: { note } }),
};

/* ------------------------------------------------------------------ admin */

export interface PlatformConfigView {
  effective: Record<string, number>;
  stored: { key: string; value: unknown; description: string | null }[];
}

export const adminApi = {
  config: () => apiFetch<PlatformConfigView>('/admin/config'),
  setConfig: (input: { key: string; value: unknown; description?: string }) =>
    apiFetch<{ key: string; value: unknown }>('/admin/config', { method: 'PUT', body: input }),
  analytics: () => apiFetch<AdminAnalytics>('/admin/analytics'),
  users: (params: { page?: number; limit?: number; role?: string; status?: UserStatus | ''; q?: string }) =>
    apiFetch<Paginated<AdminUser>>('/admin/users', { query: { ...params } }),
  updateUser: (id: string, input: { status?: UserStatus; fullName?: string; reason?: string }) =>
    apiFetch<AdminUser>(`/admin/users/${id}`, { method: 'PATCH', body: input }),
  pharmacies: (params: { page?: number; limit?: number; status?: string; q?: string }) =>
    apiFetch<Paginated<AdminPharmacy>>('/admin/pharmacies', { query: { ...params } }),
  approvePharmacy: (id: string) => apiFetch<AdminPharmacy>(`/admin/pharmacies/${id}/approve`, { method: 'POST' }),
  rejectPharmacy: (id: string, reason: string) =>
    apiFetch<AdminPharmacy>(`/admin/pharmacies/${id}/reject`, { method: 'POST', body: { reason } }),
  suspendPharmacy: (id: string, reason: string) =>
    apiFetch<AdminPharmacy>(`/admin/pharmacies/${id}/suspend`, { method: 'POST', body: { reason } }),
  doctors: (params: { page?: number; limit?: number; status?: string; q?: string }) =>
    apiFetch<Paginated<AdminDoctor>>('/admin/doctors', { query: { ...params } }),
  approveDoctor: (id: string) => apiFetch<AdminDoctor>(`/admin/doctors/${id}/approve`, { method: 'POST' }),
  rejectDoctor: (id: string, reason: string) =>
    apiFetch<AdminDoctor>(`/admin/doctors/${id}/reject`, { method: 'POST', body: { reason } }),
  suspendDoctor: (id: string, reason: string) =>
    apiFetch<AdminDoctor>(`/admin/doctors/${id}/suspend`, { method: 'POST', body: { reason } }),
  orders: (params: { page?: number; limit?: number; status?: string; q?: string }) =>
    apiFetch<Paginated<AdminOrder>>('/admin/orders', { query: { ...params } }),
  inventory: (params: { page?: number; limit?: number; q?: string; lowStock?: string }) =>
    apiFetch<Paginated<InventoryRow>>('/admin/inventory', { query: { ...params } }),
  auditLogs: (params: { page?: number; limit?: number; entityType?: string; action?: string }) =>
    apiFetch<Paginated<AuditLogEntry>>('/admin/audit-logs', { query: { ...params } }),
};

/* ---------------------------------------------------------- notifications */

export const notificationsApi = {
  list: (params: { page?: number; limit?: number; unreadOnly?: boolean }) =>
    apiFetch<NotificationsResponse>('/notifications', { query: { ...params } }),
  markRead: (id: string) => apiFetch<AppNotification>(`/notifications/${id}/read`, { method: 'POST' }),
  markAllRead: () => apiFetch<{ updated: number }>('/notifications/read-all', { method: 'POST' }),
};

export const healthApi = {
  check: () => apiFetch<{ status: string; database?: string }>('/health', { auth: false }),
};

/* ---------------------------------------------------------------- delivery */

export const deliveryApi = {
  tasks: () => apiFetch<DeliveryTaskBoard>('/delivery/tasks'),
  claim: (id: string) => apiFetch<CourierDeliveryTask>(`/delivery/tasks/${id}/claim`, { method: 'POST' }),
  pickup: (id: string) => apiFetch<CourierDeliveryTask>(`/delivery/tasks/${id}/pickup`, { method: 'POST' }),
  deliver: (id: string) => apiFetch<CourierDeliveryTask & { orderCompleted: boolean }>(`/delivery/tasks/${id}/deliver`, { method: 'POST' }),
  assign: (id: string, courierEmail: string, note?: string) =>
    apiFetch<CourierDeliveryTask>(`/delivery/tasks/${id}/assign`, { method: 'POST', body: { courierEmail, note } }),
};
