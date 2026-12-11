/**
 * MinaDental Entity Color System
 * Guaranteed distinctive, non-repeating color coding for quick tracking across all modules:
 * - Implants (ایمپلنت): Cyan / Teal-Cyan
 * - Lab Orders (لابراتوار): Fuchsia / Magenta
 * - Debt / Balance Due (بدهی): Crimson / Red
 * - Checks & Installments (چک و اقساط): Amber / Gold
 * - Cash / Card Payments (نقد و کارت به کارت): Emerald / Mint
 */

import React from 'react';

export interface EntityBadgeConfig {
  bg: string;
  text: string;
  border: string;
  badgeClass: string;
  dotColor: string;
  hex: string;
  label: string;
}

export const ENTITY_COLORS = {
  implant: {
    bg: 'bg-cyan-50 dark:bg-cyan-950/50',
    text: 'text-cyan-700 dark:text-cyan-300',
    border: 'border-cyan-200 dark:border-cyan-800',
    badgeClass: 'bg-cyan-100 text-cyan-800 border border-cyan-300 dark:bg-cyan-900/50 dark:text-cyan-200 dark:border-cyan-700',
    dotColor: 'bg-cyan-500',
    hex: '#0891b2',
    label: 'ایمپلنت',
  },
  lab: {
    bg: 'bg-fuchsia-50 dark:bg-fuchsia-950/50',
    text: 'text-fuchsia-700 dark:text-fuchsia-300',
    border: 'border-fuchsia-200 dark:border-fuchsia-800',
    badgeClass: 'bg-fuchsia-100 text-fuchsia-800 border border-fuchsia-300 dark:bg-fuchsia-900/50 dark:text-fuchsia-200 dark:border-fuchsia-700',
    dotColor: 'bg-fuchsia-500',
    hex: '#c026d3',
    label: 'لابراتوار',
  },
  debt: {
    bg: 'bg-red-50 dark:bg-red-950/50',
    text: 'text-red-700 dark:text-red-300',
    border: 'border-red-200 dark:border-red-800',
    badgeClass: 'bg-red-100 text-red-800 border border-red-300 dark:bg-red-900/50 dark:text-red-200 dark:border-red-700 animate-pulse',
    dotColor: 'bg-red-600',
    hex: '#dc2626',
    label: 'بدهی و معوقه',
  },
  checkInstallment: {
    bg: 'bg-amber-50 dark:bg-amber-950/50',
    text: 'text-amber-700 dark:text-amber-300',
    border: 'border-amber-200 dark:border-amber-800',
    badgeClass: 'bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-900/50 dark:text-amber-200 dark:border-amber-700',
    dotColor: 'bg-amber-500',
    hex: '#d97706',
    label: 'چک و اقساط',
  },
  cashCard: {
    bg: 'bg-emerald-50 dark:bg-emerald-950/50',
    text: 'text-emerald-700 dark:text-emerald-300',
    border: 'border-emerald-200 dark:border-emerald-800',
    badgeClass: 'bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-900/50 dark:text-emerald-200 dark:border-emerald-700',
    dotColor: 'bg-emerald-500',
    hex: '#059669',
    label: 'نقد و کارت به کارت',
  },
};

export function getEntityBadge(type: keyof typeof ENTITY_COLORS, customText?: string) {
  const config = ENTITY_COLORS[type] || ENTITY_COLORS.cashCard;
  return {
    ...config,
    label: customText || config.label,
  };
}
