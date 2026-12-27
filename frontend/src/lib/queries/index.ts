'use client';

import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import {
  adminApi,
  customersApi,
  deliveryApi,
  doctorsApi,
  inventoryApi,
  medicinesApi,
  notificationsApi,
  optimizationApi,
  ordersApi,
  paymentsApi,
  pharmacyPaymentsApi,
  pharmaciesApi,
  pharmacyPortalApi,
  prescriptionsApi,
  type AddressInput,
  type InventoryParams,
  type MedicineInput,
  type DoctorPrescriptionInput,
  type MedicineSearchParams,
  type PharmacySearchParams,
  type PrescriptionItemInput,
} from '@/lib/api/endpoints';
import type { AllocationStatus, OrderStatus, PrescriptionStatus, UserStatus } from '@/lib/api/types';

/** Cache keys, kept in one place so mutations invalidate the right things. */
export const qk = {
  me: ['me'] as const,
  medicines: (params: MedicineSearchParams) => ['medicines', params] as const,
  medicine: (id: string) => ['medicine', id] as const,
  availability: (id: string) => ['medicine', id, 'availability'] as const,
  pharmacies: (params: PharmacySearchParams) => ['pharmacies', params] as const,
  pharmacyStore: (id: string, params: { q?: string; page?: number }) => ['pharmacy', 'store', id, params] as const,
  paymentsConfig: ['payments', 'config'] as const,
  prescriptions: (params: { page?: number; status?: string }) => ['prescriptions', params] as const,
  prescription: (id: string) => ['prescription', id] as const,
  optimization: (id: string) => ['optimization', id] as const,
  plan: (id: string) => ['plan', id] as const,
  orders: (params: { page?: number; status?: string }) => ['orders', params] as const,
  order: (id: string) => ['order', id] as const,
  addresses: ['addresses'] as const,
  inventory: (params: InventoryParams) => ['inventory', params] as const,
  inventoryHistory: (id: string) => ['inventory', id, 'history'] as const,
  pharmacyMe: ['pharmacy', 'me'] as const,
  portalOrders: (params: { page?: number; status?: string; allocationStatus?: string }) =>
    ['portal', 'orders', params] as const,
  portalOrder: (id: string) => ['portal', 'order', id] as const,
  notifications: (params: { page?: number; unreadOnly?: boolean }) => ['notifications', params] as const,
  adminAnalytics: ['admin', 'analytics'] as const,
  adminUsers: (params: Record<string, unknown>) => ['admin', 'users', params] as const,
  adminPharmacies: (params: Record<string, unknown>) => ['admin', 'pharmacies', params] as const,
  adminOrders: (params: Record<string, unknown>) => ['admin', 'orders', params] as const,
  adminAudit: (params: Record<string, unknown>) => ['admin', 'audit', params] as const,
  adminDoctors: (params: Record<string, unknown>) => ['admin', 'doctors', params] as const,
  doctorProfile: ['doctor', 'profile'] as const,
  doctorPrescriptions: (params: { page?: number }) => ['doctor', 'prescriptions', params] as const,
  doctorPrescription: (id: string) => ['doctor', 'prescription', id] as const,
  verification: (code: string) => ['prescription', 'verify', code] as const,
  deliveryTasks: ['delivery', 'tasks'] as const,
};

function useInvalidate() {
  const client = useQueryClient();
  return (keys: QueryKey[]) => keys.forEach((key) => void client.invalidateQueries({ queryKey: key }));
}

export function useMedicines(params: MedicineSearchParams) {
  return useQuery({
    queryKey: qk.medicines(params),
    queryFn: () => medicinesApi.search(params),
    placeholderData: (previous) => previous,
    // The catalog barely moves; a session does not need to re-ask per screen.
    staleTime: 5 * 60_000,
  });
}

export function useMedicine(id: string | null) {
  return useQuery({
    queryKey: qk.medicine(id ?? ''),
    queryFn: () => medicinesApi.findOne(id as string),
    enabled: Boolean(id),
    staleTime: 5 * 60_000,
  });
}

export function useAvailability(id: string | null) {
  return useQuery({
    queryKey: qk.availability(id ?? ''),
    queryFn: () => medicinesApi.availability(id as string),
    enabled: Boolean(id),
    // Stock moves; a minute is the same window the CDN holds it for.
    staleTime: 60_000,
  });
}

export function usePharmacies(params: PharmacySearchParams) {
  return useQuery({
    queryKey: qk.pharmacies(params),
    queryFn: () => pharmaciesApi.list(params),
    placeholderData: (previous) => previous,
    staleTime: 5 * 60_000,
  });
}

export function usePrescriptions(params: { page?: number; limit?: number; status?: PrescriptionStatus | '' }) {
  return useQuery({
    queryKey: qk.prescriptions({ page: params.page, status: params.status }),
    queryFn: () => prescriptionsApi.list(params),
    placeholderData: (previous) => previous,
  });
}

export function usePrescription(id: string | null) {
  return useQuery({
    queryKey: qk.prescription(id ?? ''),
    queryFn: () => prescriptionsApi.findOne(id as string),
    enabled: Boolean(id),
  });
}

export function useCreatePrescription() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: { doctorName?: string; issuedAt?: string; notes?: string; items: PrescriptionItemInput[] }) =>
      prescriptionsApi.create(input),
    onSuccess: () => invalidate([['prescriptions']]),
  });
}

export function usePrescriptionActions(id: string) {
  const invalidate = useInvalidate();
  const refresh = () => invalidate([qk.prescription(id), ['prescriptions']]);

  const addItem = useMutation({
    mutationFn: (input: PrescriptionItemInput) => prescriptionsApi.addItem(id, input),
    onSuccess: refresh,
  });
  const updateItem = useMutation({
    mutationFn: ({ itemId, input }: { itemId: string; input: Partial<PrescriptionItemInput> }) =>
      prescriptionsApi.updateItem(id, itemId, input),
    onSuccess: refresh,
  });
  const removeItem = useMutation({
    mutationFn: (itemId: string) => prescriptionsApi.removeItem(id, itemId),
    onSuccess: refresh,
  });
  const confirm = useMutation({ mutationFn: () => prescriptionsApi.confirm(id), onSuccess: refresh });
  const cancel = useMutation({ mutationFn: () => prescriptionsApi.cancel(id), onSuccess: refresh });
  const upload = useMutation({ mutationFn: (file: File) => prescriptionsApi.uploadFile(id, file), onSuccess: refresh });
  const removeFile = useMutation({
    mutationFn: (fileId: string) => prescriptionsApi.deleteFile(id, fileId),
    onSuccess: refresh,
  });

  return { addItem, updateItem, removeItem, confirm, cancel, upload, removeFile };
}

export function useCreateOptimization() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: optimizationApi.create,
    onSuccess: (result) => invalidate([qk.optimization(result.requestId), ['prescriptions']]),
  });
}

export function useOptimizationRequest(id: string | null) {
  return useQuery({
    queryKey: qk.optimization(id ?? ''),
    queryFn: () => optimizationApi.getRequest(id as string),
    enabled: Boolean(id),
    retry: false,
  });
}

export function usePlan(planId: string | null) {
  return useQuery({
    queryKey: qk.plan(planId ?? ''),
    queryFn: () => optimizationApi.getPlan(planId as string),
    enabled: Boolean(planId),
  });
}

export function useOrders(params: { page?: number; limit?: number; status?: OrderStatus | '' }) {
  return useQuery({
    queryKey: qk.orders({ page: params.page, status: params.status }),
    queryFn: () => ordersApi.list(params),
    placeholderData: (previous) => previous,
  });
}

export function useOrder(id: string | null) {
  return useQuery({
    queryKey: qk.order(id ?? ''),
    queryFn: () => ordersApi.findOne(id as string),
    enabled: Boolean(id),
  });
}

export function useCreateOrder() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ordersApi.create,
    onSuccess: () => invalidate([['orders'], ['prescriptions']]),
  });
}

export function useOrderActions(id: string) {
  const invalidate = useInvalidate();
  const refresh = () => invalidate([qk.order(id), ['orders']]);
  const cancel = useMutation({ mutationFn: (reason?: string) => ordersApi.cancel(id, reason), onSuccess: refresh });
  const pay = useMutation({ mutationFn: () => ordersApi.pay(id), onSuccess: refresh });
  return { cancel, pay };
}

export function useAddresses(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: qk.addresses,
    queryFn: () => customersApi.addresses(),
    enabled: options.enabled ?? true,
  });
}

/** Uploads the transfer screenshot; the order stays unpaid until the pharmacy confirms. */
export function useTransferProof(orderId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (file: File) => ordersApi.uploadTransferProof(orderId, file),
    onSuccess: () => invalidate([qk.order(orderId), ['orders']]),
  });
}

/** An authenticated image URL for a transfer screenshot, revoked on unmount. */
export function useProofUrl(paymentId: string | null | undefined) {
  return useQuery({
    queryKey: ['payment', 'proof', paymentId],
    queryFn: () => paymentsApi.proof(paymentId as string),
    enabled: Boolean(paymentId),
    staleTime: 60_000,
  });
}

/** Pharmacy side of a manual transfer: confirm the money arrived, or say it did not. */
export function usePharmacyTransfer(orderId: string) {
  const invalidate = useInvalidate();
  const refresh = () => invalidate([qk.portalOrder(orderId), ['portal', 'orders']]);
  const confirm = useMutation({ mutationFn: () => pharmacyPaymentsApi.confirmTransfer(orderId), onSuccess: refresh });
  const reject = useMutation({
    mutationFn: (reason: string) => pharmacyPaymentsApi.rejectTransfer(orderId, reason),
    onSuccess: refresh,
  });
  return { confirm, reject };
}

/** Test or live: decides whether a payment line says "test mode" to the patient. */
export function usePaymentsConfig() {
  return useQuery({
    queryKey: qk.paymentsConfig,
    queryFn: () => paymentsApi.config(),
    staleTime: 5 * 60 * 1000,
  });
}

/** The public storefront of one pharmacy: profile plus what it has in stock. */
export function usePharmacyStore(id: string, params: { q?: string; page?: number; limit?: number } = {}) {
  return useQuery({
    queryKey: qk.pharmacyStore(id, params),
    queryFn: () => pharmaciesApi.store(id, params),
    placeholderData: (previous) => previous,
    staleTime: 60_000,
  });
}

/** An order placed from one pharmacy's store page (no optimizer, no plan). */
export function useStoreOrder() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: {
      pharmacyId: string;
      items: { medicineId: string; quantity: number }[];
      fulfillmentMethod: 'PICKUP' | 'DELIVERY';
      addressId?: string;
      paymentMethod: string;
      notes?: string;
    }) => ordersApi.createFromStore(input),
    onSuccess: () => invalidate([['orders']]),
  });
}

export function useAddressMutations() {
  const invalidate = useInvalidate();
  const refresh = () => invalidate([qk.addresses, qk.me]);
  const create = useMutation({ mutationFn: (input: AddressInput) => customersApi.createAddress(input), onSuccess: refresh });
  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<AddressInput> }) => customersApi.updateAddress(id, input),
    onSuccess: refresh,
  });
  const remove = useMutation({ mutationFn: (id: string) => customersApi.deleteAddress(id), onSuccess: refresh });
  const setDefault = useMutation({ mutationFn: (id: string) => customersApi.setDefaultAddress(id), onSuccess: refresh });
  return { create, update, remove, setDefault };
}

export function useUpdateProfile() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: { fullName?: string; dateOfBirth?: string; gender?: string }) => customersApi.updateProfile(input),
    onSuccess: () => invalidate([qk.me]),
  });
}

export function useNotifications(params: { page?: number; unreadOnly?: boolean }) {
  return useQuery({
    queryKey: qk.notifications(params),
    queryFn: () => notificationsApi.list(params),
    placeholderData: (previous) => previous,
  });
}

export function useNotificationActions() {
  const invalidate = useInvalidate();
  const refresh = () => invalidate([['notifications']]);
  const markRead = useMutation({ mutationFn: (id: string) => notificationsApi.markRead(id), onSuccess: refresh });
  const markAll = useMutation({ mutationFn: () => notificationsApi.markAllRead(), onSuccess: refresh });
  return { markRead, markAll };
}

export function useMyPharmacy() {
  return useQuery({ queryKey: qk.pharmacyMe, queryFn: () => pharmaciesApi.mine() });
}

export function usePharmacyProfileMutations() {
  const invalidate = useInvalidate();
  const refresh = () => invalidate([qk.pharmacyMe, ['portal']]);
  const update = useMutation({
    mutationFn: (input: Record<string, unknown>) => pharmaciesApi.updateMine(input),
    onSuccess: refresh,
  });
  const replaceHours = useMutation({
    mutationFn: (hours: { dayOfWeek: number; openMinute: number; closeMinute: number; isClosed: boolean }[]) =>
      pharmaciesApi.replaceHours(hours),
    onSuccess: refresh,
  });
  return { update, replaceHours };
}

export function useInventory(params: InventoryParams) {
  return useQuery({
    queryKey: qk.inventory(params),
    queryFn: () => inventoryApi.list(params),
    placeholderData: (previous) => previous,
  });
}

export function useInventoryActions() {
  const invalidate = useInvalidate();
  const refresh = () => invalidate([['inventory'], qk.pharmacyMe]);
  const create = useMutation({ mutationFn: inventoryApi.create, onSuccess: refresh });
  const update = useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: { quantity?: number; price?: number; batchNumber?: string; expiresAt?: string };
    }) => inventoryApi.update(id, input),
    onSuccess: refresh,
  });
  const remove = useMutation({ mutationFn: (id: string) => inventoryApi.remove(id), onSuccess: refresh });
  const importCsv = useMutation({ mutationFn: (csv: string) => inventoryApi.importCsv(csv), onSuccess: refresh });
  return { create, update, remove, importCsv };
}

export function useInventoryHistory(id: string | null) {
  return useQuery({
    queryKey: qk.inventoryHistory(id ?? ''),
    queryFn: () => inventoryApi.history(id as string),
    enabled: Boolean(id),
  });
}

export function usePortalOrders(params: {
  page?: number;
  status?: OrderStatus | '';
  allocationStatus?: AllocationStatus | '';
}) {
  return useQuery({
    queryKey: qk.portalOrders({
      page: params.page,
      status: params.status,
      allocationStatus: params.allocationStatus,
    }),
    queryFn: () => pharmacyPortalApi.orders(params),
    placeholderData: (previous) => previous,
  });
}

export function usePortalOrder(id: string | null) {
  return useQuery({
    queryKey: qk.portalOrder(id ?? ''),
    queryFn: () => pharmacyPortalApi.order(id as string),
    enabled: Boolean(id),
  });
}

export function usePortalOrderActions(id: string) {
  const invalidate = useInvalidate();
  const refresh = () => invalidate([qk.portalOrder(id), ['portal'], ['inventory']]);
  const confirm = useMutation({ mutationFn: () => pharmacyPortalApi.confirm(id), onSuccess: refresh });
  const reject = useMutation({ mutationFn: (reason: string) => pharmacyPortalApi.reject(id, reason), onSuccess: refresh });
  const updateStatus = useMutation({
    mutationFn: ({ status, note }: { status: OrderStatus; note?: string }) =>
      pharmacyPortalApi.updateStatus(id, status, note),
    onSuccess: refresh,
  });
  const prescriptionCheck = useMutation({
    mutationFn: (note?: string) => pharmacyPortalApi.prescriptionCheck(id, note),
    onSuccess: refresh,
  });
  return { confirm, reject, updateStatus, prescriptionCheck };
}

/* ------------------------------------------------- doctors and e-prescriptions */

export function useDoctorProfile() {
  return useQuery({ queryKey: qk.doctorProfile, queryFn: () => doctorsApi.profile(), retry: false });
}

export function useDoctorPrescriptions(params: { page?: number }) {
  return useQuery({
    queryKey: qk.doctorPrescriptions(params),
    queryFn: () => doctorsApi.prescriptions({ ...params, limit: 20 }),
    placeholderData: (previous) => previous,
  });
}

export function useDoctorPrescription(id: string | null) {
  return useQuery({
    queryKey: qk.doctorPrescription(id ?? ''),
    queryFn: () => doctorsApi.prescription(id as string),
    enabled: Boolean(id),
  });
}

export function useIssuePrescription() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: DoctorPrescriptionInput) => doctorsApi.issue(input),
    onSuccess: () => invalidate([['doctor'], ['prescriptions']]),
  });
}

export function useClaimPrescription() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (code: string) => prescriptionsApi.claim(code),
    onSuccess: () => invalidate([['prescriptions']]),
  });
}

/**
 * The anonymous signature check. It is the only place that may call a
 * prescription "verified", so the UI keeps it to signed electronic ones.
 */
export function usePrescriptionVerification(code: string | null | undefined) {
  return useQuery({
    queryKey: qk.verification(code ?? ''),
    queryFn: () => prescriptionsApi.verify(code as string),
    enabled: Boolean(code),
    retry: false,
    staleTime: 60_000,
  });
}

export function usePrescriptionOcr(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (file: File) => prescriptionsApi.ocr(id, file),
    onSuccess: () => invalidate([qk.prescription(id)]),
  });
}

export function useAdminAnalytics() {
  return useQuery({ queryKey: qk.adminAnalytics, queryFn: () => adminApi.analytics() });
}

export function useAdminUsers(params: { page?: number; role?: string; status?: UserStatus | ''; q?: string }) {
  return useQuery({
    queryKey: qk.adminUsers(params),
    queryFn: () => adminApi.users({ ...params, limit: 20 }),
    placeholderData: (previous) => previous,
  });
}

export function useAdminPharmacies(params: { page?: number; status?: string; q?: string }) {
  return useQuery({
    queryKey: qk.adminPharmacies(params),
    queryFn: () => adminApi.pharmacies({ ...params, limit: 20 }),
    placeholderData: (previous) => previous,
  });
}

export function useAdminDoctors(params: { page?: number; status?: string; q?: string }) {
  return useQuery({
    queryKey: qk.adminDoctors(params),
    queryFn: () => adminApi.doctors({ ...params, limit: 20 }),
    placeholderData: (previous) => previous,
  });
}

export function useAdminOrders(params: { page?: number; status?: string; q?: string }) {
  return useQuery({
    queryKey: qk.adminOrders(params),
    queryFn: () => adminApi.orders({ ...params, limit: 20 }),
    placeholderData: (previous) => previous,
  });
}

export function useAdminAudit(params: { page?: number; entityType?: string; action?: string }) {
  return useQuery({
    queryKey: qk.adminAudit(params),
    queryFn: () => adminApi.auditLogs({ ...params, limit: 20 }),
    placeholderData: (previous) => previous,
  });
}

/** Platform settings an admin can change without a deploy. */
export function useAdminConfig() {
  return useQuery({ queryKey: ['admin', 'config'], queryFn: () => adminApi.config() });
}

export function useAdminSetConfig() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: { key: string; value: unknown; description?: string }) => adminApi.setConfig(input),
    onSuccess: () => invalidate([['admin'], qk.paymentsConfig]),
  });
}

export function useAdminMutations() {
  const invalidate = useInvalidate();
  const refresh = () => invalidate([['admin'], ['medicines']]);
  const updateUser = useMutation({
    mutationFn: ({ id, input }: { id: string; input: { status?: UserStatus; fullName?: string; reason?: string } }) =>
      adminApi.updateUser(id, input),
    onSuccess: refresh,
  });
  const approvePharmacy = useMutation({ mutationFn: (id: string) => adminApi.approvePharmacy(id), onSuccess: refresh });
  const rejectPharmacy = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => adminApi.rejectPharmacy(id, reason),
    onSuccess: refresh,
  });
  const suspendPharmacy = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => adminApi.suspendPharmacy(id, reason),
    onSuccess: refresh,
  });
  const createMedicine = useMutation({
    mutationFn: (input: MedicineInput) => medicinesApi.create(input),
    onSuccess: refresh,
  });
  const updateMedicine = useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<MedicineInput> & { isActive?: boolean } }) =>
      medicinesApi.update(id, input),
    onSuccess: refresh,
  });
  const deactivateMedicine = useMutation({
    mutationFn: (id: string) => medicinesApi.deactivate(id),
    onSuccess: refresh,
  });
  const approveDoctor = useMutation({ mutationFn: (id: string) => adminApi.approveDoctor(id), onSuccess: refresh });
  const rejectDoctor = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => adminApi.rejectDoctor(id, reason),
    onSuccess: refresh,
  });
  const suspendDoctor = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => adminApi.suspendDoctor(id, reason),
    onSuccess: refresh,
  });
  return {
    updateUser,
    approvePharmacy,
    rejectPharmacy,
    suspendPharmacy,
    createMedicine,
    updateMedicine,
    deactivateMedicine,
    approveDoctor,
    rejectDoctor,
    suspendDoctor,
  };
}

/* ---------------------------------------------------------------- delivery */

export function useDeliveryTasks() {
  return useQuery({ queryKey: qk.deliveryTasks, queryFn: () => deliveryApi.tasks(), refetchInterval: 60_000 });
}

export function useDeliveryActions() {
  const invalidate = useInvalidate();
  const claim = useMutation({
    mutationFn: (id: string) => deliveryApi.claim(id),
    onSuccess: () => invalidate([qk.deliveryTasks]),
  });
  const pickup = useMutation({
    mutationFn: (id: string) => deliveryApi.pickup(id),
    onSuccess: () => invalidate([qk.deliveryTasks]),
  });
  const deliver = useMutation({
    mutationFn: (id: string) => deliveryApi.deliver(id),
    onSuccess: () => invalidate([qk.deliveryTasks, qk.orders({ page: 1 })]),
  });
  return { claim, pickup, deliver };
}
