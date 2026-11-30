import { addDays, addMonths, formatValue, monthWeeks, MONTHS, parseDay, timeOf, toDay, weekday, WEEKDAYS } from '../calendar';

it('reads and writes local days', () => {
    expect(toDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(toDay(parseDay('2026-12-31')!)).toBe('2026-12-31');
    expect(toDay(parseDay('2026-03-01T09:30')!)).toBe('2026-03-01');
});

it('rejects values that are not a real day', () => {
    for (const bad of ['', 'soon', '2026-02-31', '2026-13-01', '2026-1-1', '2026-01-01x']) {
        expect(parseDay(bad)).toBeNull();
    }
});

it('reads the time of a moment', () => {
    expect(timeOf('2026-03-01T09:30')).toBe('09:30');
    expect(timeOf('2026-03-01')).toBeNull();
});

it('adds days and months across boundaries', () => {
    expect(toDay(addDays(new Date(2026, 11, 31), 1))).toBe('2027-01-01');
    expect(toDay(addMonths(new Date(2027, 0, 31), 1))).toBe('2027-02-28');
    expect(toDay(addMonths(new Date(2027, 0, 15), -1))).toBe('2026-12-15');
});

it('lays a month out in Monday-first weeks', () => {
    expect(weekday(new Date(2026, 10, 30))).toBe(0); // a Monday
    expect(weekday(new Date(2026, 10, 29))).toBe(6); // a Sunday
    const november = monthWeeks(2026, 10); // starts on a Sunday
    expect(november).toHaveLength(6);
    expect(november.every(week => week.length === 7)).toBe(true);
    expect(november[0].slice(0, 6)).toEqual(Array(6).fill(null));
    expect(november[0][6]!.getDate()).toBe(1);
    expect(november.flat().filter(Boolean)).toHaveLength(30);
});

it('formats the chosen value in both languages', () => {
    expect(formatValue('2026-03-05', 'ru')).toBe('5 марта 2026');
    expect(formatValue('2026-03-05T18:00', 'tj')).toBe('5 март 2026, 18:00');
    expect(formatValue('', 'ru')).toBe('');
    for (const locale of ['ru', 'tj'] as const) {
        expect(MONTHS[locale]).toHaveLength(12);
        expect(WEEKDAYS[locale]).toHaveLength(7);
    }
});
