export interface OperatingHoursRow {
  dayOfWeek: number;
  openMinute: number;
  closeMinute: number;
  isClosed: boolean;
}

export interface LocalTime {
  dayOfWeek: number;
  minute: number;
}

const WEEKDAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Wall-clock day and minute-of-day for a pharmacy, in Cairo time by default. */
export function localTime(at: Date, timeZone = 'Africa/Cairo'): LocalTime {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);

  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? 'Sun';
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return { dayOfWeek: WEEKDAY_INDEX[weekday] ?? 0, minute: hour * 60 + minute };
}

/** True when the pharmacy is inside one of its opening windows. Windows that cross midnight are supported. */
export function isOpenAt(hours: OperatingHoursRow[], at: Date, timeZone = 'Africa/Cairo'): boolean {
  return isOpenAtLocal(hours, localTime(at, timeZone));
}

export function isOpenAtLocal(hours: OperatingHoursRow[], now: LocalTime): boolean {
  const today = hours.filter((h) => h.dayOfWeek === now.dayOfWeek && !h.isClosed);
  const yesterday = hours.filter((h) => h.dayOfWeek === (now.dayOfWeek + 6) % 7 && !h.isClosed);

  for (const window of today) {
    if (window.closeMinute >= window.openMinute) {
      if (now.minute >= window.openMinute && now.minute < window.closeMinute) return true;
    } else if (now.minute >= window.openMinute) {
      return true;
    }
  }
  for (const window of yesterday) {
    if (window.closeMinute < window.openMinute && now.minute < window.closeMinute) return true;
  }
  return false;
}

/**
 * Minutes until the pharmacy next opens (0 when it is open now), capped at one
 * week. The optimizer uses this to penalise plans that would have to wait.
 */
export function minutesUntilOpen(hours: OperatingHoursRow[], at: Date, timeZone = 'Africa/Cairo'): number {
  const now = localTime(at, timeZone);
  if (isOpenAtLocal(hours, now)) return 0;

  for (let dayOffset = 0; dayOffset <= 7; dayOffset += 1) {
    const day = (now.dayOfWeek + dayOffset) % 7;
    const windows = hours
      .filter((h) => h.dayOfWeek === day && !h.isClosed)
      .sort((a, b) => a.openMinute - b.openMinute);
    for (const window of windows) {
      const targetMinute = dayOffset * 1440 + window.openMinute;
      if (targetMinute > now.minute) return targetMinute - now.minute;
    }
  }
  return 7 * 1440;
}

/** Default hours used when a pharmacy has no rows yet. */
export function defaultOperatingHours(pharmacyId: string): (OperatingHoursRow & { pharmacyId: string })[] {
  return Array.from({ length: 7 }, (_, dayOfWeek) => ({
    pharmacyId,
    dayOfWeek,
    openMinute: dayOfWeek === 5 ? 14 * 60 : 9 * 60,
    closeMinute: dayOfWeek === 5 ? 22 * 60 : 23 * 60,
    isClosed: false,
  }));
}
