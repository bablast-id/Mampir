import type { WarungCategory } from '../types/jajanz';

export interface CategoryMeta {
  id: WarungCategory;
  label: string;
  shortLabel: string;
  emoji: string;
}

export const CATEGORIES: CategoryMeta[] = [
  { id: 'sarapan', label: 'Sarapan & Nasi', shortLabel: 'Sarapan', emoji: '🍚' },
  { id: 'bakso', label: 'Bakso, Mie & Sate', shortLabel: 'Bakso & Mie', emoji: '🍜' },
  { id: 'jajanan', label: 'Gorengan & Jajanan', shortLabel: 'Jajanan', emoji: '🍢' },
  { id: 'jamu', label: 'Jamu & Tradisional', shortLabel: 'Jamu', emoji: '🌿' },
  { id: 'minuman', label: 'Kopi & Minuman', shortLabel: 'Kopi & Teh', emoji: '☕' },
  { id: 'sembako', label: 'Warung Sembako', shortLabel: 'Sembako', emoji: '🧺' },
  { id: 'umkm', label: 'UMKM & Jasa Warga', shortLabel: 'UMKM Lain', emoji: '🏪' },
];

export function getCategoryMeta(id: WarungCategory): CategoryMeta {
  return CATEGORIES.find((c) => c.id === id) || CATEGORIES[0];
}
