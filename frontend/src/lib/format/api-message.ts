import type { Locale } from '@/lib/i18n';

/**
 * The API answers in English. Every screen that shows a refusal to a patient or
 * a pharmacist shows it in Arabic, so the handful of messages a person can
 * actually hit are translated here, in one place.
 *
 * An unrecognised message is passed through unchanged rather than replaced with
 * a vague line: a support report with the real wording is worth more than a
 * smooth-sounding sentence that hides what happened.
 */
const ARABIC: { pattern: RegExp; text: string }[] = [
  { pattern: /pharmacy not found/i, text: 'الصيدلية مش موجودة أو مش متاحة دلوقتي.' },
  { pattern: /order not found/i, text: 'الطلب مش موجود.' },
  { pattern: /plan not found/i, text: 'خطة الشراء دي مش موجودة، اطلب خطط جديدة.' },
  { pattern: /this plan is not feasible/i, text: 'الخطة دي مش قابلة للتنفيذ دلوقتي، جرّب خطة تانية.' },
  { pattern: /delivery address is required/i, text: 'اختار عنوان توصيل الأول.' },
  { pattern: /delivery address not found/i, text: 'عنوان التوصيل مش موجود. اختار عنوان تاني.' },
  { pattern: /does not deliver/i, text: 'الصيدلية دي مش بتوصّل. اختار الاستلام من الصيدلية.' },
  { pattern: /does not take pickup/i, text: 'الصيدلية دي مش بتستقبل استلام. اختار التوصيل.' },
  { pattern: /no longer listed|no longer available/i, text: 'في دوا في الطلب مش متاح عند الصيدلية دلوقتي. راجع الأصناف.' },
  { pattern: /insufficient stock|unit\(s\) remain/i, text: 'الكمية المتاحة قلّت. جرّب كمية أقل أو صيدلية تانية.' },
  { pattern: /prescription/i, text: 'في دوا محتاج روشتة. ارفع الروشتة الأول واطلبه من خطط الشراء.' },
  { pattern: /already ordered|already fulfilled/i, text: 'الروشتة دي اتعمل عليها طلب خلاص.' },
  { pattern: /can no longer be cancelled|cancellation window/i, text: 'الطلب ده مش ممكن يتلغي دلوقتي، كلّم الصيدلية.' },
  { pattern: /cash on delivery/i, text: 'الطلب ده دفع عند الاستلام، مفيش دفع أونلاين.' },
  { pattern: /invalid credentials/i, text: 'الإيميل أو كلمة السر غلط.' },
  { pattern: /already (registered|exists)/i, text: 'البيانات دي مسجلة قبل كده.' },
  { pattern: /too many/i, text: 'محاولات كثيرة في وقت قصير. استنى شوية وجرّب تاني.' },
];

export function localizeApiMessage(message: string, locale: Locale): string {
  if (locale !== 'ar') return message;
  const hit = ARABIC.find((entry) => entry.pattern.test(message));
  return hit ? hit.text : message;
}
