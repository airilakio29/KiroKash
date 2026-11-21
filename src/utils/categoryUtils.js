// Same palette as the "Add Custom Category" modal; rotates so quick-added categories differ
const QUICK_CATEGORY_COLORS = ['#10B981', '#3B82F6', '#8B5CF6', '#EC4899', '#F59E0B', '#EF4444', '#14B8A6', '#6366F1'];

/** Builds the fields for a category created by typing a new name into a category picker. */
export function buildQuickCategory(name, type, existingCount = 0) {
  return {
    name: String(name || '').trim().slice(0, 40),
    type,
    color: QUICK_CATEGORY_COLORS[existingCount % QUICK_CATEGORY_COLORS.length],
    icon: 'Tag'
  };
}
