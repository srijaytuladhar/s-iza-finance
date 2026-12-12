import React, { useState } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  FlatList, 
  Pressable, 
  Modal, 
  TextInput, 
  ScrollView, 
  SafeAreaView 
} from 'react-native';
import { useFinance } from '../context/FinanceContext';
import { Category, CategoryType } from '../types/finance';
import { FinanceIcon } from '../utils/iconMap';
import { useForm, Controller } from 'react-hook-form';
import { showAlert } from '../utils/alert';
import { useTheme } from '../utils/theme';
import { GlassBackground } from '../components/GlassBackground';
import { formatNumber } from '../utils/format';

const PRESET_ICONS = [
  // Food and drink
  'utensils', 'coffee', 'hamburger', 'pizza-slice', 'ice-cream', 'birthday-cake', 'wine-glass-alt', 'beer', 'apple-alt', 'carrot',
  // Shopping
  'shopping-cart', 'shopping-bag', 'shopping-basket', 'store', 'tshirt', 'gem', 'gift', 'couch',
  // Transport and travel
  'car', 'taxi', 'bus', 'motorcycle', 'bicycle', 'gas-pump', 'parking', 'plane', 'train', 'hotel', 'umbrella-beach', 'map-marked-alt',
  // Home and bills
  'home', 'bolt', 'tint', 'fire', 'wifi', 'mobile-alt', 'phone', 'tv', 'broom', 'tools', 'wrench', 'cog',
  // Health and care
  'medkit', 'heartbeat', 'pills', 'tooth', 'dumbbell', 'running', 'cut', 'spa',
  // Family and leisure
  'baby', 'child', 'paw', 'heart', 'users', 'graduation-cap', 'book', 'gamepad', 'film', 'music', 'camera', 'futbol', 'praying-hands', 'glass-cheers',
  // Money and work
  'wallet', 'money-bill-wave', 'coins', 'piggy-bank', 'university', 'credit-card', 'hand-holding-usd', 'chart-line', 'percent', 'shield-alt', 'file-invoice-dollar', 'briefcase', 'laptop', 'building', 'seedling', 'tag',
];

const PRESETS_COLORS = [
  '#EF4444', // Red
  '#10B981', // Green
  '#3B82F6', // Blue
  '#F59E0B', // Amber
  '#8B5CF6', // Purple
  '#EC4899', // Pink
  '#06B6D4', // Cyan
  '#14B8A6', // Teal
  '#64748B', // Slate
];

export const CategoriesScreen: React.FC = () => {
  const { state, addCategory, editCategory, deleteCategory } = useFinance();
  const { colors, isDarkMode } = useTheme();
  const currencySymbol = state.settings.currencySymbol;
  const [activeTab, setActiveTab] = useState<CategoryType>('Expense');
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const { control, handleSubmit, reset, setValue, watch } = useForm({
    defaultValues: {
      name: '',
      type: 'Expense' as CategoryType,
      icon: 'tag',
      color: '#EF4444',
      budget: '',
    }
  });

  const watchedType = watch('type');

  // Filter categories by type
  const filteredCategories = state.categories.filter(c => c.type === activeTab);

  const openAddModal = () => {
    setEditingCategory(null);
    reset({
      name: '',
      type: activeTab,
      icon: 'tag',
      color: activeTab === 'Expense' ? '#EF4444' : '#10B981',
      budget: '',
    });
    setModalVisible(true);
  };

  const openEditModal = (cat: Category) => {
    setEditingCategory(cat);
    reset({
      name: cat.name,
      type: cat.type,
      icon: cat.icon,
      color: cat.color,
      budget: cat.budget ? cat.budget.toString() : '',
    });
    setModalVisible(true);
  };

  const onSubmit = async (data: any) => {
    if (!data.name.trim()) {
      showAlert('Validation Error', 'Please enter a category name.');
      return;
    }

    const budgetVal = data.budget ? parseFloat(data.budget) : 0;
    const isExpense = data.type === 'Expense';

    const payload: Omit<Category, 'id'> = {
      name: data.name.trim(),
      type: data.type,
      icon: data.icon,
      color: data.color,
      budget: isExpense && !isNaN(budgetVal) && budgetVal > 0 ? budgetVal : undefined,
    };

    try {
      if (editingCategory) {
        // If renaming, update transactions category reference?
        // In the data model, Transaction points to category name string.
        // We will edit the category name. If editing, we just update it.
        await editCategory({
          ...editingCategory,
          ...payload,
        });
      } else {
        await addCategory(payload);
      }
      setModalVisible(false);
    } catch (e) {
      showAlert('Error', 'Failed to save category: ' + e);
    }
  };

  const handleDelete = () => {
    if (!editingCategory) return;

    // Check if category is used in any transactions
    const isUsed = state.transactions.some(
      tx => tx.category.toLowerCase() === editingCategory.name.toLowerCase()
    );

    if (isUsed) {
      showAlert(
        'Category In Use',
        `The category "${editingCategory.name}" is used by one or more transactions. You cannot delete it.`
      );
      return;
    }

    showAlert(
      'Confirm Delete',
      `Are you sure you want to delete "${editingCategory.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteCategory(editingCategory.id);
            setModalVisible(false);
          }
        }
      ]
    );
  };

  return (
    <GlassBackground>
      <SafeAreaView style={styles.container}>
        {/* Category Type Tabs */}
        <View style={[styles.tabsContainer, { backgroundColor: colors.glassCard, borderBottomColor: colors.glassBorder }]}>
        {(['Expense', 'Income'] as CategoryType[]).map(t => (
          <Pressable
            key={t}
            style={[styles.tab, activeTab === t && styles.activeTab, activeTab === t && { borderBottomColor: colors.primary }]}
            onPress={() => setActiveTab(t)}
          >
            <Text style={[styles.tabText, activeTab === t && styles.activeTabText, { color: activeTab === t ? colors.primary : colors.textSecondary }]}>
              {t} Categories
            </Text>
          </Pressable>
        ))}
      </View>

      {filteredCategories.length === 0 ? (
        <View style={styles.emptyContainer}>
          <FinanceIcon name="tags" size={48} color={colors.textSecondary} />
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No categories defined yet.</Text>
          <Text style={[styles.emptySubText, { color: colors.textSecondary }]}>Add custom categories for your {activeTab.toLowerCase()} transactions.</Text>
          <Pressable style={styles.emptyButton} onPress={openAddModal}>
            <Text style={styles.emptyButtonText}>Add Category</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={filteredCategories}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <Pressable 
              style={[
                styles.categoryItem, 
                colors.glassShadow,
                { backgroundColor: colors.glassCard, borderColor: colors.glassBorder }
              ]} 
              onPress={() => openEditModal(item)}
            >
              <View style={[styles.categoryIconCircle, { backgroundColor: `${item.color}20`, borderColor: `${item.color}40`, borderWidth: 1 }]}>
                <FinanceIcon name={item.icon} size={20} color={item.color} />
              </View>
              <View style={styles.categoryInfo}>
                <Text style={[styles.categoryName, { color: colors.text }]}>{item.name}</Text>
                {item.type === 'Expense' && (
                  <View style={styles.categorySubRow}>
                    {item.budget && item.budget > 0 ? (
                      <View style={[styles.budgetChip, { backgroundColor: `${colors.primary}18`, borderColor: `${colors.primary}35` }]}>
                        <FinanceIcon name="wallet" size={11} color={colors.primary} />
                        <Text style={[styles.budgetChipText, { color: colors.primary }]}>
                          Budget: {formatNumber(item.budget, currencySymbol)}/mo
                        </Text>
                      </View>
                    ) : (
                      <Text style={[styles.categoryNoBudgetHint, { color: colors.textSecondary }]}>
                        No budget set
                      </Text>
                    )}
                  </View>
                )}
              </View>
              <FinanceIcon name="chevron-right" size={14} color={colors.textSecondary} />
            </Pressable>
          )}
        />
      )}

      {/* Add Button */}
      <Pressable 
        style={[
          styles.fab, 
          { 
            backgroundColor: colors.primary,
            borderColor: colors.glassBorderHighlight,
            shadowColor: colors.primary,
          }
        ]} 
        onPress={openAddModal}
      >
        <FinanceIcon name="plus" size={20} color="#FFFFFF" />
      </Pressable>

      {/* Add/Edit Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setModalVisible(false)}
      >
        <GlassBackground>
        <SafeAreaView style={[styles.modalContainer, { backgroundColor: 'transparent' }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {editingCategory ? 'Edit Category' : 'New Category'}
            </Text>
            <View style={styles.modalHeaderButtons}>
              {editingCategory && (
                <Pressable onPress={handleDelete} style={styles.deleteButton}>
                  <FinanceIcon name="trash" size={16} color="#EF4444" />
                </Pressable>
              )}
              <Pressable onPress={() => setModalVisible(false)} style={styles.closeButton}>
                <Text style={styles.closeButtonText}>Cancel</Text>
              </Pressable>
            </View>
          </View>

          <ScrollView style={styles.form} contentContainerStyle={styles.formContent}>
            {/* Category Name */}
            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Category Name</Text>
              <Controller
                name="name"
                control={control}
                render={({ field: { value, onChange } }) => (
                  <TextInput
                    style={[styles.textInput, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]}
                    placeholder="e.g. Groceries, Coffee, Salary"
                    placeholderTextColor={colors.textSecondary}
                    value={value}
                    onChangeText={onChange}
                  />
                )}
              />
            </View>

            {/* Type Selector */}
            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Category Type</Text>
              <Controller
                name="type"
                control={control}
                render={({ field: { value, onChange } }) => (
                  <View style={styles.typeSelectorRow}>
                    {(['Expense', 'Income'] as CategoryType[]).map(t => (
                      <Pressable
                        key={t}
                        style={[
                          styles.typeSelectorBtn,
                          { backgroundColor: colors.inputBackground, borderColor: colors.border },
                          value === t && { backgroundColor: colors.primary, borderColor: colors.primary }
                        ]}
                        onPress={() => onChange(t)}
                      >
                        <Text style={[
                          styles.typeSelectorText,
                          { color: colors.textSecondary },
                          value === t && { color: '#FFFFFF', fontWeight: '700' }
                        ]}>{t}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              />
            </View>

            {/* Category Monthly Budget (Expense only) */}
            {watchedType === 'Expense' && (
              <View style={styles.inputGroup}>
                <View style={styles.labelHeaderRow}>
                  <Text style={[styles.label, { color: colors.textSecondary, marginBottom: 0 }]}>
                    Monthly Budget Limit (Optional)
                  </Text>
                  <Controller
                    name="budget"
                    control={control}
                    render={({ field: { value, onChange } }) => (
                      value ? (
                        <Pressable onPress={() => onChange('')} hitSlop={6}>
                          <Text style={styles.clearBudgetText}>Clear</Text>
                        </Pressable>
                      ) : <View />
                    )}
                  />
                </View>
                <Text style={[styles.helperText, { color: colors.textSecondary }]}>
                  Track your spending against this limit on the Statistics screen.
                </Text>
                <Controller
                  name="budget"
                  control={control}
                  render={({ field: { value, onChange } }) => (
                    <View>
                      <View style={[styles.budgetInputContainer, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
                        <Text style={[styles.currencyPrefix, { color: colors.primary }]}>
                          {currencySymbol || 'रू'}
                        </Text>
                        <TextInput
                          style={[styles.budgetInput, { color: colors.text }]}
                          placeholder="0.00 (No limit)"
                          placeholderTextColor={colors.textSecondary}
                          keyboardType="decimal-pad"
                          value={value}
                          onChangeText={onChange}
                        />
                        {value ? (
                          <Pressable onPress={() => onChange('')} style={styles.inputClearBtn}>
                            <FinanceIcon name="times-circle" size={16} color={colors.textSecondary} />
                          </Pressable>
                        ) : null}
                      </View>

                      {/* Quick preset increments */}
                      <View style={styles.quickChipsRow}>
                        {[500, 1000, 2000, 5000].map(amt => (
                          <Pressable
                            key={amt}
                            style={[styles.quickChip, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}
                            onPress={() => {
                              const curr = parseFloat(value) || 0;
                              onChange(String(curr + amt));
                            }}
                          >
                            <Text style={[styles.quickChipText, { color: colors.text }]}>+{amt}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  )}
                />
              </View>
            )}

            {/* Color Swatch */}
            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Theme Color</Text>
              <Controller
                name="color"
                control={control}
                render={({ field: { value, onChange } }) => (
                  <View style={styles.colorPalette}>
                    {PRESETS_COLORS.map(c => (
                      <Pressable
                        key={c}
                        style={[
                          styles.colorCircle,
                          { backgroundColor: c },
                          value === c && styles.colorCircleSelected
                        ]}
                        onPress={() => onChange(c)}
                      >
                        {value === c && (
                          <FinanceIcon name="check" size={14} color="#FFF" />
                        )}
                      </Pressable>
                    ))}
                  </View>
                )}
              />
            </View>

            {/* Icon Picker */}
            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Select Icon</Text>
              <Controller
                name="icon"
                control={control}
                render={({ field: { value, onChange } }) => (
                  <View style={styles.iconGrid}>
                    {PRESET_ICONS.map(i => (
                      <Pressable
                        key={i}
                        style={[
                          styles.iconGridCell,
                          { backgroundColor: colors.card, borderColor: colors.border },
                          value === i && { backgroundColor: colors.primary, borderColor: colors.primary }
                        ]}
                        onPress={() => onChange(i)}
                      >
                        <FinanceIcon name={i} size={20} color={value === i ? '#FFFFFF' : colors.textSecondary} />
                      </Pressable>
                    ))}
                  </View>
                )}
              />
            </View>

            {/* Save Button */}
            <Pressable style={styles.saveButton} onPress={handleSubmit(onSubmit)}>
              <Text style={styles.saveButtonText}>Save Category</Text>
            </Pressable>
          </ScrollView>
        </SafeAreaView>
        </GlassBackground>
      </Modal>
    </SafeAreaView>
    </GlassBackground>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  tabsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  tab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  activeTab: {},
  tabText: {
    fontSize: 14,
    fontWeight: '600',
  },
  activeTabText: {},
  listContent: {
    padding: 16,
    paddingBottom: 110,
  },
  categoryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 18,
    borderWidth: 1.2,
    marginBottom: 10,
  },
  categoryIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  categoryInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  categorySubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  budgetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    gap: 5,
    alignSelf: 'flex-start',
  },
  budgetChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  categoryNoBudgetHint: {
    fontSize: 11,
    opacity: 0.65,
  },
  categoryName: {
    fontSize: 16,
    fontWeight: '600',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 4,
  },
  emptySubText: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
  },
  emptyButton: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  emptyButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
  fab: {
    position: 'absolute',
    bottom: 96,
    right: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 14,
    elevation: 8,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalHeaderButtons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deleteButton: {
    padding: 8,
    marginRight: 12,
  },
  closeButton: {
    padding: 6,
  },
  closeButtonText: {
    fontSize: 15,
    color: '#3B82F6',
    fontWeight: '600',
  },
  form: {
    flex: 1,
  },
  formContent: {
    padding: 16,
  },
  inputGroup: {
    marginBottom: 20,
  },
  labelHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  clearBudgetText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#EF4444',
  },
  helperText: {
    fontSize: 12,
    marginBottom: 8,
    lineHeight: 16,
  },
  budgetInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 48,
  },
  currencyPrefix: {
    fontSize: 16,
    fontWeight: '700',
    marginRight: 8,
  },
  budgetInput: {
    flex: 1,
    height: 48,
    fontSize: 16,
  },
  inputClearBtn: {
    padding: 6,
  },
  quickChipsRow: {
    flexDirection: 'row',
    marginTop: 8,
    gap: 8,
  },
  quickChip: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  label: {
    fontSize: 14,
    color: '#666',
    marginBottom: 6,
    fontWeight: '500',
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    height: 48,
    fontSize: 16,
    color: '#0F172A',
  },
  typeSelectorRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 3,
  },
  typeSelectorBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
  },
  typeSelectorBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  typeSelectorText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
  },
  typeSelectorTextActive: {
    color: '#0F172A',
  },
  colorPalette: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  colorCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    margin: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  colorCircleSelected: {
    borderWidth: 2,
    borderColor: '#0F172A',
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
  },
  iconGridCell: {
    width: 44,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    margin: 6,
  },
  iconGridCellSelected: {
    borderColor: '#0F172A',
    backgroundColor: '#F1F5F9',
    borderWidth: 2,
  },
  saveButton: {
    backgroundColor: '#0F172A',
    borderRadius: 10,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 40,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
