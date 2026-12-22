import { isOpenAt, minutesUntilOpen, localTime } from './operating-hours';

const weekdayHours = [
  { dayOfWeek: 2, openMinute: 9 * 60, closeMinute: 23 * 60, isClosed: false },
];

describe('operating hours', () => {
  it('reads Cairo wall-clock time', () => {
    // 12:00 UTC on 2026-12-22 is 14:00 in Cairo (UTC+2 in winter).
    const local = localTime(new Date('2026-12-22T12:00:00Z'));
    expect(local).toEqual({ dayOfWeek: 2, minute: 14 * 60 });
  });

  it('is open inside a window and closed outside it', () => {
    expect(isOpenAt(weekdayHours, new Date('2026-12-22T12:00:00Z'))).toBe(true);
    // 07:00 Cairo
    expect(isOpenAt(weekdayHours, new Date('2026-12-22T05:00:00Z'))).toBe(false);
    // 23:30 Cairo
    expect(isOpenAt(weekdayHours, new Date('2026-12-22T21:30:00Z'))).toBe(false);
  });

  it('treats a closed day as closed', () => {
    expect(
      isOpenAt([{ dayOfWeek: 2, openMinute: 0, closeMinute: 1440, isClosed: true }], new Date('2026-12-22T12:00:00Z')),
    ).toBe(false);
  });

  it('supports windows that cross midnight', () => {
    const overnight = [{ dayOfWeek: 2, openMinute: 22 * 60, closeMinute: 2 * 60, isClosed: false }];
    // 23:30 Cairo on Tuesday
    expect(isOpenAt(overnight, new Date('2026-12-22T21:30:00Z'))).toBe(true);
    // 01:00 Cairo on Wednesday, still inside Tuesday's window
    expect(isOpenAt(overnight, new Date('2026-12-22T23:00:00Z'))).toBe(true);
    // 03:00 Cairo on Wednesday
    expect(isOpenAt(overnight, new Date('2026-12-23T01:00:00Z'))).toBe(false);
  });

  it('reports minutes until the next opening', () => {
    // 07:00 Cairo, opens at 09:00
    expect(minutesUntilOpen(weekdayHours, new Date('2026-12-22T05:00:00Z'))).toBe(120);
    // already open
    expect(minutesUntilOpen(weekdayHours, new Date('2026-12-22T12:00:00Z'))).toBe(0);
  });
});
