import NepaliDate from 'nepali-date-converter';
import { Transaction, TransactionType } from '../types/finance';
import {
  NEPALI_MONTHS,
  getNepaliMonthRange,
  getNepaliYearRange,
  getPreviousNepaliMonth,
  toYMDString,
} from './nepaliCalendar';

export interface DateRange {
  start: string; // YYYY-MM-DD, inclusive
  end: string;
}

export type PeriodKind = 'nepali_month' | 'nepali_year' | 'month' | 'year' | 'days';

const parseYMD = (value: string): Date => {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const addDays = (value: string, days: number): string => {
  const d = parseYMD(value);
  d.setDate(d.getDate() + days);
  return toYMDString(d);
};

/** Number of days from start to end, counting both. */
export const countDays = (start: string, end: string): number =>
  Math.round((parseYMD(end).getTime() - parseYMD(start).getTime()) / 86400000) + 1;

export const filterByRange = (transactions: Transaction[], range: DateRange): Transaction[] =>
  transactions.filter(tx => {
    const day = tx.date.split('T')[0];
    return day >= range.start && day <= range.end;
  });

export const sumByType = (transactions: Transaction[], type: TransactionType): number =>
  transactions.reduce((sum, tx) => (tx.type === type ? sum + tx.amount : sum), 0);

export const totalsByCategory = (
  transactions: Transaction[],
  type: TransactionType
): Record<string, number> => {
  const totals: Record<string, number> = {};
  transactions.forEach(tx => {
    if (tx.type === type) totals[tx.category] = (totals[tx.category] || 0) + tx.amount;
  });
  return totals;
};

const getPreviousRange = (kind: PeriodKind, range: DateRange): DateRange => {
  if (kind === 'nepali_month') {
    const current = new NepaliDate(parseYMD(range.start));
    const prev = getPreviousNepaliMonth(current.getYear(), current.getMonth());
    return getNepaliMonthRange(prev.year, prev.monthIndex);
  }
  if (kind === 'nepali_year') {
    return getNepaliYearRange(new NepaliDate(parseYMD(range.start)).getYear() - 1);
  }
  const start = parseYMD(range.start);
  if (kind === 'month') {
    return {
      start: toYMDString(new Date(start.getFullYear(), start.getMonth() - 1, 1)),
      end: toYMDString(new Date(start.getFullYear(), start.getMonth(), 0)),
    };
  }
  if (kind === 'year') {
    const year = start.getFullYear() - 1;
    return { start: `${year}-01-01`, end: `${year}-12-31` };
  }
  const length = countDays(range.start, range.end);
  return { start: addDays(range.start, -length), end: addDays(range.start, -1) };
};

export interface Comparison {
  current: DateRange;
  previous: DateRange;
  isPartial: boolean; // the selected period is still running
  days: number; // days of the selected period being compared
}

/**
 * Ranges to compare. A period still in progress is compared with the same number
 * of days of the one before it. Returns null for a period that hasn't started.
 */
export const getComparison = (
  kind: PeriodKind,
  range: DateRange,
  today: string
): Comparison | null => {
  if (range.start > today) return null;
  const previous = getPreviousRange(kind, range);
  if (range.end <= today) {
    return { current: range, previous, isPartial: false, days: countDays(range.start, range.end) };
  }
  const days = countDays(range.start, today);
  const sameDayEnd = addDays(previous.start, days - 1);
  return {
    current: { start: range.start, end: today },
    previous: { start: previous.start, end: sameDayEnd < previous.end ? sameDayEnd : previous.end },
    isPartial: true,
    days,
  };
};

/** Percentage change, or null when there is nothing to compare against. */
export const percentChange = (current: number, previous: number): number | null =>
  previous > 0 ? ((current - previous) / previous) * 100 : null;

export interface CategoryChange {
  name: string;
  current: number;
  previous: number;
  difference: number;
}

export const getCategoryChanges = (
  current: Transaction[],
  previous: Transaction[],
  limit = 5
): CategoryChange[] => {
  const now = totalsByCategory(current, 'Expense');
  const before = totalsByCategory(previous, 'Expense');
  return Array.from(new Set([...Object.keys(now), ...Object.keys(before)]))
    .map(name => ({
      name,
      current: now[name] || 0,
      previous: before[name] || 0,
      difference: (now[name] || 0) - (before[name] || 0),
    }))
    .filter(change => Math.abs(change.difference) >= 0.005)
    .sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference))
    .slice(0, limit);
};

export interface TrendMonth {
  key: string;
  label: string;
  range: DateRange;
  income: number;
  expense: number;
}

/** Income and expense for the months ending with the one that contains `anchor`. */
export const getMonthlyTrend = (
  transactions: Transaction[],
  anchor: string,
  useNepali: boolean,
  count = 6
): TrendMonth[] => {
  const months: { key: string; label: string; range: DateRange }[] = [];

  if (useNepali) {
    const nd = new NepaliDate(parseYMD(anchor));
    let year = nd.getYear();
    let monthIndex = nd.getMonth();
    for (let i = 0; i < count; i++) {
      months.unshift({
        key: `${year}-${monthIndex}`,
        label: NEPALI_MONTHS[monthIndex].shortName,
        range: getNepaliMonthRange(year, monthIndex),
      });
      ({ year, monthIndex } = getPreviousNepaliMonth(year, monthIndex));
    }
  } else {
    const end = parseYMD(anchor);
    for (let i = count - 1; i >= 0; i--) {
      const first = new Date(end.getFullYear(), end.getMonth() - i, 1);
      const last = new Date(end.getFullYear(), end.getMonth() - i + 1, 0);
      months.push({
        key: toYMDString(first),
        label: first.toLocaleDateString('en-US', { month: 'short' }),
        range: { start: toYMDString(first), end: toYMDString(last) },
      });
    }
  }

  return months.map(month => {
    const inMonth = filterByRange(transactions, month.range);
    return {
      ...month,
      income: sumByType(inMonth, 'Income'),
      expense: sumByType(inMonth, 'Expense'),
    };
  });
};

export interface Forecast {
  projected: number;
  spent: number;
  dailyRate: number;
  daysElapsed: number;
  daysTotal: number;
}

/**
 * Expected spend for a running period, from the daily average so far.
 * Returns null unless the period contains today and has at least 3 days behind it.
 */
export const getForecast = (
  transactions: Transaction[],
  range: DateRange,
  today: string
): Forecast | null => {
  if (today < range.start || today > range.end) return null;
  const daysElapsed = countDays(range.start, today);
  if (daysElapsed < 3) return null;
  const daysTotal = countDays(range.start, range.end);
  const spent = sumByType(filterByRange(transactions, range), 'Expense');
  const spentToDate = sumByType(filterByRange(transactions, { start: range.start, end: today }), 'Expense');
  const dailyRate = spentToDate / daysElapsed;
  // Entries already dated later in the period count towards the total.
  const projected = spent + dailyRate * (daysTotal - daysElapsed);
  return { projected, spent, dailyRate, daysElapsed, daysTotal };
};
