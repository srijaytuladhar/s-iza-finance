import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Dimensions,
  Pressable,
  Modal,
  TextInput,
  SafeAreaView,
  Platform
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useFinance } from '../context/FinanceContext';
import { Category, TransactionType } from '../types/finance';
import { formatNumber } from '../utils/format';
import { FinanceIcon } from '../utils/iconMap';
import { TransactionRow } from '../components/TransactionRow';
import { GlassBackground } from '../components/GlassBackground';
import { DatePicker } from '../components/DatePicker';
import { PieChart } from 'react-native-chart-kit';
import { useTheme } from '../utils/theme';
import { showAlert } from '../utils/alert';
import { useNavigation } from '@react-navigation/native';
import {
  NEPALI_MONTHS,
  getNepaliMonthRange,
  getNepaliYearRange,
  getCurrentNepaliDate,
  getAvailableNepaliYears,
  getPreviousNepaliMonth,
  getNextNepaliMonth,
} from '../utils/nepaliCalendar';
import {
  PeriodKind,
  filterByRange,
  getCategoryChanges,
  getComparison,
  getForecast,
  getMonthlyTrend,
  sumByType,
  totalsByCategory,
} from '../utils/analytics';
import {
  CategoryChangesCard,
  CategoryTransactionsModal,
  ChangeNote,
  ForecastCard,
  TrendCard,
} from '../components/AnalyticsCards';

type RangePreset = 'month' | '7days' | '30days' | 'year' | 'custom' | 'nepali_month' | 'nepali_year';

const toDateString = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const getMonthRange = (d: Date) => {
  const start = new Date(d.getFullYear(), d.getMonth(), 1);
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return {
    start: toDateString(start),
    end: toDateString(end),
  };
};

const getLastNDaysRange = (days: number) => {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - (days - 1));
  return {
    start: toDateString(start),
    end: toDateString(end),
  };
};

const getYearRange = (year: number) => {
  return {
    start: `${year}-01-01`,
    end: `${year}-12-31`,
  };
};

const screenWidth = Dimensions.get('window').width;

export const StatisticsScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { state, updateSettings, updateDateFilter, editCategory } = useFinance();
  const { colors, isDarkMode } = useTheme();
  const currencySymbol = state.settings.currencySymbol;

  // Cached Date Range Filter State from FinanceContext & AsyncStorage
  const dateFilter = state.dateFilter;
  const currentNepaliDate = getCurrentNepaliDate();
  const calendarMode = dateFilter.calendarMode || 'BS';
  const rangePreset = dateFilter.rangePreset || (calendarMode === 'BS' ? 'nepali_month' : 'month');
  const activeNepaliYear = dateFilter.nepaliYear || currentNepaliDate.year;
  const activeNepaliMonth = dateFilter.nepaliMonth !== undefined ? dateFilter.nepaliMonth : currentNepaliDate.month;
  const currentMonthDate = new Date(dateFilter.currentMonthDate);
  const customStartDate = dateFilter.customStartDate;
  const customEndDate = dateFilter.customEndDate;
  const [isCustomExpanded, setIsCustomExpanded] = useState<boolean>(false);
  const [yearPickerModalVisible, setYearPickerModalVisible] = useState<boolean>(false);

  const availableYears = getAvailableNepaliYears();

  // Chart view mode: 'bars' or 'donut'
  const [chartView, setChartView] = useState<'bars' | 'donut'>('bars');

  // Category breakdown: which type is charted, and which category is opened
  const [breakdownType, setBreakdownType] = useState<'Expense' | 'Income'>('Expense');
  const [detailCategory, setDetailCategory] = useState<string | null>(null);

  // Budget modal state
  const [budgetModalVisible, setBudgetModalVisible] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');

  // Category Budget modal state
  const [catBudgetModalVisible, setCatBudgetModalVisible] = useState(false);
  const [selectedCatForBudget, setSelectedCatForBudget] = useState<Category | null>(null);
  const [catBudgetInput, setCatBudgetInput] = useState('');

  // Determine active start and end dates
  let activeStartDate = customStartDate;
  let activeEndDate = customEndDate;

  if (rangePreset === 'nepali_month') {
    const r = getNepaliMonthRange(activeNepaliYear, activeNepaliMonth);
    activeStartDate = r.start;
    activeEndDate = r.end;
  } else if (rangePreset === 'nepali_year') {
    const r = getNepaliYearRange(activeNepaliYear);
    activeStartDate = r.start;
    activeEndDate = r.end;
  } else if (rangePreset === 'month') {
    const r = getMonthRange(currentMonthDate);
    activeStartDate = r.start;
    activeEndDate = r.end;
  } else if (rangePreset === '7days') {
    const r = getLastNDaysRange(7);
    activeStartDate = r.start;
    activeEndDate = r.end;
  } else if (rangePreset === '30days') {
    const r = getLastNDaysRange(30);
    activeStartDate = r.start;
    activeEndDate = r.end;
  } else if (rangePreset === 'year') {
    const r = getYearRange(currentMonthDate.getFullYear());
    activeStartDate = r.start;
    activeEndDate = r.end;
  }

  // Calculate days count in active range
  const startTs = new Date(activeStartDate).getTime();
  const endTs = new Date(activeEndDate).getTime();
  const activeRangeDays = Math.max(1, Math.round((endTs - startTs) / (1000 * 60 * 60 * 24)) + 1);

  const formatRangeLabel = () => {
    if (rangePreset === 'nepali_month') {
      const m = NEPALI_MONTHS[activeNepaliMonth] || NEPALI_MONTHS[0];
      return `${m.name} ${activeNepaliYear} BS`;
    }
    if (rangePreset === 'nepali_year') {
      return `Year ${activeNepaliYear} BS`;
    }
    if (rangePreset === 'month') {
      return currentMonthDate.toLocaleString('default', { month: 'long', year: 'numeric' });
    }
    if (rangePreset === 'year') {
      return `Year ${currentMonthDate.getFullYear()}`;
    }
    if (activeStartDate === activeEndDate) {
      const [y, m, d] = activeStartDate.split('-').map(Number);
      return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    }
    const [y1, m1, d1] = activeStartDate.split('-').map(Number);
    const [y2, m2, d2] = activeEndDate.split('-').map(Number);
    const dt1 = new Date(y1, m1 - 1, d1);
    const dt2 = new Date(y2, m2 - 1, d2);
    const s1 = dt1.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const s2 = dt2.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    return `${s1} – ${s2}`;
  };

  const formatRangeSubText = () => {
    if (rangePreset === 'nepali_month') {
      const r = getNepaliMonthRange(activeNepaliYear, activeNepaliMonth);
      return `${r.subLabel} • ${r.days} days`;
    }
    if (rangePreset === 'nepali_year') {
      const r = getNepaliYearRange(activeNepaliYear);
      return `${r.subLabel} • ${r.days} days`;
    }
    return `${activeRangeDays} ${activeRangeDays === 1 ? 'day' : 'days'}`;
  };

  const handleSelectPreset = (preset: RangePreset) => {
    let newFilter = { ...dateFilter, rangePreset: preset, calendarMode: 'AD' as const };
    if (preset === 'custom') {
      setIsCustomExpanded(true);
    } else {
      setIsCustomExpanded(false);
      if (preset === '7days') {
        const r = getLastNDaysRange(7);
        newFilter = { ...newFilter, customStartDate: r.start, customEndDate: r.end };
      } else if (preset === '30days') {
        const r = getLastNDaysRange(30);
        newFilter = { ...newFilter, customStartDate: r.start, customEndDate: r.end };
      } else if (preset === 'year') {
        const r = getYearRange(new Date().getFullYear());
        newFilter = { ...newFilter, customStartDate: r.start, customEndDate: r.end };
      } else if (preset === 'month') {
        const r = getMonthRange(new Date());
        newFilter = {
          ...newFilter,
          currentMonthDate: new Date().toISOString(),
          customStartDate: r.start,
          customEndDate: r.end,
        };
      }
    }
    updateDateFilter(newFilter);
  };

  const handleSelectNepaliMonth = (monthIndex: number) => {
    const r = getNepaliMonthRange(activeNepaliYear, monthIndex);
    updateDateFilter({
      ...dateFilter,
      calendarMode: 'BS',
      rangePreset: 'nepali_month',
      nepaliYear: activeNepaliYear,
      nepaliMonth: monthIndex,
      customStartDate: r.start,
      customEndDate: r.end,
    });
  };

  const handleSelectNepaliYear = (year: number) => {
    setYearPickerModalVisible(false);
    if (rangePreset === 'nepali_year') {
      const r = getNepaliYearRange(year);
      updateDateFilter({
        ...dateFilter,
        calendarMode: 'BS',
        rangePreset: 'nepali_year',
        nepaliYear: year,
        customStartDate: r.start,
        customEndDate: r.end,
      });
    } else {
      const r = getNepaliMonthRange(year, activeNepaliMonth);
      updateDateFilter({
        ...dateFilter,
        calendarMode: 'BS',
        rangePreset: 'nepali_month',
        nepaliYear: year,
        nepaliMonth: activeNepaliMonth,
        customStartDate: r.start,
        customEndDate: r.end,
      });
    }
  };

  const handleSelectFullNepaliYear = () => {
    const r = getNepaliYearRange(activeNepaliYear);
    updateDateFilter({
      ...dateFilter,
      calendarMode: 'BS',
      rangePreset: 'nepali_year',
      nepaliYear: activeNepaliYear,
      customStartDate: r.start,
      customEndDate: r.end,
    });
  };

  const handleToggleCalendarMode = (mode: 'AD' | 'BS') => {
    if (mode === 'BS') {
      const r = getNepaliMonthRange(activeNepaliYear, activeNepaliMonth);
      updateDateFilter({
        ...dateFilter,
        calendarMode: 'BS',
        rangePreset: 'nepali_month',
        nepaliYear: activeNepaliYear,
        nepaliMonth: activeNepaliMonth,
        customStartDate: r.start,
        customEndDate: r.end,
      });
      setIsCustomExpanded(false);
    } else {
      const r = getMonthRange(currentMonthDate);
      updateDateFilter({
        ...dateFilter,
        calendarMode: 'AD',
        rangePreset: 'month',
        customStartDate: r.start,
        customEndDate: r.end,
      });
      setIsCustomExpanded(false);
    }
  };

  const handlePrevPeriod = () => {
    let newFilter = { ...dateFilter };
    if (rangePreset === 'nepali_month') {
      const prev = getPreviousNepaliMonth(activeNepaliYear, activeNepaliMonth);
      const r = getNepaliMonthRange(prev.year, prev.monthIndex);
      updateDateFilter({
        ...newFilter,
        calendarMode: 'BS',
        rangePreset: 'nepali_month',
        nepaliYear: prev.year,
        nepaliMonth: prev.monthIndex,
        customStartDate: r.start,
        customEndDate: r.end,
      });
      return;
    } else if (rangePreset === 'nepali_year') {
      const prevYear = activeNepaliYear - 1;
      const r = getNepaliYearRange(prevYear);
      updateDateFilter({
        ...newFilter,
        calendarMode: 'BS',
        rangePreset: 'nepali_year',
        nepaliYear: prevYear,
        customStartDate: r.start,
        customEndDate: r.end,
      });
      return;
    } else if (rangePreset === 'month') {
      const prev = new Date(currentMonthDate.getFullYear(), currentMonthDate.getMonth() - 1, 1);
      const r = getMonthRange(prev);
      newFilter = {
        ...newFilter,
        currentMonthDate: prev.toISOString(),
        customStartDate: r.start,
        customEndDate: r.end,
      };
    } else if (rangePreset === 'year') {
      const prevYear = currentMonthDate.getFullYear() - 1;
      const prev = new Date(prevYear, 0, 1);
      const r = getYearRange(prevYear);
      newFilter = {
        ...newFilter,
        currentMonthDate: prev.toISOString(),
        customStartDate: r.start,
        customEndDate: r.end,
      };
    } else {
      const [y1, m1, d1] = activeStartDate.split('-').map(Number);
      const [y2, m2, d2] = activeEndDate.split('-').map(Number);
      const s = new Date(y1, m1 - 1, d1);
      s.setDate(s.getDate() - activeRangeDays);
      const e = new Date(y2, m2 - 1, d2);
      e.setDate(e.getDate() - activeRangeDays);
      newFilter = {
        ...newFilter,
        rangePreset: 'custom',
        customStartDate: toDateString(s),
        customEndDate: toDateString(e),
      };
    }
    updateDateFilter(newFilter);
  };

  const handleNextPeriod = () => {
    let newFilter = { ...dateFilter };
    if (rangePreset === 'nepali_month') {
      const next = getNextNepaliMonth(activeNepaliYear, activeNepaliMonth);
      const r = getNepaliMonthRange(next.year, next.monthIndex);
      updateDateFilter({
        ...newFilter,
        calendarMode: 'BS',
        rangePreset: 'nepali_month',
        nepaliYear: next.year,
        nepaliMonth: next.monthIndex,
        customStartDate: r.start,
        customEndDate: r.end,
      });
      return;
    } else if (rangePreset === 'nepali_year') {
      const nextYear = activeNepaliYear + 1;
      const r = getNepaliYearRange(nextYear);
      updateDateFilter({
        ...newFilter,
        calendarMode: 'BS',
        rangePreset: 'nepali_year',
        nepaliYear: nextYear,
        customStartDate: r.start,
        customEndDate: r.end,
      });
      return;
    } else if (rangePreset === 'month') {
      const next = new Date(currentMonthDate.getFullYear(), currentMonthDate.getMonth() + 1, 1);
      const r = getMonthRange(next);
      newFilter = {
        ...newFilter,
        currentMonthDate: next.toISOString(),
        customStartDate: r.start,
        customEndDate: r.end,
      };
    } else if (rangePreset === 'year') {
      const nextYear = currentMonthDate.getFullYear() + 1;
      const next = new Date(nextYear, 0, 1);
      const r = getYearRange(nextYear);
      newFilter = {
        ...newFilter,
        currentMonthDate: next.toISOString(),
        customStartDate: r.start,
        customEndDate: r.end,
      };
    } else {
      const [y1, m1, d1] = activeStartDate.split('-').map(Number);
      const [y2, m2, d2] = activeEndDate.split('-').map(Number);
      const s = new Date(y1, m1 - 1, d1);
      s.setDate(s.getDate() + activeRangeDays);
      const e = new Date(y2, m2 - 1, d2);
      e.setDate(e.getDate() + activeRangeDays);
      newFilter = {
        ...newFilter,
        rangePreset: 'custom',
        customStartDate: toDateString(s),
        customEndDate: toDateString(e),
      };
    }
    updateDateFilter(newFilter);
  };

  // Filter transactions for the selected date range
  const rangeTransactions = state.transactions.filter(tx => {
    const txDateStr = tx.date.split('T')[0];
    return txDateStr >= activeStartDate && txDateStr <= activeEndDate;
  });
  const monthTransactions = rangeTransactions; // backward compatibility

  // Calculate total balance across accounts included in main balance
  const includedAccounts = state.accounts.filter(acc => acc.showInMainBalance !== false);
  const totalBalance = includedAccounts.reduce((sum, acc) => sum + (acc.balance || 0), 0);

  // Calculate total income and expense for the selected range
  let monthlyIncome = 0;
  let monthlyExpense = 0;

  rangeTransactions.forEach(tx => {
    if (tx.type === 'Income') {
      monthlyIncome += tx.amount;
    } else if (tx.type === 'Expense') {
      monthlyExpense += tx.amount;
    }
  });

  // Net Savings & Cash Flow
  const netSavings = monthlyIncome - monthlyExpense;
  const isSurplus = netSavings >= 0;
  const savingsRate = monthlyIncome > 0 ? Math.max(0, (netSavings / monthlyIncome) * 100) : 0;

  // Monthly Budget Logic
  const monthlyBudget = state.settings.monthlyBudget || 0;
  const hasBudget = monthlyBudget > 0;
  const remainingBudget = Math.max(0, monthlyBudget - monthlyExpense);
  const percentRemaining = hasBudget
    ? Math.min(100, Math.max(0, (remainingBudget / monthlyBudget) * 100))
    : 0;
  const isBudgetExceeded = hasBudget && monthlyExpense > monthlyBudget;
  const exceededAmount = monthlyExpense - monthlyBudget;

  // Calculate daily burn rate and safe daily spend
  const today = new Date();
  const isCurrentMonth = rangePreset === 'month' && today.getFullYear() === currentMonthDate.getFullYear() && today.getMonth() === currentMonthDate.getMonth();
  const daysInMonth = new Date(currentMonthDate.getFullYear(), currentMonthDate.getMonth() + 1, 0).getDate();
  const currentDay = isCurrentMonth ? today.getDate() : daysInMonth;
  const daysLeft = isCurrentMonth ? Math.max(1, daysInMonth - currentDay + 1) : 1;
  const dailySafeSpend = hasBudget ? remainingBudget / daysLeft : 0;
  const dailyAvgSpend = activeRangeDays > 0 ? monthlyExpense / activeRangeDays : 0;

  const getBudgetColor = () => {
    if (isBudgetExceeded) return '#EF4444';
    if (percentRemaining < 20) return '#EF4444';
    if (percentRemaining < 50) return '#F59E0B';
    return '#10B981';
  };

  const openBudgetModal = () => {
    setBudgetInput(monthlyBudget > 0 ? monthlyBudget.toString() : '');
    setBudgetModalVisible(true);
  };

  const handleSaveBudget = async () => {
    const val = parseFloat(budgetInput);
    if (budgetInput && (isNaN(val) || val < 0)) {
      showAlert('Invalid Budget', 'Please enter a valid positive number.');
      return;
    }
    try {
      await updateSettings({
        ...state.settings,
        monthlyBudget: isNaN(val) ? 0 : val,
      });
      setBudgetModalVisible(false);
    } catch (e) {
      showAlert('Error', 'Failed to update budget: ' + e);
    }
  };

  // Calculate spending by category for the selected month
  const categoryTotals: Record<string, { amount: number; color: string; icon: string; count: number }> = {};

  monthTransactions.forEach(tx => {
    if (tx.type === 'Expense') {
      const catName = tx.category;
      const catObj = state.categories.find(c => c.name.toLowerCase() === catName.toLowerCase());
      const catColor = catObj?.color || '#38BDF8';
      const catIcon = catObj?.icon || 'tag';

      if (!categoryTotals[catName]) {
        categoryTotals[catName] = { amount: 0, color: catColor, icon: catIcon, count: 0 };
      }
      categoryTotals[catName].amount += tx.amount;
      categoryTotals[catName].count += 1;
    }
  });

  const sortedCategories = Object.keys(categoryTotals).map(name => ({
    name,
    amount: categoryTotals[name].amount,
    color: categoryTotals[name].color,
    icon: categoryTotals[name].icon,
    count: categoryTotals[name].count,
  })).sort((a, b) => b.amount - a.amount);

  const maxCategoryAmount = sortedCategories.length > 0 ? sortedCategories[0].amount : 1;
  const topCategory = sortedCategories.length > 0 ? sortedCategories[0] : null;

  // Category Budgets Calculations
  const expenseCategories = state.categories.filter(c => c.type === 'Expense');
  const budgetedCategories = expenseCategories.filter(c => c.budget !== undefined && c.budget > 0);
  const unbudgetedCategories = expenseCategories.filter(c => !c.budget || c.budget <= 0);

  const totalCategoryBudget = budgetedCategories.reduce((sum, c) => sum + (c.budget || 0), 0);
  const totalBudgetedSpent = budgetedCategories.reduce((sum, c) => {
    return sum + (categoryTotals[c.name]?.amount || 0);
  }, 0);
  const totalBudgetedRemaining = Math.max(0, totalCategoryBudget - totalBudgetedSpent);
  const totalBudgetedExceeded = Math.max(0, totalBudgetedSpent - totalCategoryBudget);

  const categoryBudgetItems = budgetedCategories.map(cat => {
    const budget = cat.budget || 0;
    const spent = categoryTotals[cat.name]?.amount || 0;
    const remaining = Math.max(0, budget - spent);
    const isExceeded = spent > budget;
    const exceededAmount = Math.max(0, spent - budget);
    const percentUsed = budget > 0 ? (spent / budget) * 100 : 0;
    const percentRemaining = budget > 0 ? Math.max(0, (remaining / budget) * 100) : 0;

    let statusColor = '#10B981';
    if (isExceeded) {
      statusColor = '#EF4444';
    } else if (percentUsed >= 80) {
      statusColor = '#F59E0B';
    }

    return {
      category: cat,
      budget,
      spent,
      remaining,
      isExceeded,
      exceededAmount,
      percentUsed,
      percentRemaining,
      statusColor,
    };
  }).sort((a, b) => {
    if (a.isExceeded && !b.isExceeded) return -1;
    if (!a.isExceeded && b.isExceeded) return 1;
    return b.percentUsed - a.percentUsed;
  });

  const overBudgetCategoriesCount = categoryBudgetItems.filter(item => item.isExceeded).length;

  const openCategoryBudgetModal = (cat: Category) => {
    setSelectedCatForBudget(cat);
    setCatBudgetInput(cat.budget ? cat.budget.toString() : '');
    setCatBudgetModalVisible(true);
  };

  const handleSaveCategoryBudget = async () => {
    if (!selectedCatForBudget) return;
    const val = parseFloat(catBudgetInput);
    if (catBudgetInput && (isNaN(val) || val < 0)) {
      showAlert('Invalid Budget', 'Please enter a valid positive number.');
      return;
    }
    try {
      await editCategory({
        ...selectedCatForBudget,
        budget: isNaN(val) || val <= 0 ? undefined : val,
      });
      setCatBudgetModalVisible(false);
    } catch (e) {
      showAlert('Error', 'Failed to update category budget: ' + e);
    }
  };

  // Comparison with the previous period, trend and forecast
  const todayStr = toDateString(today);
  const activeRange = { start: activeStartDate, end: activeEndDate };
  const useNepali = calendarMode === 'BS';
  const periodKind: PeriodKind =
    rangePreset === 'nepali_month' || rangePreset === 'nepali_year' || rangePreset === 'month' || rangePreset === 'year'
      ? rangePreset
      : 'days';

  const comparison = getComparison(periodKind, activeRange, todayStr);
  const currentTx = comparison ? filterByRange(state.transactions, comparison.current) : [];
  const previousTx = comparison ? filterByRange(state.transactions, comparison.previous) : [];
  const currentIncome = sumByType(currentTx, 'Income');
  const currentExpense = sumByType(currentTx, 'Expense');
  const previousIncome = sumByType(previousTx, 'Income');
  const previousExpense = sumByType(previousTx, 'Expense');
  const netDifference = currentIncome - currentExpense - (previousIncome - previousExpense);

  const previousName = (() => {
    if (!comparison) return '';
    const [y, m, d] = comparison.previous.start.split('-').map(Number);
    const start = new Date(y, m - 1, d);
    if (periodKind === 'nepali_month') {
      const prev = getPreviousNepaliMonth(activeNepaliYear, activeNepaliMonth);
      return NEPALI_MONTHS[prev.monthIndex].name;
    }
    if (periodKind === 'nepali_year') return `${activeNepaliYear - 1} BS`;
    if (periodKind === 'month') return start.toLocaleDateString('en-US', { month: 'long' });
    if (periodKind === 'year') return String(y);
    return `previous ${activeRangeDays} ${activeRangeDays === 1 ? 'day' : 'days'}`;
  })();
  const versusLabel = comparison?.isPartial
    ? `${previousName} (first ${comparison.days} ${comparison.days === 1 ? 'day' : 'days'})`
    : previousName;

  const categoryChanges = comparison ? getCategoryChanges(currentTx, previousTx) : [];

  const trendMonths = getMonthlyTrend(
    state.transactions,
    activeEndDate < todayStr ? activeEndDate : todayStr,
    useNepali
  );

  // Budgets are monthly, so they only apply to a month view
  const isMonthView = periodKind === 'nepali_month' || periodKind === 'month';
  const isYearView = periodKind === 'nepali_year' || periodKind === 'year';
  const forecast = isMonthView || isYearView ? getForecast(state.transactions, activeRange, todayStr) : null;

  // Category breakdown for the chosen type
  const incomeCategories = Object.entries(totalsByCategory(monthTransactions, 'Income'))
    .map(([name, amount]) => {
      const catObj = state.categories.find(c => c.name.toLowerCase() === name.toLowerCase());
      return {
        name,
        amount,
        color: catObj?.color || '#10B981',
        icon: catObj?.icon || 'money-bill-wave',
        count: 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);
  const isExpenseBreakdown = breakdownType === 'Expense';
  const breakdownCategories = isExpenseBreakdown ? sortedCategories : incomeCategories;
  const breakdownTotal = isExpenseBreakdown ? monthlyExpense : monthlyIncome;
  const breakdownMax = breakdownCategories.length > 0 ? breakdownCategories[0].amount : 1;

  const detailTransactions = monthTransactions.filter(
    tx => tx.type === breakdownType && tx.category === detailCategory
  );
  const detailCategoryObj = isExpenseBreakdown
    ? expenseCategories.find(c => c.name.toLowerCase() === detailCategory?.toLowerCase())
    : undefined;

  const chartData = breakdownCategories.map(c => ({
    name: c.name,
    amount: c.amount,
    color: c.color,
    legendFontColor: colors.textSecondary,
    legendFontSize: 12,
  }));

  // Calculate Receivables per contact (pending unsettled amounts)
  interface ContactReceivable {
    contactId: string;
    contactName: string;
    amount: number;
  }

  const contactReceivablesMap: Record<string, number> = {};

  state.transactions.forEach(tx => {
    if (!tx.isReceivable) return;

    if (tx.splits && tx.splits.length > 0) {
      tx.splits.forEach(s => {
        if (!s.isSettled && s.amount > 0 && s.contactId && state.contacts.some(c => c.id === s.contactId)) {
          if (tx.type === 'Expense') {
            contactReceivablesMap[s.contactId] = (contactReceivablesMap[s.contactId] || 0) + s.amount;
          } else if (tx.type === 'Income') {
            contactReceivablesMap[s.contactId] = (contactReceivablesMap[s.contactId] || 0) - s.amount;
          }
        }
      });
    } else if (tx.contactId && state.contacts.some(c => c.id === tx.contactId)) {
      const isSettled = tx.isSettled || tx.splits?.some(s => s.contactId === tx.contactId && s.isSettled);
      if (!isSettled) {
        if (tx.type === 'Expense') {
          contactReceivablesMap[tx.contactId] = (contactReceivablesMap[tx.contactId] || 0) + tx.amount;
        } else if (tx.type === 'Income') {
          contactReceivablesMap[tx.contactId] = (contactReceivablesMap[tx.contactId] || 0) - tx.amount;
        }
      }
    }
  });

  const contactReceivablesList: ContactReceivable[] = state.contacts
    .map(contact => ({
      contactId: contact.id,
      contactName: contact.name,
      amount: contactReceivablesMap[contact.id] || 0,
    }))
    .filter(c => c.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const totalReceivablesAmount = contactReceivablesList.reduce((sum, c) => sum + c.amount, 0);
  const maxReceivableAmount = contactReceivablesList.length > 0 ? contactReceivablesList[0].amount : 1;

  const recentTransactions = [...state.transactions]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 5);

  return (
    <GlassBackground>
      <SafeAreaView style={styles.container}>
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* SHIMMERING LIQUID GLASS BALANCE CARD */}
          <View style={[styles.balanceCardWrapper, colors.glassShadow, { borderColor: colors.glassBorder }]}>
            <BlurView
              intensity={60}
              tint={colors.blurTint}
              style={[
                styles.balanceCardBlur,
                { backgroundColor: isDarkMode ? 'rgba(15, 23, 42, 0.75)' : 'rgba(255, 255, 255, 0.78)' },
              ]}
            >
              {/* Top Specular Sheen */}
              <View style={[styles.specularSheen, { backgroundColor: isDarkMode ? 'rgba(255, 255, 255, 0.4)' : 'rgba(255, 255, 255, 0.9)' }]} />

              <View style={styles.balanceTopRow}>
                <Text style={[styles.balanceLabel, { color: isDarkMode ? '#94A3B8' : '#64748B' }]}>Total Net Worth</Text>
                <View style={[styles.balanceChip, { backgroundColor: isDarkMode ? 'rgba(56, 189, 248, 0.18)' : 'rgba(2, 132, 199, 0.12)' }]}>
                  <FinanceIcon name="shield-alt" size={11} color={isDarkMode ? '#38BDF8' : '#0284C7'} />
                  <Text style={[styles.balanceChipText, { color: isDarkMode ? '#38BDF8' : '#0284C7' }]}>Live Balance</Text>
                </View>
              </View>

              <Text style={[styles.balanceValue, { color: isDarkMode ? '#FFFFFF' : '#000000' }]}>
                {formatNumber(totalBalance, currencySymbol)}
              </Text>

              <View style={styles.balanceFooterRow}>
                <Text style={[styles.balanceFooterSub, { color: isDarkMode ? '#94A3B8' : '#64748B' }]}>
                  {includedAccounts.length === state.accounts.length
                    ? `Across ${state.accounts.length} linked accounts`
                    : `Across ${includedAccounts.length} of ${state.accounts.length} linked accounts`}
                </Text>
              </View>
            </BlurView>
          </View>

          {/* FROSTED LIQUID GLASS DATE RANGE FILTER JUST ABOVE INCOME & EXPENSE */}
          <View style={[styles.dateFilterCard, colors.glassShadow, { backgroundColor: colors.glassCard, borderColor: colors.glassBorder }]}>
            {/* Specular sheen */}
            <View style={[styles.specularSheen, { backgroundColor: isDarkMode ? 'rgba(255, 255, 255, 0.25)' : 'rgba(255, 255, 255, 0.75)' }]} />

            {/* Top Bar: Nav Arrows + Date Range Display Pill */}
            <View style={styles.dateFilterTopRow}>
              <Pressable onPress={handlePrevPeriod} style={styles.periodArrowBtn} hitSlop={10}>
                <FinanceIcon name="chevron-left" size={14} color={colors.textSecondary} />
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.rangeDisplayPill,
                  {
                    backgroundColor: colors.glassInput,
                    borderColor: isCustomExpanded ? colors.primary : colors.glassBorder,
                    opacity: pressed ? 0.82 : 1,
                  },
                ]}
                onPress={() => {
                  if (calendarMode === 'BS') {
                    setYearPickerModalVisible(true);
                  } else {
                    if (rangePreset !== 'custom') {
                      updateDateFilter({
                        ...dateFilter,
                        rangePreset: 'custom',
                      });
                    }
                    setIsCustomExpanded(prev => !prev);
                  }
                }}
              >
                <View style={[styles.rangeIconCircle, { backgroundColor: `${colors.primary}20` }]}>
                  <FinanceIcon name="calendar-alt" size={12} color={colors.primary} />
                </View>
                <View style={styles.rangeTextContainer}>
                  <Text style={[styles.rangeLabelText, { color: colors.text }]} numberOfLines={1}>
                    {formatRangeLabel()}
                  </Text>
                  <Text style={[styles.rangeDaysSubText, { color: colors.textSecondary }]} numberOfLines={1}>
                    {formatRangeSubText()}
                  </Text>
                </View>
                <FinanceIcon
                  name={calendarMode === 'BS' ? 'calendar' : (isCustomExpanded ? 'chevron-up' : 'sliders-h')}
                  size={11}
                  color={colors.primary}
                />
              </Pressable>

              <Pressable onPress={handleNextPeriod} style={styles.periodArrowBtn} hitSlop={10}>
                <FinanceIcon name="chevron-right" size={14} color={colors.textSecondary} />
              </Pressable>
            </View>

            {/* Calendar System Segmented Switcher */}
            <View style={[styles.calendarModeToggle, { backgroundColor: isDarkMode ? 'rgba(30, 41, 59, 0.65)' : 'rgba(241, 245, 249, 0.85)' }]}>
              <Pressable
                style={[
                  styles.calendarModeTab,
                  calendarMode === 'BS' && [styles.calendarModeTabActive, { backgroundColor: colors.card }],
                ]}
                onPress={() => handleToggleCalendarMode('BS')}
              >
                <Text style={[
                  styles.calendarModeTabText,
                  { color: calendarMode === 'BS' ? colors.text : colors.textSecondary },
                  calendarMode === 'BS' && { fontWeight: '700' },
                ]}>
                  🇳🇵 Nepali (BS)
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.calendarModeTab,
                  calendarMode === 'AD' && [styles.calendarModeTabActive, { backgroundColor: colors.card }],
                ]}
                onPress={() => handleToggleCalendarMode('AD')}
              >
                <Text style={[
                  styles.calendarModeTabText,
                  { color: calendarMode === 'AD' ? colors.text : colors.textSecondary },
                  calendarMode === 'AD' && { fontWeight: '700' },
                ]}>
                  🌐 English (AD)
                </Text>
              </Pressable>
            </View>

            {/* If BS Mode: Nepali Year Selector + Nepali Month Chips */}
            {calendarMode === 'BS' ? (
              <View style={styles.bsControlsContainer}>
                {/* Year Selection Row */}
                <View style={styles.nepaliYearRow}>
                  <View style={styles.yearNavGroup}>
                    <Pressable
                      style={[styles.nepaliYearArrowBtn, { backgroundColor: colors.glassInput, borderColor: colors.glassBorder }]}
                      onPress={() => handleSelectNepaliYear(activeNepaliYear - 1)}
                      hitSlop={6}
                    >
                      <FinanceIcon name="chevron-left" size={10} color={colors.textSecondary} />
                    </Pressable>

                    <Pressable
                      style={[styles.yearPillBtn, { backgroundColor: colors.glassInput, borderColor: colors.glassBorder }]}
                      onPress={() => setYearPickerModalVisible(true)}
                    >
                      <Text style={[styles.yearPillBtnText, { color: colors.text }]}>
                        {activeNepaliYear} BS
                      </Text>
                      <FinanceIcon name="chevron-down" size={9} color={colors.primary} />
                    </Pressable>

                    <Pressable
                      style={[styles.nepaliYearArrowBtn, { backgroundColor: colors.glassInput, borderColor: colors.glassBorder }]}
                      onPress={() => handleSelectNepaliYear(activeNepaliYear + 1)}
                      hitSlop={6}
                    >
                      <FinanceIcon name="chevron-right" size={10} color={colors.textSecondary} />
                    </Pressable>
                  </View>

                  <Pressable
                    style={[
                      styles.fullYearChip,
                      {
                        backgroundColor: rangePreset === 'nepali_year' ? colors.primary : colors.glassInput,
                        borderColor: rangePreset === 'nepali_year' ? colors.primary : colors.glassBorder,
                      },
                    ]}
                    onPress={handleSelectFullNepaliYear}
                  >
                    <Text style={[
                      styles.fullYearChipText,
                      { color: rangePreset === 'nepali_year' ? '#FFFFFF' : colors.textSecondary },
                      rangePreset === 'nepali_year' && { fontWeight: '700' },
                    ]}>
                      Full Year {activeNepaliYear}
                    </Text>
                  </Pressable>
                </View>

                {/* Horizontal Nepali Month Chips */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.monthChipsScrollContent}
                  style={styles.monthChipsScrollView}
                >
                  {NEPALI_MONTHS.map(m => {
                    const isSelected = rangePreset === 'nepali_month' && activeNepaliMonth === m.index;
                    return (
                      <Pressable
                        key={m.index}
                        style={[
                          styles.nepaliMonthChip,
                          {
                            backgroundColor: isSelected ? colors.primary : colors.glassInput,
                            borderColor: isSelected ? colors.primary : colors.glassBorder,
                          },
                          isSelected && styles.nepaliMonthChipActive,
                        ]}
                        onPress={() => handleSelectNepaliMonth(m.index)}
                      >
                        <Text style={[
                          styles.nepaliMonthChipText,
                          { color: isSelected ? '#FFFFFF' : colors.text },
                          isSelected && { fontWeight: '700' },
                        ]}>
                          {m.name}
                        </Text>
                        <Text style={[
                          styles.nepaliMonthSubText,
                          { color: isSelected ? 'rgba(255, 255, 255, 0.85)' : colors.textSecondary },
                        ]}>
                          {m.nepaliName}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : (
              /* If AD Mode: Standard Quick Presets */
              <>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.presetScrollContent}
                  style={styles.presetScrollView}
                >
                  {[
                    { id: 'month', label: 'This Month' },
                    { id: '7days', label: 'Last 7 Days' },
                    { id: '30days', label: 'Last 30 Days' },
                    { id: 'year', label: 'This Year' },
                    { id: 'custom', label: 'Custom Range ⚙️' },
                  ].map(p => {
                    const isSelected = rangePreset === p.id;
                    return (
                      <Pressable
                        key={p.id}
                        style={[
                          styles.rangePresetChip,
                          {
                            backgroundColor: isSelected ? colors.primary : colors.glassInput,
                            borderColor: isSelected ? colors.primary : colors.glassBorder,
                          },
                        ]}
                        onPress={() => handleSelectPreset(p.id as RangePreset)}
                      >
                        <Text
                          style={[
                            styles.rangePresetChipText,
                            { color: isSelected ? '#FFFFFF' : colors.textSecondary },
                            isSelected && styles.rangePresetChipTextActive,
                          ]}
                        >
                          {p.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {/* Expandable Custom Range Drawer */}
                {isCustomExpanded && (
                  <View style={[styles.customRangeDrawer, { borderTopColor: colors.glassBorder }]}>
                    <View style={styles.customDrawerHeader}>
                      <View style={styles.customDrawerTitleGroup}>
                        <FinanceIcon name="calendar" size={13} color={colors.primary} />
                        <Text style={[styles.customDrawerTitle, { color: colors.text }]}>Custom Date Range</Text>
                      </View>
                      <Pressable
                        style={styles.closeDrawerBtn}
                        onPress={() => setIsCustomExpanded(false)}
                        hitSlop={8}
                      >
                        <FinanceIcon name="times" size={12} color={colors.textSecondary} />
                      </Pressable>
                    </View>

                    <View style={styles.customPickersContainer}>
                      <DatePicker
                        label="Start Date"
                        value={customStartDate}
                        onChange={val => {
                          const newEnd = val > customEndDate ? val : customEndDate;
                          updateDateFilter({
                            ...dateFilter,
                            rangePreset: 'custom',
                            customStartDate: val,
                            customEndDate: newEnd,
                          });
                        }}
                      />
                      <DatePicker
                        label="End Date"
                        value={customEndDate}
                        onChange={val => {
                          const newStart = val < customStartDate ? val : customStartDate;
                          updateDateFilter({
                            ...dateFilter,
                            rangePreset: 'custom',
                            customStartDate: newStart,
                            customEndDate: val,
                          });
                        }}
                      />
                    </View>

                    <Pressable
                      style={({ pressed }) => [
                        styles.applyRangeBtn,
                        { backgroundColor: colors.primary, opacity: pressed ? 0.88 : 1 },
                      ]}
                      onPress={() => setIsCustomExpanded(false)}
                    >
                      <Text style={styles.applyRangeBtnText}>
                        Apply Filter ({activeRangeDays} {activeRangeDays === 1 ? 'day' : 'days'})
                      </Text>
                    </Pressable>
                  </View>
                )}
              </>
            )}
          </View>

          {/* FROSTED GLASS MONTHLY SUMMARY (INCOME / EXPENSE) */}
          <View style={styles.summaryRow}>
            <View style={[styles.summaryCard, colors.glassShadow, { backgroundColor: colors.glassCard, borderColor: colors.glassBorder }]}>
              <View style={styles.summaryHeader}>
                <View style={[styles.miniIconCircle, { backgroundColor: 'rgba(16, 185, 129, 0.18)' }]}>
                  <FinanceIcon name="arrow-up" size={12} color="#10B981" />
                </View>
                <Text style={[styles.summaryCardLabel, { color: colors.textSecondary }]}>Income</Text>
              </View>
              <Text style={[styles.summaryValue, { color: '#10B981' }]}>
                {formatNumber(monthlyIncome, currencySymbol)}
              </Text>
              {comparison && (
                <ChangeNote current={currentIncome} previous={previousIncome} versus={versusLabel} higherIsGood />
              )}
            </View>

            <View style={[styles.summaryCard, colors.glassShadow, { backgroundColor: colors.glassCard, borderColor: colors.glassBorder }]}>
              <View style={styles.summaryHeader}>
                <View style={[styles.miniIconCircle, { backgroundColor: 'rgba(239, 68, 68, 0.18)' }]}>
                  <FinanceIcon name="arrow-down" size={12} color="#EF4444" />
                </View>
                <Text style={[styles.summaryCardLabel, { color: colors.textSecondary }]}>Expense</Text>
              </View>
              <Text style={[styles.summaryValue, { color: '#EF4444' }]}>
                {formatNumber(monthlyExpense, currencySymbol)}
              </Text>
              {comparison && (
                <ChangeNote current={currentExpense} previous={previousExpense} versus={versusLabel} higherIsGood={false} />
              )}
            </View>
          </View>

          {/* NET CASHFLOW & SAVINGS RATE */}
          <View style={[styles.glassCard, colors.glassShadow, { backgroundColor: colors.glassCard, borderColor: colors.glassBorder }]}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardTitleGroup}>
                <View style={[styles.headerIconCircle, { backgroundColor: isSurplus ? 'rgba(16, 185, 129, 0.18)' : 'rgba(239, 68, 68, 0.18)' }]}>
                  <FinanceIcon name={isSurplus ? 'piggy-bank' : 'exclamation-circle'} size={14} color={isSurplus ? '#10B981' : '#EF4444'} />
                </View>
                <Text style={[styles.cardTitle, { color: colors.text }]}>Net Cash Flow</Text>
              </View>
              <View style={[styles.badge, { backgroundColor: isSurplus ? 'rgba(16, 185, 129, 0.18)' : 'rgba(239, 68, 68, 0.18)' }]}>
                <Text style={[styles.badgeText, { color: isSurplus ? '#10B981' : '#EF4444' }]}>
                  {isSurplus ? `+${savingsRate.toFixed(0)}% Saved` : 'Deficit'}
                </Text>
              </View>
            </View>

            <View style={styles.cashflowRow}>
              <View>
                <Text style={[styles.cashflowValue, { color: isSurplus ? '#10B981' : '#EF4444' }]}>
                  {isSurplus ? '+' : ''}{formatNumber(netSavings, currencySymbol)}
                </Text>
                <Text style={[styles.cashflowSub, { color: colors.textSecondary }]}>
                  {isSurplus ? 'Net positive savings this month' : 'Expenses exceed income'}
                </Text>
                {comparison && (previousIncome > 0 || previousExpense > 0) && (
                  <Text style={[styles.cashflowSub, { color: netDifference >= 0 ? '#10B981' : '#EF4444' }]}>
                    {netDifference >= 0 ? '▲' : '▼'} {formatNumber(Math.abs(netDifference), currencySymbol)} vs {versusLabel}
                  </Text>
                )}
              </View>
            </View>

            {(monthlyIncome > 0 || monthlyExpense > 0) && (
              <View style={[styles.ratioBarContainer, { backgroundColor: colors.glassInput }]}>
                <View
                  style={[
                    styles.ratioSegment,
                    {
                      flex: Math.max(0.01, monthlyIncome),
                      backgroundColor: '#10B981',
                      borderTopLeftRadius: 4,
                      borderBottomLeftRadius: 4,
                    },
                  ]}
                />
                <View
                  style={[
                    styles.ratioSegment,
                    {
                      flex: Math.max(0.01, monthlyExpense),
                      backgroundColor: '#EF4444',
                      borderTopRightRadius: 4,
                      borderBottomRightRadius: 4,
                    },
                  ]}
                />
              </View>
            )}
          </View>

          {/* MONTHLY BUDGET CARD WITH DECREASING GLASS PROGRESS BAR */}
          <View style={[styles.glassCard, colors.glassShadow, { backgroundColor: colors.glassCard, borderColor: colors.glassBorder }]}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardTitleGroup}>
                <View style={[styles.headerIconCircle, { backgroundColor: `${colors.primary}20` }]}>
                  <FinanceIcon name="wallet" size={14} color={colors.primary} />
                </View>
                <Text style={[styles.cardTitle, { color: colors.text }]}>Monthly Budget</Text>
              </View>
              <Pressable
                style={({ pressed }) => [styles.editBudgetBtn, { opacity: pressed ? 0.7 : 1 }]}
                onPress={openBudgetModal}
              >
                <FinanceIcon name="pencil-alt" size={12} color={colors.primary} />
                <Text style={[styles.editBudgetBtnText, { color: colors.primary }]}>
                  {hasBudget ? 'Edit Limit' : 'Set Budget'}
                </Text>
              </Pressable>
            </View>

            {hasBudget ? (
              <View style={styles.budgetBody}>
                <View style={styles.budgetMetricsRow}>
                  <View>
                    <Text style={[styles.budgetSubtitle, { color: colors.textSecondary }]}>Remaining</Text>
                    <Text style={[styles.budgetRemainingValue, { color: getBudgetColor() }]}>
                      {formatNumber(remainingBudget, currencySymbol)}
                    </Text>
                  </View>
                  <View style={styles.budgetRightStats}>
                    <Text style={[styles.budgetSubDetail, { color: colors.textSecondary }]}>
                      Limit: <Text style={{ color: colors.text, fontWeight: '600' }}>{formatNumber(monthlyBudget, currencySymbol)}</Text>
                    </Text>
                    <Text style={[styles.budgetSubDetail, { color: colors.textSecondary }]}>
                      Spent: <Text style={{ color: colors.text, fontWeight: '600' }}>{formatNumber(monthlyExpense, currencySymbol)}</Text>
                    </Text>
                  </View>
                </View>

                {/* Decreasing Glass Progress Bar */}
                <View style={[styles.budgetBarTrack, { backgroundColor: colors.glassInput }]}>
                  <View
                    style={[
                      styles.budgetBarFill,
                      {
                        width: `${percentRemaining}%`,
                        backgroundColor: getBudgetColor(),
                      },
                    ]}
                  />
                </View>

                <View style={styles.budgetFooterRow}>
                  <Text style={[styles.budgetFooterText, { color: colors.textSecondary }]}>
                    {percentRemaining.toFixed(0)}% budget left
                  </Text>
                  {isCurrentMonth && (
                    <Text style={[styles.budgetFooterText, { color: colors.textSecondary }]}>
                      {isBudgetExceeded ? (
                        <Text style={{ color: '#EF4444', fontWeight: '700' }}>
                          Over by {formatNumber(exceededAmount, currencySymbol)}
                        </Text>
                      ) : (
                        `Safe daily: ${formatNumber(dailySafeSpend, currencySymbol)}/day`
                      )}
                    </Text>
                  )}
                </View>
              </View>
            ) : (
              <View style={styles.emptyBudgetContainer}>
                {totalCategoryBudget > 0 ? (
                  <>
                    <Text style={[styles.emptyBudgetText, { color: colors.textSecondary }]}>
                      You have {formatNumber(totalCategoryBudget, currencySymbol)} allocated across {budgetedCategories.length} categories below, but no overall monthly limit.
                    </Text>
                    <Pressable
                      style={[styles.setBudgetBtn, { backgroundColor: colors.primary }]}
                      onPress={() => {
                        setBudgetInput(totalCategoryBudget.toString());
                        setBudgetModalVisible(true);
                      }}
                    >
                      <Text style={styles.setBudgetBtnText}>Set Overall Limit ({formatNumber(totalCategoryBudget, currencySymbol)})</Text>
                    </Pressable>
                  </>
                ) : (
                  <>
                    <Text style={[styles.emptyBudgetText, { color: colors.textSecondary }]}>
                      Set a monthly spending limit to track your remaining budget in real-time.
                    </Text>
                    <Pressable
                      style={[styles.setBudgetBtn, { backgroundColor: colors.primary }]}
                      onPress={openBudgetModal}
                    >
                      <Text style={styles.setBudgetBtnText}>+ Set Monthly Budget</Text>
                    </Pressable>
                  </>
                )}
              </View>
            )}
          </View>

          {/* CATEGORY BUDGETS CARD */}
          <View style={[styles.glassCard, colors.glassShadow, { backgroundColor: colors.glassCard, borderColor: colors.glassBorder }]}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardTitleGroup}>
                <View style={[styles.headerIconCircle, { backgroundColor: `${colors.primary}20` }]}>
                  <FinanceIcon name="tags" size={14} color={colors.primary} />
                </View>
                <Text style={[styles.cardTitle, { color: colors.text }]}>Category Budgets</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {overBudgetCategoriesCount > 0 ? (
                  <View style={[styles.badge, { backgroundColor: 'rgba(239, 68, 68, 0.18)' }]}>
                    <Text style={[styles.badgeText, { color: '#EF4444', fontWeight: '700' }]}>
                      {overBudgetCategoriesCount} Over Limit
                    </Text>
                  </View>
                ) : budgetedCategories.length > 0 ? (
                  <View style={[styles.badge, { backgroundColor: 'rgba(16, 185, 129, 0.18)' }]}>
                    <Text style={[styles.badgeText, { color: '#10B981', fontWeight: '600' }]}>
                      {budgetedCategories.length} Active
                    </Text>
                  </View>
                ) : null}
                <Pressable
                  style={({ pressed }) => [styles.editBudgetBtn, { opacity: pressed ? 0.7 : 1 }]}
                  onPress={() => navigation.navigate('Categories')}
                >
                  <FinanceIcon name="cog" size={12} color={colors.primary} />
                  <Text style={[styles.editBudgetBtnText, { color: colors.primary }]}>
                    Manage
                  </Text>
                </Pressable>
              </View>
            </View>

            {budgetedCategories.length === 0 ? (
              <View style={styles.emptyBudgetContainer}>
                <View style={[styles.categoryIconCircle, { backgroundColor: `${colors.primary}18`, width: 44, height: 44, borderRadius: 22, alignSelf: 'center', marginBottom: 10 }]}>
                  <FinanceIcon name="tags" size={20} color={colors.primary} />
                </View>
                <Text style={[styles.emptyBudgetTitle, { color: colors.text }]}>
                  No Category Budgets Set
                </Text>
                <Text style={[styles.emptyBudgetText, { color: colors.textSecondary }]}>
                  Set monthly spending limits for specific expense categories (like Food, Shopping, Bills) to track them individually here.
                </Text>
                <Pressable
                  style={[styles.setBudgetBtn, { backgroundColor: colors.primary, marginTop: 12 }]}
                  onPress={() => navigation.navigate('Categories')}
                >
                  <Text style={styles.setBudgetBtnText}>+ Set Category Budgets</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.categoryBudgetBody}>
                {/* Category Budgets Overview Row */}
                <View style={[styles.catBudgetSummaryBanner, { backgroundColor: colors.glassInput, borderColor: colors.glassBorder }]}>
                  <View style={styles.catBudgetSummaryCol}>
                    <Text style={[styles.catBudgetSummaryLabel, { color: colors.textSecondary }]}>Total Budget</Text>
                    <Text style={[styles.catBudgetSummaryVal, { color: colors.text }]}>
                      {formatNumber(totalCategoryBudget, currencySymbol)}
                    </Text>
                  </View>
                  <View style={[styles.catBudgetSummaryDivider, { backgroundColor: colors.glassBorder }]} />
                  <View style={styles.catBudgetSummaryCol}>
                    <Text style={[styles.catBudgetSummaryLabel, { color: colors.textSecondary }]}>Total Spent</Text>
                    <Text style={[styles.catBudgetSummaryVal, { color: colors.text }]}>
                      {formatNumber(totalBudgetedSpent, currencySymbol)}
                    </Text>
                  </View>
                  <View style={[styles.catBudgetSummaryDivider, { backgroundColor: colors.glassBorder }]} />
                  <View style={styles.catBudgetSummaryCol}>
                    <Text style={[styles.catBudgetSummaryLabel, { color: colors.textSecondary }]}>
                      {totalBudgetedExceeded > 0 ? 'Over By' : 'Remaining'}
                    </Text>
                    <Text
                      style={[
                        styles.catBudgetSummaryVal,
                        { color: totalBudgetedExceeded > 0 ? '#EF4444' : '#10B981' }
                      ]}
                    >
                      {formatNumber(totalBudgetedExceeded > 0 ? totalBudgetedExceeded : totalBudgetedRemaining, currencySymbol)}
                    </Text>
                  </View>
                </View>

                {/* List of each budgeted category */}
                <View style={styles.catBudgetList}>
                  {categoryBudgetItems.map(item => {
                    const cat = item.category;
                    const percentFill = Math.min(100, item.percentUsed);

                    return (
                      <Pressable
                        key={cat.id}
                        style={({ pressed }) => [
                          styles.catBudgetItemCard,
                          { backgroundColor: colors.glassInput, borderColor: colors.glassBorder },
                          pressed && { opacity: 0.75, transform: [{ scale: 0.99 }] },
                        ]}
                        onPress={() => openCategoryBudgetModal(cat)}
                      >
                        {/* Top row: Icon, Name, and Status Badge */}
                        <View style={styles.catBudgetItemHeader}>
                          <View style={styles.catBudgetItemLeft}>
                            <View style={[styles.categoryIconCircle, { backgroundColor: `${cat.color}25` }]}>
                              <FinanceIcon name={cat.icon || 'tag'} size={14} color={cat.color} />
                            </View>
                            <View>
                              <Text style={[styles.catBudgetItemName, { color: colors.text }]} numberOfLines={1}>
                                {cat.name}
                              </Text>
                              <Text style={[styles.catBudgetItemLimitText, { color: colors.textSecondary }]}>
                                Limit: {formatNumber(item.budget, currencySymbol)}
                              </Text>
                            </View>
                          </View>

                          <View style={styles.catBudgetItemRight}>
                            <Text style={[styles.catBudgetItemSpent, { color: colors.text }]}>
                              {formatNumber(item.spent, currencySymbol)}
                            </Text>
                            <View style={[styles.catBudgetStatusBadge, { backgroundColor: `${item.statusColor}20` }]}>
                              <Text style={[styles.catBudgetStatusText, { color: item.statusColor }]}>
                                {item.isExceeded
                                  ? `Over by ${formatNumber(item.exceededAmount, currencySymbol)}`
                                  : `${formatNumber(item.remaining, currencySymbol)} left`}
                              </Text>
                            </View>
                          </View>
                        </View>

                        {/* Progress bar track */}
                        <View style={[styles.catBudgetBarTrack, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]}>
                          <View
                            style={[
                              styles.catBudgetBarFill,
                              {
                                width: `${percentFill}%`,
                                backgroundColor: item.statusColor,
                              },
                            ]}
                          />
                        </View>

                        {/* Footer: % used & hint */}
                        <View style={styles.catBudgetItemFooter}>
                          <Text style={[styles.catBudgetItemPercentText, { color: item.statusColor }]}>
                            {item.percentUsed.toFixed(0)}% used
                          </Text>
                          <Text style={[styles.catBudgetItemTapHint, { color: colors.textSecondary }]}>
                            Tap to edit limit
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>

                {/* Button to add budget for unbudgeted categories if any exist */}
                {unbudgetedCategories.length > 0 && (
                  <View style={styles.unbudgetedSection}>
                    <Text style={[styles.unbudgetedTitle, { color: colors.textSecondary }]}>
                      Other Expense Categories ({unbudgetedCategories.length}):
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.unbudgetedList}>
                      {unbudgetedCategories.map(cat => (
                        <Pressable
                          key={cat.id}
                          style={[styles.unbudgetedChip, { backgroundColor: colors.glassInput, borderColor: colors.glassBorder }]}
                          onPress={() => openCategoryBudgetModal(cat)}
                        >
                          <View style={[styles.unbudgetedDot, { backgroundColor: cat.color }]} />
                          <Text style={[styles.unbudgetedChipText, { color: colors.text }]} numberOfLines={1}>
                            {cat.name}
                          </Text>
                          <FinanceIcon name="plus" size={10} color={colors.primary} />
                        </Pressable>
                      ))}
                    </ScrollView>
                  </View>
                )}
              </View>
            )}
          </View>

          {/* SPENDING FORECAST */}
          {forecast && (
            <ForecastCard
              forecast={forecast}
              periodName={formatRangeLabel()}
              limit={isMonthView ? monthlyBudget : 0}
              currencySymbol={currencySymbol}
            />
          )}

          {/* QUICK ANALYTICS METRIC TILES */}
          <View style={styles.metricsGrid}>
            <View style={[styles.metricTile, colors.glassShadow, { backgroundColor: colors.glassCard, borderColor: colors.glassBorder }]}>
              <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>Daily Avg</Text>
              <Text style={[styles.metricValue, { color: colors.text }]} numberOfLines={1}>
                {formatNumber(dailyAvgSpend, currencySymbol)}
              </Text>
              <Text style={[styles.metricSub, { color: colors.textSecondary }]}>Per day spend</Text>
            </View>

            <View style={[styles.metricTile, colors.glassShadow, { backgroundColor: colors.glassCard, borderColor: colors.glassBorder }]}>
              <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>Top Category</Text>
              <Text style={[styles.metricValue, { color: topCategory?.color || colors.text }]} numberOfLines={1}>
                {topCategory ? topCategory.name : 'None'}
              </Text>
              <Text style={[styles.metricSub, { color: colors.textSecondary }]}>
                {topCategory ? `${((topCategory.amount / (monthlyExpense || 1)) * 100).toFixed(0)}% of total` : 'No expenses'}
              </Text>
            </View>

            <View style={[styles.metricTile, colors.glassShadow, { backgroundColor: colors.glassCard, borderColor: colors.glassBorder }]}>
              <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>Activity</Text>
              <Text style={[styles.metricValue, { color: colors.text }]} numberOfLines={1}>
                {monthTransactions.length}
              </Text>
              <Text style={[styles.metricSub, { color: colors.textSecondary }]}>Transactions</Text>
            </View>
          </View>

          {/* TREND AND CHANGES */}
          <TrendCard months={trendMonths} currencySymbol={currencySymbol} />
          {comparison && (previousExpense > 0 || currentExpense > 0) && (
            <CategoryChangesCard
              changes={categoryChanges}
              versus={versusLabel}
              currencySymbol={currencySymbol}
              onSelect={name => {
                setBreakdownType('Expense');
                setDetailCategory(name);
              }}
            />
          )}

          {/* SPENDING BY CATEGORY WITH LIQUID BAR GRAPH & DONUT TOGGLE */}
          <View style={[styles.glassCard, colors.glassShadow, { backgroundColor: colors.glassCard, borderColor: colors.glassBorder }]}>
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                {isExpenseBreakdown ? 'Spending by Category' : 'Income by Category'}
              </Text>
              <View style={[styles.chartToggleGroup, { backgroundColor: colors.glassInput }]}>
                <Pressable
                  style={[
                    styles.chartToggleBtn,
                    chartView === 'bars' && [styles.chartToggleBtnActive, { backgroundColor: colors.primary }],
                  ]}
                  onPress={() => setChartView('bars')}
                >
                  <Text
                    style={[
                      styles.chartToggleBtnText,
                      { color: chartView === 'bars' ? '#FFFFFF' : colors.textSecondary },
                    ]}
                  >
                    Bars
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.chartToggleBtn,
                    chartView === 'donut' && [styles.chartToggleBtnActive, { backgroundColor: colors.primary }],
                  ]}
                  onPress={() => setChartView('donut')}
                >
                  <Text
                    style={[
                      styles.chartToggleBtnText,
                      { color: chartView === 'donut' ? '#FFFFFF' : colors.textSecondary },
                    ]}
                  >
                    Donut
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={[styles.chartToggleGroup, { backgroundColor: colors.glassInput, alignSelf: 'flex-start', marginBottom: 12 }]}>
              {(['Expense', 'Income'] as const).map(type => (
                <Pressable
                  key={type}
                  style={[
                    styles.chartToggleBtn,
                    breakdownType === type && [styles.chartToggleBtnActive, { backgroundColor: colors.primary }],
                  ]}
                  onPress={() => setBreakdownType(type)}
                >
                  <Text style={[styles.chartToggleBtnText, { color: breakdownType === type ? '#FFFFFF' : colors.textSecondary }]}>
                    {type}
                  </Text>
                </Pressable>
              ))}
            </View>

            {breakdownCategories.length === 0 ? (
              <View style={styles.emptyChart}>
                <Text style={styles.emptyChartText}>No {isExpenseBreakdown ? 'expenses' : 'income'} recorded in this period.</Text>
              </View>
            ) : chartView === 'bars' ? (
              <View style={styles.barGraphContainer}>
                {breakdownCategories.map(cat => {
                  const percentOfTotal = ((cat.amount / (breakdownTotal || 1)) * 100).toFixed(0);
                  const barWidthPercent = ((cat.amount / breakdownMax) * 100);
                  const catObj = state.categories.find(c => c.name.toLowerCase() === cat.name.toLowerCase());
                  const hasCatBudget = isExpenseBreakdown && catObj?.budget !== undefined && catObj.budget > 0;
                  const isCatOverBudget = hasCatBudget && cat.amount > (catObj?.budget || 0);

                  return (
                    <Pressable
                      key={cat.name}
                      style={styles.categoryBarItem}
                      onPress={() => setDetailCategory(cat.name)}
                    >
                      <View style={styles.categoryBarHeader}>
                        <View style={styles.categoryBarLeft}>
                          <View style={[styles.categoryIconCircle, { backgroundColor: `${cat.color}25` }]}>
                            <FinanceIcon name={cat.icon} size={13} color={cat.color} />
                          </View>
                          <Text style={[styles.categoryBarName, { color: colors.text }]} numberOfLines={1}>
                            {cat.name}
                          </Text>
                        </View>
                        <View style={styles.categoryBarRight}>
                          <Text style={[styles.categoryBarAmount, { color: colors.text }]}>
                            {formatNumber(cat.amount, currencySymbol)}
                            {hasCatBudget && (
                              <Text style={{ fontSize: 11, color: colors.textSecondary, fontWeight: 'normal' }}>
                                {' / '}{formatNumber(catObj!.budget!, currencySymbol)}
                              </Text>
                            )}
                          </Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
                            {isCatOverBudget ? (
                              <Text style={[styles.categoryBarPercent, { color: '#EF4444', fontWeight: '700' }]}>
                                Over Limit
                              </Text>
                            ) : hasCatBudget ? (
                              <Text style={[styles.categoryBarPercent, { color: colors.textSecondary }]}>
                                {((cat.amount / catObj!.budget!) * 100).toFixed(0)}% budget
                              </Text>
                            ) : null}
                            <Text style={[styles.categoryBarPercent, { color: colors.textSecondary, opacity: 0.7 }]}>
                              ({percentOfTotal}%)
                            </Text>
                          </View>
                        </View>
                      </View>

                      <View style={[styles.categoryBarTrack, { backgroundColor: colors.glassInput }]}>
                        <View
                          style={[
                            styles.categoryBarFill,
                            {
                              width: `${barWidthPercent}%`,
                              backgroundColor: cat.color,
                            },
                          ]}
                        />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <PieChart
                data={chartData}
                width={screenWidth - 48}
                height={190}
                chartConfig={{
                  color: (opacity = 1) => isDarkMode ? `rgba(255, 255, 255, ${opacity})` : `rgba(0, 0, 0, ${opacity})`,
                }}
                accessor="amount"
                backgroundColor="transparent"
                paddingLeft="0"
                absolute
                hasLegend={true}
              />
            )}
          </View>

          {/* PENDING RECEIVABLES BAR GRAPH */}
          <View style={[styles.glassCard, colors.glassShadow, { backgroundColor: colors.glassCard, borderColor: colors.glassBorder }]}>
            <View style={styles.cardHeaderRow}>
              <Pressable 
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
                onPress={() => navigation.navigate('More', { screen: 'Contacts' })}
              >
                <FinanceIcon name="hand-holding-usd" size={16} color="#38BDF8" />
                <Text style={[styles.cardTitle, { color: colors.text }]}>Pending Receivables</Text>
                <FinanceIcon name="chevron-right" size={12} color={colors.textSecondary} />
              </Pressable>
              {totalReceivablesAmount > 0 && (
                <Pressable 
                  onPress={() => navigation.navigate('More', { screen: 'Contacts' })}
                  style={[styles.balanceChip, { backgroundColor: isDarkMode ? 'rgba(56, 189, 248, 0.18)' : 'rgba(2, 132, 199, 0.12)' }]}
                >
                  <Text style={[styles.balanceChipText, { color: isDarkMode ? '#38BDF8' : '#0284C7', fontWeight: '700' }]}>
                    {formatNumber(totalReceivablesAmount, currencySymbol)}
                  </Text>
                </Pressable>
              )}
            </View>

            {contactReceivablesList.length === 0 ? (
              <Pressable 
                style={styles.emptyChart}
                onPress={() => navigation.navigate('More', { screen: 'Contacts' })}
              >
                <FinanceIcon name="check-circle" size={24} color="#10B981" style={{ marginBottom: 6, alignSelf: 'center' }} />
                <Text style={styles.emptyChartText}>No pending receivables.</Text>
                <Text style={{ fontSize: 11, color: colors.textSecondary, textAlign: 'center', marginTop: 2 }}>
                  All split bills and shared expenses are settled!
                </Text>
              </Pressable>
            ) : (
              <View style={styles.barGraphContainer}>
                {contactReceivablesList.map((item, idx) => {
                  const percentOfTotal = ((item.amount / (totalReceivablesAmount || 1)) * 100).toFixed(0);
                  const barWidthPercent = ((item.amount / maxReceivableAmount) * 100);
                  const contactPalette = ['#38BDF8', '#818CF8', '#A78BFA', '#F472B6', '#FB923C', '#34D399'];
                  const barColor = contactPalette[idx % contactPalette.length];

                  return (
                    <Pressable
                      key={item.contactId}
                      style={({ pressed }) => [
                        styles.categoryBarItem,
                        pressed && { opacity: 0.7, transform: [{ scale: 0.99 }] },
                      ]}
                      onPress={() => {
                        navigation.navigate('More', {
                          screen: 'ContactDetail',
                          params: { contactId: item.contactId },
                        });
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`View ${item.contactName} details`}
                    >
                      <View style={styles.categoryBarHeader}>
                        <View style={styles.categoryBarLeft}>
                          <View style={[styles.categoryIconCircle, { backgroundColor: `${barColor}25` }]}>
                            <FinanceIcon name="user" size={12} color={barColor} />
                          </View>
                          <Text style={[styles.categoryBarName, { color: colors.text }]} numberOfLines={1}>
                            {item.contactName}
                          </Text>
                        </View>
                        <View style={styles.categoryBarRight}>
                          <Text style={[styles.categoryBarAmount, { color: colors.text }]}>
                            {formatNumber(item.amount, currencySymbol)}
                          </Text>
                          <Text style={[styles.categoryBarPercent, { color: colors.textSecondary }]}>
                            {percentOfTotal}%
                          </Text>
                          <FinanceIcon name="chevron-right" size={11} color={colors.textSecondary} />
                        </View>
                      </View>

                      <View style={[styles.categoryBarTrack, { backgroundColor: colors.glassInput }]}>
                        <View
                          style={[
                            styles.categoryBarFill,
                            {
                              width: `${barWidthPercent}%`,
                              backgroundColor: barColor,
                            },
                          ]}
                        />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>

          {/* FROSTED GLASS RECENT TRANSACTIONS */}
          <View style={[styles.glassCard, colors.glassShadow, { backgroundColor: colors.glassCard, borderColor: colors.glassBorder, paddingHorizontal: 0, paddingBottom: 0 }]}>
            <Text style={[styles.cardTitle, { color: colors.text, paddingHorizontal: 16, marginBottom: 8 }]}>
              Recent Transactions
            </Text>
            {recentTransactions.length === 0 ? (
              <View style={styles.emptyRecent}>
                <Text style={styles.emptyRecentText}>No transactions recorded yet.</Text>
              </View>
            ) : (
              recentTransactions.map((tx, idx) => (
                <TransactionRow
                  key={tx.id}
                  transaction={tx}
                  isLast={idx === recentTransactions.length - 1}
                />
              ))
            )}
          </View>

          {/* TRANSACTIONS BEHIND A CATEGORY */}
          <CategoryTransactionsModal
            category={detailCategory}
            transactions={detailTransactions}
            periodLabel={formatRangeLabel()}
            useNepali={useNepali}
            currencySymbol={currencySymbol}
            onEditBudget={
              detailCategoryObj
                ? () => {
                    setDetailCategory(null);
                    openCategoryBudgetModal(detailCategoryObj);
                  }
                : undefined
            }
            onClose={() => setDetailCategory(null)}
          />

          {/* BUDGET EDIT MODAL */}
          <Modal
            visible={budgetModalVisible}
            animationType="fade"
            transparent
            onRequestClose={() => setBudgetModalVisible(false)}
          >
            <Pressable style={styles.modalOverlay} onPress={() => setBudgetModalVisible(false)}>
              <Pressable
                style={[styles.modalCardContainer, colors.glassShadow, { borderColor: colors.glassBorder }]}
                onPress={e => e.stopPropagation()}
              >
                <View style={styles.modalBlurWrapper}>
                  <BlurView
                    intensity={70}
                    tint={colors.blurTint}
                    style={[styles.modalBlur, { backgroundColor: colors.glassCard }]}
                  >
                    <View style={[styles.specularSheen, { backgroundColor: colors.glassBorderHighlight }]} />

                    <Text style={[styles.modalTitle, { color: colors.text }]}>Monthly Budget Limit</Text>
                    <Text style={[styles.modalSub, { color: colors.textSecondary }]}>
                      Set a spending limit for each month. The dashboard bar will decrease as you make expenses.
                    </Text>

                    <View style={[styles.modalInputWrapper, { backgroundColor: colors.glassInput, borderColor: colors.glassBorder }]}>
                      <Text style={[styles.modalCurrencyPrefix, { color: colors.primary }]}>{currencySymbol || '$'}</Text>
                      <TextInput
                        style={[styles.modalInput, { color: colors.text }]}
                        placeholder="0.00"
                        placeholderTextColor={colors.textSecondary}
                        keyboardType="decimal-pad"
                        value={budgetInput}
                        onChangeText={setBudgetInput}
                        autoFocus
                      />
                    </View>

                    <View style={styles.presetRow}>
                      {[500, 1000, 2000, 5000].map(val => (
                        <Pressable
                          key={val}
                          style={[styles.presetChip, { backgroundColor: colors.glassInput, borderColor: colors.glassBorder }]}
                          onPress={() => {
                            const currentVal = parseFloat(budgetInput) || 0;
                            setBudgetInput((currentVal + val).toString());
                          }}
                        >
                          <Text style={[styles.presetChipText, { color: colors.text }]}>
                            +{val}
                          </Text>
                        </Pressable>
                      ))}
                    </View>

                    <View style={styles.modalButtonsRow}>
                      <Pressable
                        style={[styles.modalBtn, { borderColor: colors.glassBorder, borderWidth: 1 }]}
                        onPress={() => setBudgetModalVisible(false)}
                      >
                        <Text style={[styles.modalBtnText, { color: colors.textSecondary }]}>Cancel</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                        onPress={handleSaveBudget}
                      >
                        <Text style={[styles.modalBtnText, { color: '#FFFFFF', fontWeight: '700' }]}>Save Budget</Text>
                      </Pressable>
                    </View>
                  </BlurView>
                </View>
              </Pressable>
            </Pressable>
          </Modal>

          {/* CATEGORY BUDGET EDIT MODAL */}
          <Modal
            visible={catBudgetModalVisible}
            animationType="fade"
            transparent
            onRequestClose={() => setCatBudgetModalVisible(false)}
          >
            <Pressable style={styles.modalOverlay} onPress={() => setCatBudgetModalVisible(false)}>
              <Pressable
                style={[styles.modalCardContainer, colors.glassShadow, { borderColor: colors.glassBorder }]}
                onPress={e => e.stopPropagation()}
              >
                <View style={styles.modalBlurWrapper}>
                  <BlurView
                    intensity={70}
                    tint={colors.blurTint}
                    style={[styles.modalBlur, { backgroundColor: colors.glassCard }]}
                  >
                    <View style={[styles.specularSheen, { backgroundColor: colors.glassBorderHighlight }]} />

                    {selectedCatForBudget && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                        <View style={[styles.categoryIconCircle, { backgroundColor: `${selectedCatForBudget.color}25` }]}>
                          <FinanceIcon name={selectedCatForBudget.icon || 'tag'} size={16} color={selectedCatForBudget.color} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.modalTitle, { color: colors.text, marginBottom: 0 }]}>
                            {selectedCatForBudget.name} Budget
                          </Text>
                          <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                            Spent this period: {formatNumber(categoryTotals[selectedCatForBudget.name]?.amount || 0, currencySymbol)}
                          </Text>
                        </View>
                      </View>
                    )}

                    <Text style={[styles.modalSub, { color: colors.textSecondary }]}>
                      Set a monthly spending limit for this category. Leave empty or 0 to remove limit.
                    </Text>

                    <View style={[styles.modalInputWrapper, { backgroundColor: colors.glassInput, borderColor: colors.glassBorder }]}>
                      <Text style={[styles.modalCurrencyPrefix, { color: colors.primary }]}>{currencySymbol || '$'}</Text>
                      <TextInput
                        style={[styles.modalInput, { color: colors.text }]}
                        placeholder="0.00"
                        placeholderTextColor={colors.textSecondary}
                        keyboardType="decimal-pad"
                        value={catBudgetInput}
                        onChangeText={setCatBudgetInput}
                        autoFocus
                      />
                    </View>

                    <View style={styles.presetRow}>
                      {[500, 1000, 2000, 5000].map(val => (
                        <Pressable
                          key={val}
                          style={[styles.presetChip, { backgroundColor: colors.glassInput, borderColor: colors.glassBorder }]}
                          onPress={() => {
                            const currentVal = parseFloat(catBudgetInput) || 0;
                            setCatBudgetInput((currentVal + val).toString());
                          }}
                        >
                          <Text style={[styles.presetChipText, { color: colors.text }]}>
                            +{val}
                          </Text>
                        </Pressable>
                      ))}
                    </View>

                    <View style={styles.modalButtonsRow}>
                      {selectedCatForBudget?.budget ? (
                        <Pressable
                          style={[styles.modalBtn, { borderColor: '#EF444450', borderWidth: 1 }]}
                          onPress={async () => {
                            try {
                              await editCategory({
                                ...selectedCatForBudget,
                                budget: undefined,
                              });
                              setCatBudgetModalVisible(false);
                            } catch (e) {
                              showAlert('Error', 'Failed to remove budget: ' + e);
                            }
                          }}
                        >
                          <Text style={[styles.modalBtnText, { color: '#EF4444' }]}>Remove</Text>
                        </Pressable>
                      ) : (
                        <Pressable
                          style={[styles.modalBtn, { borderColor: colors.glassBorder, borderWidth: 1 }]}
                          onPress={() => setCatBudgetModalVisible(false)}
                        >
                          <Text style={[styles.modalBtnText, { color: colors.textSecondary }]}>Cancel</Text>
                        </Pressable>
                      )}
                      <Pressable
                        style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                        onPress={handleSaveCategoryBudget}
                      >
                        <Text style={[styles.modalBtnText, { color: '#FFFFFF', fontWeight: '700' }]}>Save Limit</Text>
                      </Pressable>
                    </View>
                  </BlurView>
                </View>
              </Pressable>
            </Pressable>
          </Modal>

          {/* Nepali Year Selection Modal */}
          <Modal
            visible={yearPickerModalVisible}
            transparent={true}
            animationType="fade"
            onRequestClose={() => setYearPickerModalVisible(false)}
          >
            <Pressable
              style={styles.yearModalOverlay}
              onPress={() => setYearPickerModalVisible(false)}
            >
              <Pressable
                style={[styles.yearModalContent, colors.glassShadow, { backgroundColor: colors.card, borderColor: colors.glassBorder }]}
                onPress={e => e.stopPropagation()}
              >
                <View style={styles.yearModalTitleRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <FinanceIcon name="calendar" size={15} color={colors.primary} />
                    <Text style={[styles.yearModalTitle, { color: colors.text }]}>Select Nepali Year (वि.सं.)</Text>
                  </View>
                  <Pressable
                    onPress={() => setYearPickerModalVisible(false)}
                    hitSlop={8}
                    style={styles.closeDrawerBtn}
                  >
                    <FinanceIcon name="times" size={13} color={colors.textSecondary} />
                  </Pressable>
                </View>

                <ScrollView style={styles.yearModalList} showsVerticalScrollIndicator={false}>
                  {availableYears.map(y => {
                    const isSelected = activeNepaliYear === y;
                    return (
                      <Pressable
                        key={y}
                        style={[
                          styles.yearItemRow,
                          { borderBottomColor: colors.glassBorder },
                          isSelected && { backgroundColor: isDarkMode ? 'rgba(56, 189, 248, 0.12)' : 'rgba(2, 132, 199, 0.08)' }
                        ]}
                        onPress={() => handleSelectNepaliYear(y)}
                      >
                        <Text style={[
                          styles.yearItemText,
                          { color: isSelected ? colors.primary : colors.text },
                          isSelected && { fontWeight: '700' }
                        ]}>
                          {y} BS
                        </Text>
                        {isSelected && (
                          <View style={[styles.yearCheckBadge, { backgroundColor: colors.primary }]}>
                            <FinanceIcon name="check" size={9} color="#FFFFFF" />
                          </View>
                        )}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </Pressable>
            </Pressable>
          </Modal>
        </ScrollView>
      </SafeAreaView>
    </GlassBackground>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 100, // Account for floating tab bar
  },
  balanceCardWrapper: {
    borderRadius: 24,
    borderWidth: 1.2,
    marginBottom: 16,
    overflow: 'hidden',
  },
  balanceCardBlur: {
    padding: 24,
  },
  specularSheen: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 1,
    opacity: 0.8,
  },
  balanceTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  balanceLabel: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  balanceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    gap: 4,
  },
  balanceChipText: {
    fontSize: 10,
    fontWeight: '700',
  },
  balanceValue: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.5,
    marginVertical: 4,
  },
  balanceFooterRow: {
    marginTop: 4,
  },
  balanceFooterSub: {
    fontSize: 12,
  },
  dateFilterCard: {
    borderRadius: 20,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1.2,
    overflow: 'hidden',
  },
  dateFilterTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  periodArrowBtn: {
    padding: 8,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rangeDisplayPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  rangeIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  rangeTextContainer: {
    flex: 1,
    marginRight: 6,
  },
  rangeLabelText: {
    fontSize: 14,
    fontWeight: '700',
  },
  rangeDaysSubText: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },
  calendarModeToggle: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 3,
    marginTop: 10,
  },
  calendarModeTab: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
  },
  calendarModeTabActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  calendarModeTabText: {
    fontSize: 12,
    letterSpacing: 0.2,
  },
  bsControlsContainer: {
    marginTop: 10,
  },
  nepaliYearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  yearNavGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  nepaliYearArrowBtn: {
    width: 28,
    height: 28,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    height: 28,
    borderRadius: 10,
    borderWidth: 1,
  },
  yearPillBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  fullYearChip: {
    paddingHorizontal: 10,
    height: 28,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullYearChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  monthChipsScrollView: {
    marginTop: 2,
  },
  monthChipsScrollContent: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 10,
    paddingVertical: 2,
  },
  nepaliMonthChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 74,
  },
  nepaliMonthChipActive: {
    shadowColor: '#0284C7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  nepaliMonthChipText: {
    fontSize: 12,
  },
  nepaliMonthSubText: {
    fontSize: 10,
    marginTop: 1,
  },
  yearModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  yearModalContent: {
    width: '100%',
    maxWidth: 320,
    maxHeight: 400,
    borderRadius: 22,
    borderWidth: 1.2,
    padding: 18,
    overflow: 'hidden',
  },
  yearModalTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingBottom: 8,
  },
  yearModalTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  yearModalList: {
    maxHeight: 300,
  },
  yearItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  yearItemText: {
    fontSize: 14,
  },
  yearCheckBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetScrollView: {
    marginTop: 10,
  },
  presetScrollContent: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 8,
  },
  rangePresetChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
  rangePresetChipText: {
    fontSize: 12,
    fontWeight: '500',
  },
  rangePresetChipTextActive: {
    fontWeight: '700',
  },
  customRangeDrawer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  customDrawerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  customDrawerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  customDrawerTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  closeDrawerBtn: {
    padding: 4,
  },
  customPickersContainer: {
    gap: 2,
  },
  applyRangeBtn: {
    height: 42,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
    shadowColor: '#0284C7',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  applyRangeBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
    gap: 10,
  },
  summaryCard: {
    flex: 1,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.2,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  miniIconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  summaryCardLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  glassCard: {
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1.2,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  cardTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  editBudgetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
    gap: 4,
  },
  editBudgetBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  budgetBody: {
    marginTop: 2,
  },
  budgetMetricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 12,
  },
  budgetSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 2,
  },
  budgetRemainingValue: {
    fontSize: 26,
    fontWeight: '800',
  },
  budgetRightStats: {
    alignItems: 'flex-end',
  },
  budgetSubDetail: {
    fontSize: 12,
    lineHeight: 18,
  },
  budgetBarTrack: {
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    marginBottom: 8,
  },
  budgetBarFill: {
    height: '100%',
    borderRadius: 5,
  },
  budgetFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  budgetFooterText: {
    fontSize: 12,
    fontWeight: '500',
  },
  emptyBudgetContainer: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  emptyBudgetText: {
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 14,
    lineHeight: 18,
  },
  setBudgetBtn: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  setBudgetBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cashflowRow: {
    marginBottom: 12,
  },
  cashflowValue: {
    fontSize: 24,
    fontWeight: '800',
  },
  cashflowSub: {
    fontSize: 12,
    marginTop: 2,
  },
  ratioBarContainer: {
    height: 7,
    flexDirection: 'row',
    borderRadius: 3.5,
    overflow: 'hidden',
  },
  ratioSegment: {
    height: '100%',
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  metricTile: {
    flex: 1,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1.2,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  metricValue: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  metricSub: {
    fontSize: 10,
  },
  chartToggleGroup: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 2,
  },
  chartToggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  chartToggleBtnActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  chartToggleBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  barGraphContainer: {
    paddingTop: 8,
  },
  categoryBarItem: {
    marginBottom: 14,
  },
  categoryBarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  categoryBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  categoryIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  categoryBarName: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  categoryBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  categoryBarAmount: {
    fontSize: 13,
    fontWeight: '700',
  },
  categoryBarPercent: {
    fontSize: 12,
    width: 34,
    textAlign: 'right',
  },
  categoryBarTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  categoryBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  emptyChart: {
    height: 120,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyChartText: {
    color: '#94A3B8',
    fontSize: 14,
  },
  emptyRecent: {
    padding: 24,
    alignItems: 'center',
  },
  emptyRecentText: {
    color: '#94A3B8',
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCardContainer: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 24,
    borderWidth: 1.2,
  },
  modalBlurWrapper: {
    borderRadius: 24,
    overflow: 'hidden',
  },
  modalBlur: {
    padding: 22,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 6,
  },
  modalSub: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 16,
  },
  modalInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.2,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
    marginBottom: 14,
  },
  modalCurrencyPrefix: {
    fontSize: 18,
    fontWeight: '700',
    marginRight: 8,
  },
  modalInput: {
    flex: 1,
    fontSize: 20,
    fontWeight: '700',
  },
  presetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  modalButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  modalBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  modalBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  floatingActionDock: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 98 : 90,
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 999,
  },
  expenseFloatingBtn: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(239, 68, 68, 0.90)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    marginRight: 8,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 7,
    overflow: 'hidden',
  },
  transferFloatingBtn: {
    height: 38, // Noticeably smaller than Expense/Income 48!
    paddingHorizontal: 13,
    borderRadius: 19,
    backgroundColor: 'rgba(2, 132, 199, 0.90)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    shadowColor: '#0284C7',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 5,
    overflow: 'hidden',
    gap: 5,
  },
  incomeFloatingBtn: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(16, 185, 129, 0.90)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 7,
    overflow: 'hidden',
  },
  btnIconCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
  expenseBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  transferBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  incomeBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  floatingSpecularSheen: {
    position: 'absolute',
    top: 0,
    left: 10,
    right: 10,
    height: 1.2,
  },
  categoryBudgetBody: {
    marginTop: 14,
  },
  catBudgetSummaryBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  catBudgetSummaryCol: {
    flex: 1,
    alignItems: 'center',
  },
  catBudgetSummaryLabel: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  catBudgetSummaryVal: {
    fontSize: 13,
    fontWeight: '700',
  },
  catBudgetSummaryDivider: {
    width: 1,
    height: 24,
  },
  catBudgetList: {
    gap: 10,
  },
  catBudgetItemCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  catBudgetItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  catBudgetItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  catBudgetItemName: {
    fontSize: 14,
    fontWeight: '700',
  },
  catBudgetItemLimitText: {
    fontSize: 11,
    marginTop: 1,
  },
  catBudgetItemRight: {
    alignItems: 'flex-end',
    marginLeft: 8,
  },
  catBudgetItemSpent: {
    fontSize: 14,
    fontWeight: '700',
  },
  catBudgetStatusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 3,
  },
  catBudgetStatusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  catBudgetBarTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    marginVertical: 6,
  },
  catBudgetBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  catBudgetItemFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  catBudgetItemPercentText: {
    fontSize: 11,
    fontWeight: '600',
  },
  catBudgetItemTapHint: {
    fontSize: 10,
    fontStyle: 'italic',
  },
  unbudgetedSection: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  unbudgetedTitle: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 8,
  },
  unbudgetedList: {
    gap: 8,
    paddingBottom: 2,
  },
  unbudgetedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  unbudgetedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  unbudgetedChipText: {
    fontSize: 12,
    fontWeight: '500',
  },
  emptyBudgetTitle: {
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 4,
  },
});
