import React, { useState } from 'react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { ToothState } from '../types';
import { Stethoscope } from 'lucide-react';

const PERMANENT = {
  UR: [8, 7, 6, 5, 4, 3, 2, 1],
  UL: [1, 2, 3, 4, 5, 6, 7, 8],
  LR: [8, 7, 6, 5, 4, 3, 2, 1],
  LL: [1, 2, 3, 4, 5, 6, 7, 8],
};

const PRIMARY = {
  UR: ['E', 'D', 'C', 'B', 'A'],
  UL: ['A', 'B', 'C', 'D', 'E'],
  LR: ['E', 'D', 'C', 'B', 'A'],
  LL: ['A', 'B', 'C', 'D', 'E'],
};

interface DentalChartProps {
  onToothClick?: (quadrant: string, number: string | number, surface?: string) => void;
  selectedTooth?: { quadrant: string, number: string | number } | null;
  toothStates?: ToothState[];
  toothTreatmentCounts?: Record<string, number>;
}

export function DentalChart({
  onToothClick,
  selectedTooth,
  toothStates = [],
  toothTreatmentCounts = {},
}: DentalChartProps) {
  const [chartType, setChartType] = useState<'PERMANENT' | 'PRIMARY'>('PERMANENT');

  const quadrants = chartType === 'PERMANENT' ? PERMANENT : PRIMARY;

  const getToothState = (quadrant: string, id: string | number) => {
    const toothNumber = `${quadrant}${id}`;
    return toothStates.find(ts => ts.toothNumber === toothNumber);
  };

  const archSummary = React.useMemo(() => {
    let decayed = 0;
    let rct = 0;
    let crown = 0;
    let implant = 0;
    let extracted = 0;
    for (const ts of toothStates) {
      const hasSurface =
        ts.surfaces?.mesial ||
        ts.surfaces?.distal ||
        ts.surfaces?.occlusal ||
        ts.surfaces?.buccal ||
        ts.surfaces?.lingual;
      if (ts.status === 'DECAYED' || hasSurface) decayed += 1;
      if (ts.status === 'ROOT_CANAL') rct += 1;
      if (ts.status === 'CROWN') crown += 1;
      if (ts.status === 'IMPLANT') implant += 1;
      if (ts.status === 'EXTRACTED' || ts.status === 'MISSING') extracted += 1;
    }
    const recordedHistoryCount = Object.values(toothTreatmentCounts).reduce((a, b) => a + b, 0);
    return { decayed, rct, crown, implant, extracted, recordedHistoryCount };
  }, [toothStates, toothTreatmentCounts]);

  const handleSurfaceClick = (e: React.MouseEvent, quadrant: string, number: string | number, surface: string) => {
    e.stopPropagation();
    triggerHaptic('light');
    if (onToothClick) onToothClick(quadrant, number, surface);
  };

  const renderToothSVG = (quadrant: string, id: string | number, hasHistory: boolean) => {
    const state = getToothState(quadrant, id);
    const isMolar = typeof id === 'number' ? id >= 4 : ['D', 'E'].includes(id as string);
    const isUpper = quadrant.startsWith('U');
    const isRight = quadrant.endsWith('R');

    const status = state?.status || 'HEALTHY';
    const surfaces = state?.surfaces || { mesial: false, distal: false, occlusal: false, buccal: false, lingual: false };

    // Opacity for missing/extracted
    const opacityClass = (status === 'MISSING' || status === 'EXTRACTED') ? 'opacity-25 grayscale' : 'opacity-100';

    const getSurfaceClass = (isDecayed: boolean) => 
      isDecayed 
        ? "fill-red-500 dark:fill-red-600 stroke-red-700 dark:stroke-red-800"
        : "fill-[#f8fafc] dark:fill-slate-800 stroke-[#cbd5e1] dark:stroke-slate-600 hover:fill-teal-100 dark:hover:fill-teal-900/50";

    const getOcclusalClass = (isDecayed: boolean) =>
      isDecayed
        ? "fill-red-500 dark:fill-red-600 stroke-red-700 dark:stroke-red-800"
        : "fill-[#e2e8f0] dark:fill-slate-700 stroke-[#cbd5e1] dark:stroke-slate-500 hover:fill-teal-200 dark:hover:fill-teal-800/80";

    // Odontogram SVG Paths
    const topPath = "M 40,30 L 29,19 A 30 30 0 0 1 71,19 L 60,30 A 14 14 0 0 0 40,30 Z";
    const rightPath = "M 60,30 L 71,19 A 30 30 0 0 1 71,61 L 60,50 A 14 14 0 0 0 60,30 Z";
    const bottomPath = "M 60,50 L 71,61 A 30 30 0 0 1 29,61 L 40,50 A 14 14 0 0 0 60,50 Z";
    const leftPath = "M 40,50 L 29,61 A 30 30 0 0 1 29,19 L 40,30 A 14 14 0 0 0 40,50 Z";

    // Surface mapping based on quadrant
    // Upper: Top=Buccal, Bottom=Lingual
    // Lower: Top=Lingual, Bottom=Buccal
    // Right (UR, LR): Right=Mesial, Left=Distal
    // Left (UL, LL): Right=Distal, Left=Mesial
    const topSurface = isUpper ? 'buccal' : 'lingual';
    const bottomSurface = isUpper ? 'lingual' : 'buccal';
    const rightSurface = isRight ? 'mesial' : 'distal';
    const leftSurface = isRight ? 'distal' : 'mesial';

    const rootTransform = isUpper ? "translate(0, -35)" : "scale(1, -1) translate(0, -175)";

    return (
      <svg viewBox="0 0 100 140" className={cn("w-full h-full drop-shadow-sm transition-all duration-300 overflow-visible", opacityClass)}>
        <defs>
          <linearGradient id="rootGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f1f5f9" className="dark:stopColor-slate-800" />
            <stop offset="100%" stopColor="#e2e8f0" className="dark:stopColor-slate-900" />
          </linearGradient>
          <linearGradient id="implantGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#94a3b8" />
            <stop offset="50%" stopColor="#cbd5e1" />
            <stop offset="100%" stopColor="#64748b" />
          </linearGradient>
        </defs>

        {/* --- Roots --- */}
        <g transform={rootTransform}>
          {status === 'IMPLANT' ? (
            <g transform="translate(35, 105)">
              <rect x="5" y="0" width="20" height="60" fill="url(#implantGrad)" rx="2" />
              <path d="M 0,10 L 30,15 M 0,25 L 30,30 M 0,40 L 30,45 M 0,55 L 30,60" stroke="#475569" strokeWidth="3" />
              <path d="M 10,60 L 15,70 L 20,60 Z" fill="#64748b" />
            </g>
          ) : (
            <>
              {isMolar ? (
                <path d="M 35,105 C 20,130 30,155 35,155 C 45,155 45,130 50,115 C 55,130 55,155 65,155 C 70,155 80,130 65,105 Z" 
                      fill="url(#rootGrad)" stroke="#cbd5e1" className="dark:stroke-slate-700" strokeWidth="1.5" />
              ) : (
                <path d="M 40,105 C 35,135 45,155 50,155 C 55,155 65,135 60,105 Z" 
                      fill="url(#rootGrad)" stroke="#cbd5e1" className="dark:stroke-slate-700" strokeWidth="1.5" />
              )}
              
              {/* Root Canal / Nerves */}
              {status === 'ROOT_CANAL' ? (
                isMolar ? (
                  <path d="M 38,105 C 32,130 35,150 35,150 M 62,105 C 68,130 65,150 65,150 M 50,105 L 50,120" 
                        fill="none" stroke="#f59e0b" strokeWidth="3" opacity="0.9" strokeLinecap="round" />
                ) : (
                  <path d="M 50,105 C 47,130 50,150 50,150" 
                        fill="none" stroke="#f59e0b" strokeWidth="3" opacity="0.9" strokeLinecap="round" />
                )
              ) : (
                isMolar ? (
                  <path d="M 38,105 C 32,130 35,150 35,150 M 62,105 C 68,130 65,150 65,150 M 50,105 L 50,120" 
                        fill="none" stroke="#ef4444" strokeWidth="1.5" opacity="0.5" strokeLinecap="round" />
                ) : (
                  <path d="M 50,105 C 47,130 50,150 50,150" 
                        fill="none" stroke="#ef4444" strokeWidth="1.5" opacity="0.5" strokeLinecap="round" />
                )
              )}
            </>
          )}
        </g>
        
        {/* --- Crown (Odontogram) --- */}
        {/* Center the odontogram in the top part of the viewBox */}
        <g transform="translate(0, 15)">
          {status === 'CROWN' ? (
            <circle cx="50" cy="40" r="30" className="fill-amber-100 dark:fill-amber-900/50 stroke-amber-400 dark:stroke-amber-600 stroke-[3]" />
          ) : (
            <>
              {/* Top Surface */}
              <path 
                onClick={(e) => handleSurfaceClick(e, quadrant, id, topSurface.charAt(0).toUpperCase())} 
                d={topPath} 
                className={cn("stroke-1 cursor-pointer transition-colors", getSurfaceClass(surfaces[topSurface]))} 
              />
              {/* Right Surface */}
              <path 
                onClick={(e) => handleSurfaceClick(e, quadrant, id, rightSurface.charAt(0).toUpperCase())} 
                d={rightPath} 
                className={cn("stroke-1 cursor-pointer transition-colors", getSurfaceClass(surfaces[rightSurface]))} 
              />
              {/* Bottom Surface */}
              <path 
                onClick={(e) => handleSurfaceClick(e, quadrant, id, bottomSurface.charAt(0).toUpperCase())} 
                d={bottomPath} 
                className={cn("stroke-1 cursor-pointer transition-colors", getSurfaceClass(surfaces[bottomSurface]))} 
              />
              {/* Left Surface */}
              <path 
                onClick={(e) => handleSurfaceClick(e, quadrant, id, leftSurface.charAt(0).toUpperCase())} 
                d={leftPath} 
                className={cn("stroke-1 cursor-pointer transition-colors", getSurfaceClass(surfaces[leftSurface]))} 
              />
              {/* Center (Occlusal) */}
              <circle 
                onClick={(e) => handleSurfaceClick(e, quadrant, id, 'O')} 
                cx="50" cy="40" r="14" 
                className={cn("stroke-1 cursor-pointer transition-colors", getOcclusalClass(surfaces.occlusal))} 
              />
            </>
          )}
        </g>

        {/* Recorded Treatment History Ring Indicator */}
        {hasHistory && (
          <circle cx="84" cy="14" r="7" fill="#0d9488" stroke="#ffffff" strokeWidth="2" />
        )}
        
        {/* Extracted Cross Overlay */}
        {status === 'EXTRACTED' && (
          <g transform="translate(20, 35)">
            <line x1="0" y1="0" x2="60" y2="60" stroke="#ef4444" strokeWidth="6" strokeLinecap="round" opacity="0.9" />
            <line x1="60" y1="0" x2="0" y2="60" stroke="#ef4444" strokeWidth="6" strokeLinecap="round" opacity="0.9" />
          </g>
        )}
      </svg>
    );
  };
  
  const renderTooth = (quadrant: string, number: string | number) => {
    const isSelected = selectedTooth?.quadrant === quadrant && selectedTooth?.number === number;
    const toothCode = `${quadrant}${number}`;
    const state = getToothState(quadrant, number);
    const historyCount = toothTreatmentCounts[toothCode] || 0;

    const palmerCornerClass =
      quadrant === 'UR'
        ? 'border-r-2 border-b-2 border-teal-500/60 dark:border-teal-400/60 rounded-br-[3px]'
        : quadrant === 'UL'
          ? 'border-l-2 border-b-2 border-teal-500/60 dark:border-teal-400/60 rounded-bl-[3px]'
          : quadrant === 'LR'
            ? 'border-r-2 border-t-2 border-teal-500/60 dark:border-teal-400/60 rounded-tr-[3px]'
            : 'border-l-2 border-t-2 border-teal-500/60 dark:border-teal-400/60 rounded-tl-[3px]';

    return (
      <button
        key={`${quadrant}-${number}`}
        data-testid={`tooth-btn-${quadrant}-${number}`}
        data-tooth-code={toothCode}
        data-tooth-status={state?.status || 'HEALTHY'}
        data-has-history={historyCount > 0 ? 'true' : 'false'}
        onClick={() => {
          triggerHaptic('light');
          onToothClick?.(quadrant, number);
        }}
        className={cn(
          'w-12 h-[122px] flex flex-col items-center justify-between group transition-all shrink-0 relative',
          isSelected ? 'scale-110 z-10' : 'hover:scale-105 hover:z-10'
        )}
      >
        <div
          className={cn(
            'relative w-full h-[94px] rounded-2xl flex items-center justify-center transition-all p-1',
            isSelected
              ? 'bg-teal-50 dark:bg-teal-900/30 shadow-[0_0_0_2px_rgba(13,148,136,1)]'
              : historyCount > 0
                ? 'bg-teal-50/40 dark:bg-teal-950/30 ring-1 ring-teal-500/30'
                : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
          )}
        >
          {renderToothSVG(quadrant, number, historyCount > 0)}
        </div>
        <span
          className={cn(
            'text-xs font-bold mt-1.5 font-mono px-1.5 py-0.5 leading-none',
            palmerCornerClass,
            isSelected ? 'text-teal-700 dark:text-teal-300 border-teal-600' : 'text-slate-600 dark:text-slate-300'
          )}
        >
          {typeof number === 'number' ? toPersianDigits(number) : number}
        </span>
      </button>
    );
  };

  const renderMobilePalmerQuadrant = (
    quadrant: 'UR' | 'UL' | 'LR' | 'LL',
    items: (string | number)[],
    bracketClass: string,
    titleFa: string
  ) => (
    <div
      data-palmer-quadrant={quadrant}
      className={cn('p-2 bg-slate-50/80 dark:bg-slate-900/60 border-slate-300 dark:border-slate-600', bracketClass)}
    >
      <div className="flex items-center justify-between mb-1.5" dir="rtl">
        <span className="text-[10px] font-black text-slate-600 dark:text-slate-300">{titleFa}</span>
        <span className="text-[9px] font-mono font-bold text-slate-400" dir="ltr">{quadrant}</span>
      </div>
      <div className="grid grid-cols-4 gap-1" dir="ltr">
        {items.map((num) => {
          const isSelected = selectedTooth?.quadrant === quadrant && selectedTooth?.number === num;
          const toothCode = `${quadrant}${num}`;
          const st = getToothState(quadrant, num)?.status || 'HEALTHY';
          const hasHist = (toothTreatmentCounts[toothCode] || 0) > 0;
          const btnBracket =
            quadrant === 'UR'
              ? 'border-r-2 border-b-2'
              : quadrant === 'UL'
                ? 'border-l-2 border-b-2'
                : quadrant === 'LR'
                  ? 'border-r-2 border-t-2'
                  : 'border-l-2 border-t-2';
          return (
            <button
              key={`mob-${quadrant}-${num}`}
              type="button"
              data-testid={`mobile-palmer-btn-${quadrant}-${num}`}
              onClick={() => {
                triggerHaptic('light');
                onToothClick?.(quadrant, num);
              }}
              className={cn(
                'min-h-[40px] rounded-xl font-mono font-black text-xs flex flex-col items-center justify-center transition-all border',
                btnBracket,
                isSelected
                  ? 'bg-teal-600 text-white border-teal-700 shadow-sm'
                  : st === 'DECAYED'
                    ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-300'
                    : st === 'IMPLANT'
                      ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-300'
                      : hasHist
                        ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border-teal-300'
                        : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:border-teal-500'
              )}
            >
              <span>{typeof num === 'number' ? toPersianDigits(num) : num}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="bg-white dark:bg-[#1e293b] p-4 sm:p-6 rounded-3xl shadow-sm ring-1 ring-slate-900/5 dark:ring-slate-100/10 space-y-4" dir="ltr">
      {/* Chart Header & Toggle */}
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div dir="rtl">
          <h3 className="font-black text-slate-900 dark:text-white text-sm sm:text-base">
            چارت تعاملی دندان (سیستم استاندارد پالمر L-شکل)
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            خط افقی و عمودی مرکزی مطابق نمای مستقیم بیمار: بالا راست (┘)، بالا چپ (└)، پایین راست (┐)، پایین چپ (┌)
          </p>
        </div>
        <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => { triggerHaptic('light'); setChartType('PERMANENT'); }}
            className={cn(
              'px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all',
              chartType === 'PERMANENT' ? 'bg-white dark:bg-slate-700 shadow-sm text-teal-600' : 'text-slate-500 hover:text-slate-700'
            )}
            dir="rtl"
          >
            دائمی (Permanent)
          </button>
          <button
            type="button"
            onClick={() => { triggerHaptic('light'); setChartType('PRIMARY'); }}
            className={cn(
              'px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all',
              chartType === 'PRIMARY' ? 'bg-white dark:bg-slate-700 shadow-sm text-teal-600' : 'text-slate-500 hover:text-slate-700'
            )}
            dir="rtl"
          >
            شیری (Primary)
          </button>
        </div>
      </div>

      {/* Live Clinical Arch Status Summary Bar */}
      <div
        data-testid="dental-chart-summary"
        dir="rtl"
        className="px-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-3 text-xs"
      >
        <span className="font-black text-slate-700 dark:text-slate-200">خلاصه وضعیت دندان‌ها:</span>
        <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300 font-bold tabular-nums">
          <span>پوسیدگی/سطح: <strong className="text-rose-600 dark:text-rose-400">{toPersianDigits(archSummary.decayed)}</strong></span>
          <span aria-hidden="true">·</span>
          <span>عصب‌کشی: <strong className="text-amber-600 dark:text-amber-400">{toPersianDigits(archSummary.rct)}</strong></span>
          <span aria-hidden="true">·</span>
          <span>روکش: <strong className="text-orange-600 dark:text-orange-400">{toPersianDigits(archSummary.crown)}</strong></span>
          <span aria-hidden="true">·</span>
          <span>ایمپلنت: <strong className="text-indigo-600 dark:text-indigo-400">{toPersianDigits(archSummary.implant)}</strong></span>
          <span aria-hidden="true">·</span>
          <span>کشیده‌شده: <strong className="text-slate-700 dark:text-slate-200">{toPersianDigits(archSummary.extracted)}</strong></span>
          <span aria-hidden="true">·</span>
          <span>سابقه ثبت‌شده: <strong className="text-teal-600 dark:text-teal-400">{toPersianDigits(archSummary.recordedHistoryCount)}</strong></span>
        </div>
      </div>

      {/* Mobile / Chairside 1-Tap L-Cross Palmer Quick Grid */}
      <div
        data-testid="dental-chart-mobile-palmer"
        className="rounded-2xl border-2 border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-200 dark:bg-slate-700 grid grid-cols-2 gap-[2px]"
      >
        {renderMobilePalmerQuadrant('UR', quadrants.UR, 'border-b border-r', 'بالا راست')}
        {renderMobilePalmerQuadrant('UL', quadrants.UL, 'border-b border-l', 'بالا چپ')}
        {renderMobilePalmerQuadrant('LR', quadrants.LR, 'border-t border-r', 'پایین راست')}
        {renderMobilePalmerQuadrant('LL', quadrants.LL, 'border-t border-l', 'پایین چپ')}
      </div>

      {/* Full Anatomical Odontogram with Central Palmer Cross */}
      <div className="overflow-x-auto pb-4 no-scrollbar">
        <div
          data-testid="dental-chart-palmer-cross"
          className="min-w-[850px] flex flex-col items-center relative"
        >
          {/* Central Vertical Palmer Axis */}
          <div
            aria-hidden="true"
            className="absolute left-1/2 top-0 bottom-0 w-[3px] -translate-x-1/2 bg-teal-600/35 dark:bg-teal-400/35 rounded-full pointer-events-none"
          />

          {/* Upper Jaw */}
          <div className="flex justify-center gap-4 border-b-[3px] border-teal-600/35 dark:border-teal-400/35 pb-8 relative w-full px-8">
            <div className="absolute top-2 left-4 text-[10px] uppercase tracking-widest font-bold text-slate-400">
              Right · UR (┘)
            </div>
            <div className="absolute top-2 right-4 text-[10px] uppercase tracking-widest font-bold text-slate-400">
              Left · UL (└)
            </div>

            <div className="flex gap-1.5 pr-4">
              {quadrants.UR.map(num => renderTooth('UR', num))}
            </div>
            <div className="flex gap-1.5 pl-4">
              {quadrants.UL.map(num => renderTooth('UL', num))}
            </div>
          </div>

          {/* Lower Jaw */}
          <div className="flex justify-center gap-4 pt-8 relative w-full px-8">
            <div className="absolute bottom-2 left-4 text-[10px] uppercase tracking-widest font-bold text-slate-400">
              Right · LR (┐)
            </div>
            <div className="absolute bottom-2 right-4 text-[10px] uppercase tracking-widest font-bold text-slate-400">
              Left · LL (┌)
            </div>

            <div className="flex gap-1.5 pr-4">
              {quadrants.LR.map(num => renderTooth('LR', num))}
            </div>
            <div className="flex gap-1.5 pl-4">
              {quadrants.LL.map(num => renderTooth('LL', num))}
            </div>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 items-center justify-center text-xs font-medium text-slate-500 border-t border-slate-100 dark:border-slate-800 pt-4">
        <div className="flex items-center gap-2" dir="rtl">
          <span className="w-3 h-3 rounded-full bg-[#f8fafc] border border-[#cbd5e1]"></span>
          <span>سطوح سالم</span>
        </div>
        <div className="flex items-center gap-2" dir="rtl">
          <span className="w-3 h-3 rounded-full bg-red-500"></span>
          <span>پوسیدگی (آسیب)</span>
        </div>
        <div className="flex items-center gap-2" dir="rtl">
          <span className="w-3 h-3 rounded-full bg-amber-200 border-2 border-amber-500"></span>
          <span>روکش (Crown)</span>
        </div>
        <div className="flex items-center gap-2" dir="rtl">
          <span className="w-3 h-0.5 bg-amber-500"></span>
          <span>عصب‌کشی (RCT)</span>
        </div>
        <div className="flex items-center gap-2" dir="rtl">
          <span className="w-3 h-3 rounded-sm bg-slate-400"></span>
          <span>ایمپلنت</span>
        </div>
        <div className="flex items-center gap-2" dir="rtl">
          <span className="text-red-500 font-bold text-lg leading-none">×</span>
          <span>کشیده‌شده</span>
        </div>
      </div>
    </div>
  );
}
