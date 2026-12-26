import type { AppNotification } from '@/lib/api/types';
import { translate, type Locale } from '@/lib/i18n';

/**
 * In-app notification copy.
 *
 * The API stores a stable `key` and its `params` alongside every notification it
 * writes, so the app can render the same event in the reader's language instead of
 * showing whatever language the writer happened to use. Rows written before the
 * key existed fall back to their stored title and body.
 */

type Params = Record<string, string | number>;
type Pair = readonly [title: string, body: string];

const COPY: Record<string, { ar: Pair; en: Pair }> = {
  orderPlaced: {
    ar: ['طلبك اتعمل', 'طلب {orderNumber} مستني تأكيد الصيدلية.'],
    en: ['Order placed', 'Order {orderNumber} is waiting for pharmacy confirmation.'],
  },
  orderToConfirm: {
    ar: ['فيه طلب محتاج تأكيدك', 'الطلب {orderNumber} محتاج تأكيدك.'],
    en: ['New order to confirm', 'Order {orderNumber} needs your confirmation.'],
  },
  orderCancelled: {
    ar: ['الطلب اتلغى', 'الطلب {orderNumber} اتلغى.'],
    en: ['Order cancelled', 'Order {orderNumber} was cancelled.'],
  },
  planInfeasible: {
    ar: ['مفيش خطة متاحة دلوقتي', 'مفيش تشكيلة صيدليات تقدر توفّر كل الأصناف دلوقتي. جرّب تعدّل الكميات أو ابعت الروشتة تاني.'],
    en: ['No plan yet', 'No pharmacy combination can fulfil every item right now. Try changing the quantities or sending the prescription again.'],
  },
  plansReady: {
    ar: ['خطط الطلب جاهزة', 'حسبنا {count} لروشتتك.'],
    en: ['Order plans ready', 'We calculated {count} for your prescription.'],
  },
  transferProof: {
    ar: ['فيه إثبات تحويل محتاج مراجعتك', 'الطلب {orderNumber} فيه صورة تحويل مستنية تأكيدك.'],
    en: ['Transfer proof to check', 'Order {orderNumber} has a transfer screenshot waiting for your confirmation.'],
  },
  transferConfirmed: {
    ar: ['التحويل اتأكد', '{pharmacy} أكدت استلام التحويل لطلب {orderNumber}.'],
    en: ['Transfer confirmed', '{pharmacy} confirmed receiving the transfer for order {orderNumber}.'],
  },
  transferRejected: {
    ar: ['التحويل ماتأكدش', '{pharmacy} ماقدرتش تأكد التحويل لطلب {orderNumber}: {reason}'],
    en: ['Transfer not confirmed', '{pharmacy} could not confirm the transfer for order {orderNumber}: {reason}'],
  },
  prescriptionIssued: {
    ar: ['روشتة إلكترونية جديدة', '{doctor} كتب روشتة إلكترونية فيها {count}.'],
    en: ['New electronic prescription', '{doctor} issued an electronic prescription with {count}.'],
  },
  accountUpdated: {
    ar: ['بيانات الحساب اتحدثت', 'فريق الدعم حدّث بيانات حسابك.'],
    en: ['Account updated', 'Your account details were updated by support.'],
  },
  accountStatus: {
    ar: ['حالة الحساب اتغيرت', 'حالة حسابك بقت {status}.'],
    en: ['Account status changed', 'Your account status is now {status}.'],
  },
  pharmacyApproved: {
    ar: ['صيدليتك اتقبلت', 'صيدليتك اتقبلت. تقدر تدير المخزون وتستقبل طلبات.'],
    en: ['Pharmacy approved', 'Your pharmacy is approved. You can now manage inventory and receive orders.'],
  },
  pharmacyStatus: {
    ar: ['حالة صيدليتك اتغيرت', 'حالة صيدليتك بقت {status}.{reason}'],
    en: ['Pharmacy status changed', 'Your pharmacy status is now {status}.{reason}'],
  },
  doctorApproved: {
    ar: ['حساب الطبيب اتقبل', 'حسابك كطبيب اتقبل. تقدر تكتب روشتات إلكترونية.'],
    en: ['Doctor account approved', 'Your doctor account is approved. You can now issue electronic prescriptions.'],
  },
  doctorStatus: {
    ar: ['حالة حساب الطبيب اتغيرت', 'حالة حسابك بقت {status}.{reason}'],
    en: ['Doctor account status changed', 'Your doctor account status is now {status}.{reason}'],
  },
  allocationConfirmed: {
    ar: ['الصيدلية أكدت طلبك', 'الأدوية اتحجزت باسمك.'],
    en: ['Pharmacy confirmed your order', 'Your medicines are reserved.'],
  },
  allocationRejected: {
    ar: ['جزء من طلبك اترفض', '{pharmacy} ماقدرتش توفّر الجزء بتاعها. افتح الطلب تشوف الإجمالي بعد التعديل.'],
    en: ['Part of your order was rejected', '{pharmacy} could not fulfil its part. Open the order to see the updated total.'],
  },
  orderStatus: {
    ar: ['حالة الطلب اتغيرت', 'طلبك بقى {status}.'],
    en: ['Order updated', 'Your order is now {status}.'],
  },
  prescriptionChecked: {
    ar: ['الصيدلية راجعت الروشتة', '{pharmacy} سجلت إنها راجعت الروشتة للطلب ده.'],
    en: ['Pharmacy checked your prescription', '{pharmacy} recorded that it checked the prescription for this order.'],
  },
};

const DOCTOR_STATUS: Record<string, Pair> = {
  PENDING: ['قيد المراجعة', 'Pending review'],
  APPROVED: ['معتمد', 'Approved'],
  REJECTED: ['مرفوض', 'Rejected'],
  SUSPENDED: ['موقوف', 'Suspended'],
};

/** Which status vocabulary a notification's `status` param belongs to. */
const STATUS_GROUP: Record<string, 'ORDER' | 'USER' | 'PHARMACY' | 'DOCTOR'> = {
  accountStatus: 'USER',
  pharmacyStatus: 'PHARMACY',
  doctorStatus: 'DOCTOR',
  orderStatus: 'ORDER',
};

/**
 * Arabic counts change the noun: one, two, three to ten and eleven-plus each take a
 * different form. English only needs a plural suffix.
 */
function counted(locale: Locale, count: string | number, forms: [string, string, string, string], english: [string, string]): string {
  const n = Number(count);
  if (!Number.isFinite(n)) return String(count);
  if (locale !== 'ar') return `${n} ${n === 1 ? english[0] : english[1]}`;
  const [one, two, few, many] = forms;
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${n} ${few}`;
  return `${n} ${many}`;
}

const COUNTED: Record<string, { forms: [string, string, string, string]; english: [string, string] }> = {
  plansReady: { forms: ['خطة واحدة', 'خطتين', 'خطط', 'خطة'], english: ['plan', 'plans'] },
  prescriptionIssued: { forms: ['دواء واحد', 'دواءين', 'أدوية', 'دواء'], english: ['medicine', 'medicines'] },
};

function readMeta(data: unknown): { key?: string; params?: Params } {
  if (!data || typeof data !== 'object') return {};
  const record = data as { key?: unknown; params?: unknown };
  const key = typeof record.key === 'string' ? record.key : undefined;
  const params =
    record.params && typeof record.params === 'object' ? (record.params as Params) : undefined;
  return { key, params };
}

function localiseStatus(key: string, status: string, locale: Locale): string {
  const group = STATUS_GROUP[key];
  if (!group) return status;
  if (group === 'DOCTOR') {
    const pair = DOCTOR_STATUS[status];
    if (pair) return locale === 'ar' ? pair[0] : pair[1];
    return status;
  }
  const dictKey = `status.${group}.${status}` as Parameters<typeof translate>[1];
  const label = translate(locale, dictKey);
  return label === dictKey ? status : label;
}

function fill(text: string, params: Params): string {
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    params[name] === undefined ? match : String(params[name]),
  );
}

/** Title and body of a notification, in the reader's language when the row carries a key. */
export function notificationText(
  notification: Pick<AppNotification, 'title' | 'body' | 'data'>,
  locale: Locale,
): { title: string; body: string } {
  const { key, params: rawParams } = readMeta(notification.data);
  const entry = key ? COPY[key] : undefined;
  if (!key || !entry) return { title: notification.title, body: notification.body };

  const params: Params = { ...(rawParams ?? {}) };
  const countedRule = COUNTED[key];
  if (countedRule && params.count !== undefined) {
    params.count = counted(locale, params.count, countedRule.forms, countedRule.english);
  }
  if (typeof params.status === 'string') {
    params.status = localiseStatus(key, params.status, locale);
  }
  const reason = typeof params.reason === 'string' ? params.reason.trim() : '';
  if ('reason' in params) {
    params.reason = reason ? ` ${locale === 'ar' ? 'السبب' : 'Reason'}: ${reason}` : '';
  }

  const [title, body] = locale === 'ar' ? entry.ar : entry.en;
  return { title: fill(title, params), body: fill(body, params) };
}
