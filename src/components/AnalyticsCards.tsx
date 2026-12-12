import React from 'react';
import { View, Text, StyleSheet, Pressable, Modal, ScrollView } from 'react-native';
import NepaliDate from 'nepali-date-converter';
import { Transaction } from '../types/finance';
import { useTheme } from '../utils/theme';
import { formatNumber } from '../utils/format';
import { NEPALI_MONTHS } from '../utils/nepaliCalendar';
import { CategoryChange, Forecast, TrendMonth, percentChange } from '../utils/analytics';
import { TransactionRow } from './TransactionRow';

const GREEN = '#10B981';
const RED = '#EF4444';

const Card: React.FC<{ title: string; subtitle?: string; children: React.ReactNode }> = ({
  title,
  subtitle,
  children,
}) => {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, colors.glassShadow, { backgroundColor: colors.glassCard, borderColor: colors.glassBorder }]}>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      {!!subtitle && <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>}
      {children}
    </View>
  );
};

/** "▲ 12% vs Kartik" under a total. */
export const ChangeNote: React.FC<{
  current: number;
  previous: number;
  versus: string;
  higherIsGood: boolean;
}> = ({ current, previous, versus, higherIsGood }) => {
  const { colors } = useTheme();
  const change = percentChange(current, previous);

  if (change === null) {
    return <Text style={[styles.note, { color: colors.textSecondary }]}>Nothing in {versus}</Text>;
  }
  const rounded = Math.round(change);
  const color = rounded === 0 ? colors.textSecondary : rounded > 0 === higherIsGood ? GREEN : RED;
  return (
    <Text style={[styles.note, { color }]}>
      {rounded === 0 ? 'Same as' : `${rounded > 0 ? '▲' : '▼'} ${Math.abs(rounded)}% vs`} {versus}
    </Text>
  );
};

export const TrendCard: React.FC<{ months: TrendMonth[]; currencySymbol: string }> = ({
  months,
  currencySymbol,
}) => {
  const { colors } = useTheme();
  const [selectedKey, setSelectedKey] = React.useState<string | null>(null);
  const selected = months.find(m => m.key === selectedKey) || months[months.length - 1];
  const max = Math.max(1, ...months.map(m => Math.max(m.income, m.expense)));
  const hasData = months.some(m => m.income > 0 || m.expense > 0);
  const net = selected.income - selected.expense;

  return (
    <Card title="6-Month Trend" subtitle="Tap a month for its figures">
      {!hasData ? (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>No income or expenses in these months.</Text>
      ) : (
        <>
          <View style={styles.chart}>
            {months.map(month => (
              <Pressable
                key={month.key}
                style={[styles.column, month.key === selected.key && { backgroundColor: colors.glassInput }]}
                onPress={() => setSelectedKey(month.key)}
                accessibilityRole="button"
                accessibilityLabel={`${month.label}: income ${formatNumber(month.income)}, expense ${formatNumber(month.expense)}`}
              >
                <View style={styles.bars}>
                  <View style={[styles.bar, { height: `${(month.income / max) * 100}%`, backgroundColor: GREEN }]} />
                  <View style={[styles.bar, { height: `${(month.expense / max) * 100}%`, backgroundColor: RED }]} />
                </View>
                <Text style={[styles.columnLabel, { color: colors.textSecondary }]}>{month.label}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.figures}>
            <Text style={[styles.figure, { color: GREEN }]}>In {formatNumber(selected.income, currencySymbol)}</Text>
            <Text style={[styles.figure, { color: RED }]}>Out {formatNumber(selected.expense, currencySymbol)}</Text>
            <Text style={[styles.figure, { color: colors.text }]}>
              Net {net > 0 ? '+' : ''}{formatNumber(net, currencySymbol)}
            </Text>
          </View>
        </>
      )}
    </Card>
  );
};

export const CategoryChangesCard: React.FC<{
  changes: CategoryChange[];
  versus: string;
  currencySymbol: string;
  onSelect: (name: string) => void;
}> = ({ changes, versus, currencySymbol, onSelect }) => {
  const { colors } = useTheme();
  return (
    <Card title="Biggest Changes" subtitle={`Spending compared with ${versus}`}>
      {changes.length === 0 ? (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>No change in spending.</Text>
      ) : (
        changes.map(change => (
          <Pressable key={change.name} style={styles.row} onPress={() => onSelect(change.name)}>
            <View style={styles.rowLeft}>
              <Text style={[styles.rowName, { color: colors.text }]} numberOfLines={1}>{change.name}</Text>
              <Text style={[styles.rowDetail, { color: colors.textSecondary }]}>
                {formatNumber(change.previous, currencySymbol)} → {formatNumber(change.current, currencySymbol)}
              </Text>
            </View>
            <Text style={[styles.rowAmount, { color: change.difference > 0 ? RED : GREEN }]}>
              {change.difference > 0 ? '+' : ''}{formatNumber(change.difference, currencySymbol)}
            </Text>
          </Pressable>
        ))
      )}
    </Card>
  );
};

export const ForecastCard: React.FC<{
  forecast: Forecast;
  periodName: string;
  limit: number; // 0 when no budget applies
  currencySymbol: string;
}> = ({ forecast, periodName, limit, currencySymbol }) => {
  const { colors } = useTheme();
  const over = limit > 0 && forecast.projected > limit;

  return (
    <Card
      title="Spending Forecast"
      subtitle={`Day ${forecast.daysElapsed} of ${forecast.daysTotal}, averaging ${formatNumber(forecast.dailyRate, currencySymbol)} a day`}
    >
      <Text style={[styles.big, { color: over ? RED : colors.text }]}>
        {formatNumber(forecast.projected, currencySymbol)}
      </Text>
      <Text style={[styles.rowDetail, { color: colors.textSecondary }]}>
        Expected by the end of {periodName}
      </Text>
      {limit > 0 && (
        <Text style={[styles.note, { color: over ? RED : GREEN }]}>
          {over
            ? `${formatNumber(forecast.projected - limit, currencySymbol)} over your budget`
            : `${formatNumber(limit - forecast.projected, currencySymbol)} under your budget`}
        </Text>
      )}
    </Card>
  );
};

const formatDay = (iso: string, useNepali: boolean): string => {
  const [y, m, d] = iso.split('T')[0].split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (useNepali) {
    const nd = new NepaliDate(date);
    return `${NEPALI_MONTHS[nd.getMonth()].name} ${nd.getDate()}, ${nd.getYear()}`;
  }
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

export const CategoryTransactionsModal: React.FC<{
  category: string | null;
  transactions: Transaction[]; // already limited to this category and period
  periodLabel: string;
  useNepali: boolean;
  currencySymbol: string;
  onEditBudget?: () => void;
  onClose: () => void;
}> = ({ category, transactions, periodLabel, useNepali, currencySymbol, onEditBudget, onClose }) => {
  const { colors, isDarkMode } = useTheme();
  const sorted = [...transactions].sort((a, b) => b.date.localeCompare(a.date));
  const total = transactions.reduce((sum, tx) => sum + tx.amount, 0);

  return (
    <Modal visible={category !== null} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { backgroundColor: isDarkMode ? '#0F172A' : '#FFFFFF' }]}>
          <Text style={[styles.title, { color: colors.text }]}>{category}</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {periodLabel} • {transactions.length} {transactions.length === 1 ? 'entry' : 'entries'} • {formatNumber(total, currencySymbol)}
          </Text>

          <ScrollView style={styles.list}>
            {sorted.length === 0 ? (
              <Text style={[styles.empty, { color: colors.textSecondary }]}>Nothing in this period.</Text>
            ) : (
              sorted.map(tx => (
                <View key={tx.id}>
                  <Text style={[styles.day, { color: colors.textSecondary }]}>{formatDay(tx.date, useNepali)}</Text>
                  <TransactionRow transaction={tx} />
                </View>
              ))
            )}
          </ScrollView>

          <View style={styles.actions}>
            {onEditBudget && (
              <Pressable style={[styles.button, { backgroundColor: colors.glassInput }]} onPress={onEditBudget}>
                <Text style={[styles.buttonText, { color: colors.primary }]}>Budget Limit</Text>
              </Pressable>
            )}
            <Pressable style={[styles.button, { backgroundColor: colors.primary }]} onPress={onClose}>
              <Text style={[styles.buttonText, { color: '#FFFFFF' }]}>Close</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, padding: 16, marginBottom: 16 },
  title: { fontSize: 16, fontWeight: '700' },
  subtitle: { fontSize: 12, marginTop: 2, marginBottom: 12 },
  note: { fontSize: 11, fontWeight: '600', marginTop: 4 },
  empty: { fontSize: 13, textAlign: 'center', paddingVertical: 16 },
  big: { fontSize: 24, fontWeight: '800' },
  chart: { flexDirection: 'row', gap: 4 },
  column: { flex: 1, alignItems: 'center', borderRadius: 8, paddingVertical: 6 },
  bars: { height: 110, flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  bar: { width: 10, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  columnLabel: { fontSize: 11, marginTop: 6 },
  figures: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, marginTop: 10 },
  figure: { fontSize: 12, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  rowLeft: { flex: 1, marginRight: 8 },
  rowName: { fontSize: 14, fontWeight: '600' },
  rowDetail: { fontSize: 11, marginTop: 2 },
  rowAmount: { fontSize: 14, fontWeight: '700' },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { maxHeight: '75%', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 20, paddingHorizontal: 16, paddingBottom: 32 },
  list: { flexGrow: 0 },
  day: { fontSize: 11, fontWeight: '600', paddingHorizontal: 16, paddingTop: 8 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  button: { flex: 1, alignItems: 'center', borderRadius: 14, paddingVertical: 13 },
  buttonText: { fontSize: 14, fontWeight: '700' },
});
