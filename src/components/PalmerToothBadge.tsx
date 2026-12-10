import React from 'react';
import { cn } from '../utils';
import { parsePalmerTooth } from '../utils/palmer';

interface PalmerToothBadgeProps {
  toothCode?: string | null;
  size?: 'xs' | 'sm' | 'md';
  tone?: 'teal' | 'indigo' | 'violet' | 'sky' | 'emerald' | 'slate';
  showDescription?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<NonNullable<PalmerToothBadgeProps['tone']>, string> = {
  teal: 'border-teal-600 dark:border-teal-400 text-teal-800 dark:text-teal-200 bg-teal-50/70 dark:bg-teal-950/40',
  indigo: 'border-indigo-600 dark:border-indigo-400 text-indigo-800 dark:text-indigo-200 bg-indigo-50/70 dark:bg-indigo-950/40',
  violet: 'border-violet-600 dark:border-violet-400 text-violet-800 dark:text-violet-200 bg-violet-50/70 dark:bg-violet-950/40',
  sky: 'border-sky-600 dark:border-sky-400 text-sky-800 dark:text-sky-200 bg-sky-50/70 dark:bg-sky-950/40',
  emerald: 'border-emerald-600 dark:border-emerald-400 text-emerald-800 dark:text-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/40',
  slate: 'border-slate-600 dark:border-slate-400 text-slate-800 dark:text-slate-200 bg-slate-100/80 dark:bg-slate-800/70',
};

/**
 * Renders an anatomical L-shaped Palmer bracket (┘ └ ┐ ┌) around Persian tooth numerals.
 * Always keeps internal bracket geometry `dir="ltr"` so Right/Left orientation never flips in RTL.
 */
export function PalmerToothBadge({
  toothCode,
  size = 'sm',
  tone = 'teal',
  showDescription = false,
  className,
}: PalmerToothBadgeProps) {
  if (!toothCode) return null;
  const parsed = parsePalmerTooth(toothCode);

  if (!parsed) {
    return (
      <span
        className={cn(
          'inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200',
          className
        )}
      >
        {toothCode}
      </span>
    );
  }

  const bracketEdges =
    parsed.quadrant === 'UR'
      ? 'border-r-2 border-b-2 pr-1.5 pl-1 pb-0.5 rounded-br-[3px]'
      : parsed.quadrant === 'UL'
        ? 'border-l-2 border-b-2 pl-1.5 pr-1 pb-0.5 rounded-bl-[3px]'
        : parsed.quadrant === 'LR'
          ? 'border-r-2 border-t-2 pr-1.5 pl-1 pt-0.5 rounded-tr-[3px]'
          : 'border-l-2 border-t-2 pl-1.5 pr-1 pt-0.5 rounded-tl-[3px]';

  const sizeClass =
    size === 'xs'
      ? 'text-[11px] min-w-[20px] h-[20px]'
      : size === 'md'
        ? 'text-sm min-w-[28px] h-[26px]'
        : 'text-xs min-w-[24px] h-[22px]';

  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <span
        dir="ltr"
        data-testid={`palmer-badge-${parsed.canonical}`}
        data-palmer-quadrant={parsed.quadrant}
        data-palmer-tooth={parsed.tooth}
        aria-label={`دندان ${parsed.persianLabel} (${parsed.canonical})`}
        title={`دندان ${parsed.persianLabel} (${parsed.canonical})`}
        className={cn(
          'inline-flex items-center justify-center font-black leading-none select-none shrink-0 tabular-nums',
          bracketEdges,
          sizeClass,
          TONE_CLASSES[tone]
        )}
      >
        {parsed.displayTooth}
      </span>
      {showDescription && (
        <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
          {parsed.persianLabel}
        </span>
      )}
      <span className="sr-only">({parsed.canonical})</span>
    </span>
  );
}
