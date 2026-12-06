import type { GroupType } from './types';

export const GROUP_TYPES: { key: GroupType; label: string; emoji: string; hint: string }[] = [
  { key: 'trip', label: 'Trip', emoji: '✈️', hint: 'Share costs of a trip with friends' },
  { key: 'bills', label: 'Bills', emoji: '🧾', hint: 'Rent, utilities and shared bills' },
  { key: 'apartment', label: 'Apartment', emoji: '🏢', hint: 'Monthly maintenance and society expenses' },
  { key: 'other', label: 'Other', emoji: '👥', hint: 'Anything else you share' },
];

export function groupTypeMeta(type: GroupType) {
  return GROUP_TYPES.find((t) => t.key === type) ?? GROUP_TYPES[3];
}

export const CATEGORIES: { key: string; label: string; emoji: string }[] = [
  { key: 'food', label: 'Food', emoji: '🍽️' },
  { key: 'travel', label: 'Travel', emoji: '🚕' },
  { key: 'stay', label: 'Stay', emoji: '🏨' },
  { key: 'groceries', label: 'Groceries', emoji: '🛒' },
  { key: 'utilities', label: 'Utilities', emoji: '💡' },
  { key: 'rent', label: 'Rent', emoji: '🏠' },
  { key: 'maintenance', label: 'Repairs', emoji: '🛠️' },
  { key: 'shopping', label: 'Shopping', emoji: '🛍️' },
  { key: 'fun', label: 'Fun', emoji: '🎉' },
  { key: 'other', label: 'Other', emoji: '📦' },
];

export function categoryMeta(key: string) {
  return CATEGORIES.find((c) => c.key === key) ?? CATEGORIES[CATEGORIES.length - 1];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** month = 'YYYY-MM' */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}
