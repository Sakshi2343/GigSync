import { describe, expect, it } from 'vitest';
import { addDaysStr, describeBlock, experienceLabel, initials, mondayOf, time12, timeRange, travelLabel } from './format';
import { cleanBlock } from '../components/schedule/TimeBlockForm';

describe('format helpers', () => {
  it('formats 24h times as 12h', () => {
    expect(time12('00:00')).toBe('12 AM');
    expect(time12('09:30')).toBe('9:30 AM');
    expect(time12('12:00')).toBe('12 PM');
    expect(time12('18:05')).toBe('6:05 PM');
  });

  it('marks overnight ranges', () => {
    expect(timeRange('22:00', '02:00')).toBe('10 PM – 2 AM (+1 day)');
    expect(timeRange('09:00', '12:00')).toBe('9 AM – 12 PM');
  });

  it('describes weekly and one-off blocks', () => {
    expect(describeBlock({ recurrence: 'weekly', daysOfWeek: [5, 1, 2, 3, 4], startTime: '09:00', endTime: '11:00' })).toBe('Mon–Fri · 9 AM – 11 AM');
    expect(describeBlock({ recurrence: 'weekly', daysOfWeek: [0, 6], startTime: '10:00', endTime: '14:00' })).toBe('Weekends · 10 AM – 2 PM');
    expect(describeBlock({ recurrence: 'weekly', daysOfWeek: [3, 1], startTime: '10:00', endTime: '14:00' })).toBe('Mon, Wed · 10 AM – 2 PM');
  });

  it('does date arithmetic in local time without UTC drift', () => {
    expect(addDaysStr('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysStr('2026-03-01', -1)).toBe('2026-02-28');
    expect(mondayOf('2026-12-06')).toBe('2026-11-30'); // Sunday -> previous Monday
    expect(mondayOf('2026-12-03')).toBe('2026-11-30'); // Thursday
    expect(mondayOf('2026-11-30')).toBe('2026-11-30'); // Monday stays
  });

  it('labels experience, distance and initials', () => {
    expect(experienceLabel(0)).toBe('No experience yet');
    expect(experienceLabel(1)).toBe('1 month');
    expect(experienceLabel(14)).toBe('1 yr 2 mo');
    expect(travelLabel(18, 4.26)).toBe('4.3 km · ~18 min');
    expect(travelLabel(null, null)).toBe('');
    expect(initials('Ananya Rao')).toBe('AR');
    expect(initials(undefined)).toBe('?');
  });
});

describe('cleanBlock', () => {
  it('drops one-off fields from weekly blocks and empty strings', () => {
    expect(cleanBlock({ recurrence: 'weekly', daysOfWeek: [1], date: '2026-12-10', validFrom: '', startTime: '09:00', endTime: '10:00' })).toEqual({
      recurrence: 'weekly',
      daysOfWeek: [1],
      startTime: '09:00',
      endTime: '10:00',
    });
  });

  it('drops weekly fields from one-off blocks', () => {
    expect(cleanBlock({ recurrence: 'once', daysOfWeek: [1], date: '2026-12-10', endDate: '', validUntil: '2027-01-01', startTime: '09:00', endTime: '10:00' })).toEqual({
      recurrence: 'once',
      date: '2026-12-10',
      startTime: '09:00',
      endTime: '10:00',
    });
  });
});
