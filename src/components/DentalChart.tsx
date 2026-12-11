import React, { useEffect, useId, useMemo, useState } from 'react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { parsePalmerTooth, PalmerQuadrant } from '../utils/palmer';
import {
  ImplantLifecycle,
  LabOrder,
  ToothState,
  TreatmentPlanItem,
  TreatmentRecord,
} from '../types';
import { getUpperCanonicalGeometry } from './dental/toothAnatomy';
import { ClinicalLegendToolbar } from './dental/ClinicalLegendToolbar';
import { Layers, Sparkles } from 'lucide-react';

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

const IMPLANT_STAGE_FA: Record<string, string> = {
  SURGERY: 'جراحی فیکسچر',
  HEALING: 'دوره هیلینگ',
  IMPRESSION: 'قالب‌گیری',
  ABUTMENT: 'نصب اباتمنت',
  CROWN: 'روکش ایمپلنت',
  COMPLETED: 'تحویل نهایی',
};

const LAB_STATUS_FA: Record<string, string> = {
  SENT: 'ارسال به لابراتوار',
  DELAYED: 'تأخیر لابراتوار',
  RECEIVED: 'دریافت از لابراتوار',
  QC: 'کنترل کیفی',
  REWORK: 'ارسال مجدد اصلاح',
  DELIVERED: 'تحویل‌شده',
};

export interface DentalChartProps {
  onToothClick?: (quadrant: string, number: string | number, surface?: string) => void;
  selectedTooth?: { quadrant: string; number: string | number } | null;
  toothStates?: ToothState[];
  toothTreatmentCounts?: Record<string, number>;
  treatmentRecords?: TreatmentRecord[];
  treatmentPlans?: TreatmentPlanItem[];
  implantCases?: ImplantLifecycle[];
  labOrders?: LabOrder[];
  isPediatric?: boolean;
  compact?: boolean;
  readOnlySurfaces?: boolean;
}

interface SynthesizedToothVisual {
  toothCode: string;
  persianName: string;
  effectiveStatus: ToothState['status'];
  hasCaries: boolean;
  hasRestoration: boolean;
  hasRCT: boolean;
  hasCrown: boolean;
  hasImplant: boolean;
  implantStage: ImplantLifecycle['stage'] | null;
  implantBrand: string | null;
  hasActivePlan: boolean;
  hasActiveLab: boolean;
  isExtracted: boolean;
  surfaces: ToothState['surfaces'];
  historyCount: number;
  records: TreatmentRecord[];
  plans: TreatmentPlanItem[];
  implants: ImplantLifecycle[];
  labs: LabOrder[];
}

export function DentalChart({
  onToothClick,
  selectedTooth,
  toothStates = [],
  toothTreatmentCounts = {},
  treatmentRecords = [],
  treatmentPlans = [],
  implantCases = [],
  labOrders = [],
  isPediatric = false,
  compact = false,
  readOnlySurfaces = false,
}: DentalChartProps) {
  const uid = useId().replace(/:/g, '');
  const [chartType, setChartType] = useState<'PERMANENT' | 'PRIMARY'>(() =>
    isPediatric ? 'PRIMARY' : 'PERMANENT'
  );
  const [hoveredToothCode, setHoveredToothCode] = useState<string | null>(null);
  const [showReferenceImage, setShowReferenceImage] = useState(false);

  useEffect(() => {
    setChartType(isPediatric ? 'PRIMARY' : 'PERMANENT');
  }, [isPediatric]);

  const quadrants = chartType === 'PERMANENT' ? PERMANENT : PRIMARY;

  // Index records by canonical Palmer code (e.g. 'UR6', 'LLD')
  const clinicalIndex = useMemo(() => {
    const stateMap = new Map<string, ToothState>();
    for (const ts of toothStates) {
      const parsed = parsePalmerTooth(ts.toothNumber);
      stateMap.set(parsed ? parsed.canonical : ts.toothNumber, ts);
    }

    const trMap = new Map<string, TreatmentRecord[]>();
    for (const tr of treatmentRecords) {
      const parsed = parsePalmerTooth(tr.toothNumber);
      if (!parsed) continue;
      const arr = trMap.get(parsed.canonical) || [];
      arr.push(tr);
      trMap.set(parsed.canonical, arr);
    }

    const planMap = new Map<string, TreatmentPlanItem[]>();
    for (const pl of treatmentPlans) {
      if (pl.status === 'COMPLETED') continue;
      const parsed = parsePalmerTooth(pl.toothNumber);
      if (!parsed) continue;
      const arr = planMap.get(parsed.canonical) || [];
      arr.push(pl);
      planMap.set(parsed.canonical, arr);
    }

    const implantMap = new Map<string, ImplantLifecycle[]>();
    for (const imp of implantCases) {
      const parsed = parsePalmerTooth(imp.toothNumber);
      if (!parsed) continue;
      const arr = implantMap.get(parsed.canonical) || [];
      arr.push(imp);
      implantMap.set(parsed.canonical, arr);
    }

    const labMap = new Map<string, LabOrder[]>();
    for (const lo of labOrders) {
      const parsed = parsePalmerTooth(lo.toothNumber);
      if (!parsed) continue;
      const arr = labMap.get(parsed.canonical) || [];
      arr.push(lo);
      labMap.set(parsed.canonical, arr);
    }

    return { stateMap, trMap, planMap, implantMap, labMap };
  }, [toothStates, treatmentRecords, treatmentPlans, implantCases, labOrders]);

  const getToothVisual = (quadrant: string, id: string | number): SynthesizedToothVisual => {
    const toothCode = `${quadrant}${id}`;
    const state = clinicalIndex.stateMap.get(toothCode);
    const records = clinicalIndex.trMap.get(toothCode) || [];
    const plans = clinicalIndex.planMap.get(toothCode) || [];
    const implants = clinicalIndex.implantMap.get(toothCode) || [];
    const labs = clinicalIndex.labMap.get(toothCode) || [];
    const anatomy = getUpperCanonicalGeometry(quadrant, id);

    const surfaces = state?.surfaces || {
      mesial: false,
      distal: false,
      occlusal: false,
      buccal: false,
      lingual: false,
    };
    const hasSurfaceMark =
      surfaces.mesial || surfaces.distal || surfaces.occlusal || surfaces.buccal || surfaces.lingual;

    const latestImplant = implants[0] || null;
    const hasImplantRecord = records.some(
      (r) => r.category === 'IMPLANT' || /ایمپلنت|فیکسچر|implant/i.test(r.title)
    );
    const hasImplant = Boolean(
      state?.status === 'IMPLANT' || latestImplant || hasImplantRecord
    );

    const hasRCT = Boolean(
      state?.status === 'ROOT_CANAL' ||
        records.some((r) => r.category === 'ENDO' || /عصب|ریشه|اندو|rct/i.test(r.title))
    );

    const hasCrown = Boolean(
      state?.status === 'CROWN' ||
        records.some(
          (r) =>
            r.category === 'PROSTHESIS' ||
            /روکش|زیرکونیا|پروتز|ونیر|لمینت|crown|veneer/i.test(r.title)
        ) ||
        latestImplant?.stage === 'CROWN' ||
        latestImplant?.stage === 'COMPLETED'
    );

    const hasRestoration = Boolean(
      records.some(
        (r) =>
          r.category === 'RESTORATION' ||
          /ترمیم|کامپوزیت|آمالگام|پرکردن|filling|restoration/i.test(r.title)
      )
    );

    const isExtractedByRecord = records.some(
      (r) => r.category === 'SURGERY' && /کشید|جراحی خارج|extraction/i.test(r.title)
    );
    const isExtracted = Boolean(
      !hasImplant &&
        (state?.status === 'EXTRACTED' || state?.status === 'MISSING' || isExtractedByRecord)
    );

    const hasCaries = Boolean(
      !isExtracted && !hasImplant && (state?.status === 'DECAYED' || (hasSurfaceMark && !hasRestoration))
    );

    const hasActivePlan = plans.length > 0;
    const hasActiveLab = labs.some((l) => l.status !== 'DELIVERED');

    const effectiveStatus: ToothState['status'] = hasImplant
      ? 'IMPLANT'
      : isExtracted
        ? state?.status === 'MISSING'
          ? 'MISSING'
          : 'EXTRACTED'
        : hasCrown
          ? 'CROWN'
          : hasRCT
            ? 'ROOT_CANAL'
            : hasCaries
              ? 'DECAYED'
              : state?.status || 'HEALTHY';

    const historyCount = Math.max(
      toothTreatmentCounts[toothCode] || 0,
      records.length + implants.length
    );

    return {
      toothCode,
      persianName: anatomy.persianName,
      effectiveStatus,
      hasCaries,
      hasRestoration,
      hasRCT,
      hasCrown,
      hasImplant,
      implantStage: latestImplant?.stage || (hasImplant ? 'CROWN' : null),
      implantBrand: latestImplant?.brand || null,
      hasActivePlan,
      hasActiveLab,
      isExtracted,
      surfaces,
      historyCount,
      records,
      plans,
      implants,
      labs,
    };
  };

  const allCurrentCodes = useMemo(() => {
    return (['UR', 'UL', 'LR', 'LL'] as const).flatMap((q) =>
      quadrants[q].map((num) => ({ q, num, visual: getToothVisual(q, num) }))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quadrants, clinicalIndex, toothTreatmentCounts]);

  const archSummary = useMemo(() => {
    let decayed = 0;
    let rct = 0;
    let crown = 0;
    let implant = 0;
    let extracted = 0;
    let planned = 0;
    let recordedHistoryCount = Object.values(toothTreatmentCounts).reduce((a, b) => a + b, 0);

    const seenCodes = new Set<string>();
    for (const { visual } of allCurrentCodes) {
      seenCodes.add(visual.toothCode);
      if (visual.hasCaries) decayed += 1;
      if (visual.hasRCT) rct += 1;
      if (visual.hasCrown) crown += 1;
      if (visual.hasImplant) implant += 1;
      if (visual.isExtracted) extracted += 1;
      if (visual.hasActivePlan) planned += 1;
    }
    // Include any toothStates on permanent teeth even if currently viewing primary (or vice versa)
    for (const ts of toothStates) {
      if (seenCodes.has(ts.toothNumber)) continue;
      if (ts.status === 'DECAYED') decayed += 1;
      if (ts.status === 'ROOT_CANAL') rct += 1;
      if (ts.status === 'CROWN') crown += 1;
      if (ts.status === 'IMPLANT') implant += 1;
      if (ts.status === 'EXTRACTED' || ts.status === 'MISSING') extracted += 1;
    }

    if (recordedHistoryCount === 0 && treatmentRecords.length > 0) {
      recordedHistoryCount = treatmentRecords.length;
    }

    return { decayed, rct, crown, implant, extracted, planned, recordedHistoryCount };
  }, [allCurrentCodes, toothStates, toothTreatmentCounts, treatmentRecords.length]);

  const handleSurfaceClick = (
    e: React.MouseEvent,
    quadrant: string,
    number: string | number,
    surface: string
  ) => {
    if (readOnlySurfaces) return;
    e.stopPropagation();
    triggerHaptic('light');
    onToothClick?.(quadrant, number, surface);
  };

  const activeInspectCode =
    hoveredToothCode ||
    (selectedTooth ? `${selectedTooth.quadrant}${selectedTooth.number}` : null);

  const activeInspectVisual = useMemo(() => {
    if (!activeInspectCode) return null;
    const parsed = parsePalmerTooth(activeInspectCode);
    if (!parsed) return null;
    return getToothVisual(parsed.quadrant, parsed.tooth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeInspectCode, clinicalIndex, toothTreatmentCounts]);

  const renderAnatomicalToothSVG = (
    quadrant: string,
    id: string | number,
    visual: SynthesizedToothVisual
  ) => {
    const isUpper = quadrant.startsWith('U');
    const isRight = quadrant.endsWith('R');
    const geom = getUpperCanonicalGeometry(quadrant, id);

    const rootGradId = `md-root-${uid}`;
    const crownGradId = `md-crown-${uid}`;
    const crownCeramicId = `md-ceramic-${uid}`;
    const tiGradId = `md-ti-${uid}`;
    const tiDarkGradId = `md-ti-dark-${uid}`;

    // Mirror horizontally for right vs left symmetry, and vertically around y=68 for lower jaw
    const archTransform = [
      !isUpper ? 'translate(0, 136) scale(1, -1)' : '',
      !isRight ? 'translate(100, 0) scale(-1, 1)' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const isGhostExtracted = visual.isExtracted;

    // Implant prosthetic crown condition
    const showImplantCrown =
      visual.hasImplant &&
      (!visual.implantStage ||
        visual.implantStage === 'CROWN' ||
        visual.implantStage === 'COMPLETED');
    const showImplantAbutment =
      visual.hasImplant &&
      (visual.implantStage === 'ABUTMENT' || visual.implantStage === 'IMPRESSION');
    const showImplantHealingCap =
      visual.hasImplant &&
      (visual.implantStage === 'SURGERY' || visual.implantStage === 'HEALING');

    return (
      <svg
        viewBox="0 0 100 136"
        className={cn(
          'w-full h-full overflow-visible transition-all duration-300',
          isGhostExtracted ? 'opacity-35 grayscale' : 'opacity-100 drop-shadow-xs'
        )}
      >
        <defs>
          <linearGradient id={rootGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#efe8d8" />
            <stop offset="55%" stopColor="#e4dac3" />
            <stop offset="100%" stopColor="#cfc1a3" />
          </linearGradient>
          <linearGradient id={crownGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="60%" stopColor="#f6f7f9" />
            <stop offset="100%" stopColor="#dfe5ee" />
          </linearGradient>
          <linearGradient id={crownCeramicId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef3c7" />
            <stop offset="50%" stopColor="#fde68a" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
          <linearGradient id={tiGradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="28%" stopColor="#cbd5e1" />
            <stop offset="52%" stopColor="#f8fafc" />
            <stop offset="76%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
          <linearGradient id={tiDarkGradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#1e293b" />
            <stop offset="50%" stopColor="#64748b" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
        </defs>

        <g transform={archTransform}>
          {visual.hasImplant ? (
            /* === REALISTIC HELICAL TITANIUM SCREW IMPLANT === */
            <g
              data-testid={`tooth-implant-fixture-${quadrant}-${id}`}
              data-implant-stage={visual.implantStage || 'CROWN'}
            >
              {/* Soft bone/alveolar housing halo */}
              <path
                d="M 33,69 L 36,16 C 37,10 63,10 64,16 L 67,69 Z"
                fill="#0ea5e9"
                opacity="0.08"
              />
              {/* Apical rounded implant core */}
              <path
                d="M 41,66 L 41,22 C 41,14 45,9 50,9 C 55,9 59,14 59,22 L 59,66 Z"
                fill={`url(#${tiGradId})`}
                stroke="#334155"
                strokeWidth="1.2"
              />
              {/* Precision helical titanium screw threads */}
              {[18, 25, 32, 39, 46, 53, 60].map((ty, idx) => (
                <g key={idx}>
                  <path
                    d={`M 38,${ty + 2} L 62,${ty - 1.5} L 62,${ty + 1.5} L 38,${ty + 5} Z`}
                    fill={`url(#${tiGradId})`}
                    stroke="#1e293b"
                    strokeWidth="0.9"
                    strokeLinejoin="round"
                  />
                </g>
              ))}
              {/* Platform collar / prosthetic neck */}
              <rect
                x="38"
                y="65"
                width="24"
                height="6.5"
                rx="2"
                fill={`url(#${tiDarkGradId})`}
                stroke="#0f172a"
                strokeWidth="1"
              />

              {/* Stage-dependent prosthetic superstructure */}
              {showImplantHealingCap && (
                <path
                  d="M 40,71.5 L 60,71.5 L 58,82 C 54,85 46,85 42,82 Z"
                  fill={`url(#${tiGradId})`}
                  stroke="#334155"
                  strokeWidth="1.3"
                />
              )}

              {showImplantAbutment && (
                <g>
                  <path
                    d="M 41,71.5 L 59,71.5 L 56,96 L 44,96 Z"
                    fill={`url(#${tiGradId})`}
                    stroke="#1e293b"
                    strokeWidth="1.3"
                  />
                  <ellipse cx="50" cy="96" rx="6" ry="2" fill="#94a3b8" stroke="#1e293b" strokeWidth="1" />
                </g>
              )}

              {showImplantCrown && (
                <g>
                  {/* Internal titanium abutment silhouette under porcelain crown */}
                  <path
                    d="M 43,71 L 57,71 L 54,88 L 46,88 Z"
                    fill="#64748b"
                    opacity="0.45"
                  />
                  {/* Realistic Implant Crown */}
                  <path
                    d={geom.crownPath}
                    fill={`url(#${crownGradId})`}
                    stroke="#0284c7"
                    strokeWidth="2.2"
                  />
                  {/* Subtle porcelain sheen highlight */}
                  <path
                    d={geom.pulpChamberPath}
                    fill="#38bdf8"
                    opacity="0.22"
                  />
                </g>
              )}
            </g>
          ) : (
            /* === NATURAL ANATOMICAL TOOTH === */
            <g>
              {/* Anatomical Root(s) */}
              <path
                d={geom.rootPath}
                fill={`url(#${rootGradId})`}
                stroke="#94a3b8"
                strokeWidth="1.3"
                strokeLinejoin="round"
              />

              {/* Root Canal / Endodontic Fill Lines */}
              {visual.hasRCT ? (
                <g>
                  <path
                    d={geom.pulpChamberPath}
                    fill="#f97316"
                    stroke="#ea580c"
                    strokeWidth="1"
                  />
                  {geom.canalPaths.map((cp, idx) => (
                    <path
                      key={idx}
                      d={cp}
                      fill="none"
                      stroke="#f97316"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                  ))}
                </g>
              ) : (
                <g opacity="0.25">
                  {geom.canalPaths.map((cp, idx) => (
                    <path
                      key={idx}
                      d={cp}
                      fill="none"
                      stroke="#94a3b8"
                      strokeWidth="1.1"
                      strokeLinecap="round"
                    />
                  ))}
                </g>
              )}

              {/* Anatomical Enamel Crown */}
              <path
                d={geom.crownPath}
                fill={visual.hasCrown ? `url(#${crownCeramicId})` : `url(#${crownGradId})`}
                stroke={
                  visual.hasCrown
                    ? '#d97706'
                    : visual.hasActivePlan
                      ? '#0284c7'
                      : visual.hasRestoration
                        ? '#0d9488'
                        : '#64748b'
                }
                strokeWidth={visual.hasCrown || visual.hasActivePlan ? '2.2' : '1.5'}
                strokeDasharray={visual.hasActivePlan && !visual.hasCrown ? '4 2.5' : undefined}
                strokeLinejoin="round"
              />

              {/* Cervical Enamel Collar Shadow */}
              <path
                d={`M ${50 - geom.crownWidth * 0.42},71 Q 50,75 ${50 + geom.crownWidth * 0.42},71`}
                fill="none"
                stroke={visual.hasCrown ? '#b45309' : '#cbd5e1'}
                strokeWidth="1.2"
                opacity="0.7"
              />

              {/* Completed Restoration Inlay Highlight on Crown */}
              {visual.hasRestoration && !visual.hasCrown && (
                <ellipse
                  cx="50"
                  cy={geom.crownCenterY}
                  rx={Math.max(6, geom.crownWidth * 0.22)}
                  ry="8"
                  fill="#0d9488"
                  opacity="0.78"
                  stroke="#ffffff"
                  strokeWidth="1"
                />
              )}

              {/* Active Caries Lesion Marker on Crown */}
              {visual.hasCaries && (
                <circle
                  cx="50"
                  cy={geom.crownCenterY}
                  r={Math.max(5.5, geom.crownWidth * 0.18)}
                  fill="#ef4444"
                  opacity="0.88"
                  stroke="#991b1b"
                  strokeWidth="1"
                />
              )}
            </g>
          )}
        </g>

        {/* Extracted Cross Overlay */}
        {isGhostExtracted && (
          <g>
            <line
              x1="22"
              y1="26"
              x2="78"
              y2="112"
              stroke="#ef4444"
              strokeWidth="6.5"
              strokeLinecap="round"
            />
            <line
              x1="78"
              y1="26"
              x2="22"
              y2="112"
              stroke="#ef4444"
              strokeWidth="6.5"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* Top-corner Status Indicators (pure SVG dots — zero text nodes inside button!) */}
        {visual.hasActivePlan && (
          <circle cx="15" cy="14" r="5.5" fill="#0284c7" stroke="#ffffff" strokeWidth="1.8" />
        )}
        {visual.hasActiveLab && (
          <circle cx="85" cy="30" r="5" fill="#9333ea" stroke="#ffffff" strokeWidth="1.6" />
        )}
        {visual.historyCount > 0 && (
          <circle cx="85" cy="14" r="6" fill="#0d9488" stroke="#ffffff" strokeWidth="1.8" />
        )}
      </svg>
    );
  };

  const renderOcclusalRosette = (
    quadrant: string,
    id: string | number,
    visual: SynthesizedToothVisual
  ) => {
    const isUpper = quadrant.startsWith('U');
    const isRight = quadrant.endsWith('R');
    const { surfaces, hasCaries, hasRestoration, hasActivePlan, hasCrown, isExtracted } = visual;

    const topSurface = isUpper ? 'buccal' : 'lingual';
    const bottomSurface = isUpper ? 'lingual' : 'buccal';
    const rightSurface = isRight ? 'mesial' : 'distal';
    const leftSurface = isRight ? 'distal' : 'mesial';

    const topPath = 'M 40,30 L 29,19 A 30 30 0 0 1 71,19 L 60,30 A 14 14 0 0 0 40,30 Z';
    const rightPath = 'M 60,30 L 71,19 A 30 30 0 0 1 71,61 L 60,50 A 14 14 0 0 0 60,30 Z';
    const bottomPath = 'M 60,50 L 71,61 A 30 30 0 0 1 29,61 L 40,50 A 14 14 0 0 0 60,50 Z';
    const leftPath = 'M 40,50 L 29,61 A 30 30 0 0 1 29,19 L 40,30 A 14 14 0 0 0 40,50 Z';

    const surfaceColorClass = (marked: boolean, isCenter = false) => {
      if (marked) {
        if (hasRestoration && !hasCaries) {
          return 'fill-teal-500 dark:fill-teal-400 stroke-teal-700 dark:stroke-teal-200';
        }
        return 'fill-rose-500 dark:fill-rose-500 stroke-rose-700 dark:stroke-rose-300';
      }
      if (hasCrown) {
        return 'fill-amber-100/90 dark:fill-amber-900/40 stroke-amber-400/80 dark:stroke-amber-600/80';
      }
      if (hasActivePlan) {
        return 'fill-sky-50 dark:fill-sky-950/40 stroke-sky-400/80 dark:stroke-sky-500/80';
      }
      return isCenter
        ? 'fill-slate-100 dark:fill-slate-700/80 stroke-slate-300 dark:stroke-slate-500 hover:fill-teal-100'
        : 'fill-white dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-600 hover:fill-teal-50';
    };

    const centerMarked = Boolean(surfaces.occlusal || (hasRestoration && !hasCaries && !hasCrown));

    return (
      <svg
        viewBox="14 4 72 72"
        className={cn(
          compact ? 'w-7 h-7' : 'w-8 h-8',
          'shrink-0 transition-opacity',
          isExtracted ? 'opacity-25 grayscale' : 'opacity-100'
        )}
      >
        <path
          onClick={(e) => handleSurfaceClick(e, quadrant, id, topSurface.charAt(0).toUpperCase())}
          d={topPath}
          className={cn('stroke-[1.6] cursor-pointer transition-colors', surfaceColorClass(surfaces[topSurface]))}
        />
        <path
          onClick={(e) => handleSurfaceClick(e, quadrant, id, rightSurface.charAt(0).toUpperCase())}
          d={rightPath}
          className={cn('stroke-[1.6] cursor-pointer transition-colors', surfaceColorClass(surfaces[rightSurface]))}
        />
        <path
          onClick={(e) => handleSurfaceClick(e, quadrant, id, bottomSurface.charAt(0).toUpperCase())}
          d={bottomPath}
          className={cn('stroke-[1.6] cursor-pointer transition-colors', surfaceColorClass(surfaces[bottomSurface]))}
        />
        <path
          onClick={(e) => handleSurfaceClick(e, quadrant, id, leftSurface.charAt(0).toUpperCase())}
          d={leftPath}
          className={cn('stroke-[1.6] cursor-pointer transition-colors', surfaceColorClass(surfaces[leftSurface]))}
        />
        <circle
          onClick={(e) => handleSurfaceClick(e, quadrant, id, 'O')}
          cx="50"
          cy="40"
          r="13.5"
          className={cn('stroke-[1.6] cursor-pointer transition-colors', surfaceColorClass(centerMarked, true))}
        />
      </svg>
    );
  };

  const renderTooth = (quadrant: PalmerQuadrant, number: string | number) => {
    const isSelected =
      selectedTooth?.quadrant === quadrant && String(selectedTooth?.number) === String(number);
    const isUpper = quadrant.startsWith('U');
    const visual = getToothVisual(quadrant, number);

    const palmerCornerClass =
      quadrant === 'UR'
        ? 'border-r-2 border-b-2 border-teal-500/65 dark:border-teal-400/65 rounded-br-[3px]'
        : quadrant === 'UL'
          ? 'border-l-2 border-b-2 border-teal-500/65 dark:border-teal-400/65 rounded-bl-[3px]'
          : quadrant === 'LR'
            ? 'border-r-2 border-t-2 border-teal-500/65 dark:border-teal-400/65 rounded-tr-[3px]'
            : 'border-l-2 border-t-2 border-teal-500/65 dark:border-teal-400/65 rounded-tl-[3px]';

    const toothSVGEl = (
      <div
        className={cn(
          'relative w-full rounded-2xl flex items-center justify-center transition-all px-0.5 py-0.5',
          compact ? 'h-[72px]' : 'h-[86px]',
          isSelected
            ? 'bg-teal-50 dark:bg-teal-900/35 shadow-[0_0_0_2px_rgba(13,148,136,1)]'
            : visual.hasImplant
              ? 'bg-sky-50/50 dark:bg-sky-950/25 ring-1 ring-sky-400/40'
              : visual.hasActivePlan
                ? 'bg-sky-50/35 dark:bg-sky-950/20 ring-1 ring-dashed ring-sky-400/50'
                : visual.historyCount > 0
                  ? 'bg-teal-50/40 dark:bg-teal-950/25 ring-1 ring-teal-500/30'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
        )}
      >
        {renderAnatomicalToothSVG(quadrant, number, visual)}
      </div>
    );

    const rosetteEl = renderOcclusalRosette(quadrant, number, visual);

    const numberBadgeEl = (
      <span
        className={cn(
          'text-[11px] font-black font-mono px-1.5 py-0.5 leading-none',
          palmerCornerClass,
          isSelected
            ? 'text-teal-700 dark:text-teal-300 border-teal-600'
            : visual.hasImplant
              ? 'text-sky-700 dark:text-sky-300'
              : 'text-slate-600 dark:text-slate-300'
        )}
      >
        {typeof number === 'number' ? toPersianDigits(number) : number}
      </span>
    );

    return (
      <button
        key={`${quadrant}-${number}`}
        type="button"
        data-testid={`tooth-btn-${quadrant}-${number}`}
        data-tooth-code={visual.toothCode}
        data-tooth-status={visual.effectiveStatus}
        data-has-history={visual.historyCount > 0 ? 'true' : 'false'}
        data-has-implant={visual.hasImplant ? 'true' : 'false'}
        data-has-plan={visual.hasActivePlan ? 'true' : 'false'}
        onMouseEnter={() => setHoveredToothCode(visual.toothCode)}
        onMouseLeave={() => setHoveredToothCode(null)}
        onClick={() => {
          triggerHaptic('light');
          onToothClick?.(quadrant, number);
        }}
        className={cn(
          compact ? 'w-11 h-[132px]' : 'w-12 h-[152px]',
          'flex flex-col items-center justify-between group transition-all shrink-0 relative py-0.5',
          isSelected ? 'scale-105 z-10' : 'hover:scale-105 hover:z-10'
        )}
      >
        {isUpper ? (
          <>
            {toothSVGEl}
            {rosetteEl}
            {numberBadgeEl}
          </>
        ) : (
          <>
            {numberBadgeEl}
            {rosetteEl}
            {toothSVGEl}
          </>
        )}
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
      className={cn(
        'p-2 bg-slate-50/80 dark:bg-slate-900/60 border-slate-300 dark:border-slate-600',
        bracketClass
      )}
    >
      <div className="flex items-center justify-between mb-1.5" dir="rtl">
        <span className="text-[10px] font-black text-slate-600 dark:text-slate-300">{titleFa}</span>
        <span className="text-[9px] font-mono font-bold text-slate-400" dir="ltr">
          {quadrant}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1" dir="ltr">
        {items.map((num) => {
          const isSelected =
            selectedTooth?.quadrant === quadrant && String(selectedTooth?.number) === String(num);
          const visual = getToothVisual(quadrant, num);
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
                'relative min-h-[40px] rounded-xl font-mono font-black text-xs flex flex-col items-center justify-center transition-all border',
                btnBracket,
                isSelected
                  ? 'bg-teal-600 text-white border-teal-700 shadow-sm'
                  : visual.hasImplant
                    ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-300'
                    : visual.hasCaries
                      ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-300'
                      : visual.hasCrown
                        ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300'
                        : visual.hasRCT
                          ? 'bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border-orange-300'
                          : visual.historyCount > 0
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
    <div
      data-testid="dental-chart-root"
      className={cn(
        'bg-white dark:bg-[#0f172a] rounded-3xl shadow-sm ring-1 ring-slate-900/5 dark:ring-slate-100/10 space-y-4',
        compact ? 'p-3 sm:p-4' : 'p-4 sm:p-6'
      )}
      dir="ltr"
    >
      {/* Chart Header & Permanent/Primary Toggle */}
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div dir="rtl">
          <h3 className="font-black text-slate-900 dark:text-white text-sm sm:text-base flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>چارت آناتومیک پالمر دندان (L-شکل واقعی)</span>
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            نمای مستقیم ریشه، تاج و سطوح ۵گانه (M/D/O/B/L) · تمام درمان‌ها، ایمپلنت، لابراتوار و طرح درمان‌ها در یک نگاه
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setShowReferenceImage((v) => !v);
            }}
            className={cn(
              'px-3 py-1.5 text-xs font-bold rounded-xl transition-all border',
              showReferenceImage
                ? 'bg-purple-600 text-white border-purple-700 shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            )}
          >
            {showReferenceImage ? 'نمای پالمر تعاملی' : 'تصویر مرجع اودونتگرام'}
          </button>
          <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setChartType('PERMANENT');
              }}
              className={cn(
                'px-3 py-1.5 text-xs font-bold rounded-lg transition-all',
                chartType === 'PERMANENT'
                  ? 'bg-white dark:bg-slate-700 shadow-sm text-teal-600 dark:text-teal-300'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
              )}
              dir="rtl"
            >
              دائمی (Permanent)
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setChartType('PRIMARY');
              }}
              className={cn(
                'px-3 py-1.5 text-xs font-bold rounded-lg transition-all',
                chartType === 'PRIMARY'
                  ? 'bg-white dark:bg-slate-700 shadow-sm text-teal-600 dark:text-teal-300'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
              )}
              dir="rtl"
            >
              شیری (Primary)
            </button>
          </div>
        </div>
      </div>

      {/* Live Clinical Arch Status Summary Bar */}
      <div
        data-testid="dental-chart-summary"
        dir="rtl"
        className="px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2.5 text-xs"
      >
        <span className="font-black text-slate-700 dark:text-slate-200">خلاصه وضعیت دندان‌ها:</span>
        <div className="flex flex-wrap items-center gap-2.5 text-slate-600 dark:text-slate-300 font-bold tabular-nums">
          <span>
            پوسیدگی/سطح: <strong className="text-rose-600 dark:text-rose-400">{toPersianDigits(archSummary.decayed)}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            عصب‌کشی: <strong className="text-orange-600 dark:text-orange-400">{toPersianDigits(archSummary.rct)}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            روکش: <strong className="text-amber-600 dark:text-amber-400">{toPersianDigits(archSummary.crown)}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            ایمپلنت: <strong className="text-sky-600 dark:text-sky-400">{toPersianDigits(archSummary.implant)}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            کشیده‌شده: <strong className="text-slate-700 dark:text-slate-200">{toPersianDigits(archSummary.extracted)}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            سابقه ثبت‌شده: <strong className="text-teal-600 dark:text-teal-400">{toPersianDigits(archSummary.recordedHistoryCount)}</strong>
          </span>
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

      {/* Full Anatomical Odontogram with Central Palmer Cross or Reference Image */}
      <div className="overflow-x-auto pb-2 no-scrollbar">
        {showReferenceImage ? (
          <div className="rounded-3xl bg-[#0b1329] p-4 border border-[#1e293b] shadow-2xl flex flex-col items-center space-y-3">
            <div className="flex items-center justify-between w-full text-xs text-purple-300 font-bold px-2">
              <span>تصویر مرجع دقیق اودونتگرام (Dentacli Reference View)</span>
              <span className="text-[10px] text-slate-400">برای مشاهده نمای تعاملی دکمه بالا را بزنید</span>
            </div>
            <img
              src="/assets/aistudio/Screenshot_20261210_215436_ChatGPT_8a8ad99c.jpg"
              alt="Professional Odontogram Reference"
              className="w-full max-w-5xl rounded-2xl border border-slate-700 shadow-xl object-contain max-h-[550px]"
            />
          </div>
        ) : (
          <div
            data-testid="dental-chart-palmer-cross"
            className="min-w-[850px] flex flex-col items-center relative rounded-3xl bg-[#0b1329] py-5 px-3 border border-[#1e293b] shadow-2xl"
          >
            {/* Central Vertical Palmer Axis */}
            <div
              aria-hidden="true"
              className="absolute left-1/2 top-2 bottom-2 w-[3px] -translate-x-1/2 bg-teal-600/35 dark:bg-teal-400/35 rounded-full pointer-events-none"
            />

            {/* Upper Jaw */}
            <div className="flex justify-center gap-4 border-b-[3px] border-teal-600/35 dark:border-teal-400/35 pb-5 relative w-full px-6">
              <div className="absolute top-0 left-3 text-[10px] uppercase tracking-widest font-bold text-slate-400">
                Right · UR (┘)
              </div>
              <div className="absolute top-0 right-3 text-[10px] uppercase tracking-widest font-bold text-slate-400">
                Left · UL (└)
              </div>

              <div className="flex gap-1 pr-3 pt-4">
                {quadrants.UR.map((num) => renderTooth('UR', num))}
              </div>
              <div className="flex gap-1 pl-3 pt-4">
                {quadrants.UL.map((num) => renderTooth('UL', num))}
              </div>
            </div>

            {/* Lower Jaw */}
            <div className="flex justify-center gap-4 pt-5 relative w-full px-6">
              <div className="absolute bottom-0 left-3 text-[10px] uppercase tracking-widest font-bold text-slate-400">
                Right · LR (┐)
              </div>
              <div className="absolute bottom-0 right-3 text-[10px] uppercase tracking-widest font-bold text-slate-400">
                Left · LL (┌)
              </div>

              <div className="flex gap-1 pr-3 pb-4">
                {quadrants.LR.map((num) => renderTooth('LR', num))}
              </div>
              <div className="flex gap-1 pl-3 pb-4">
                {quadrants.LL.map((num) => renderTooth('LL', num))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live Hovered / Selected Tooth Inspector Bar */}
      {activeInspectVisual && (
        <div
          data-testid="dental-chart-active-tooth-inspector"
          dir="rtl"
          className="px-3.5 py-2.5 rounded-2xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-800/60 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded-lg bg-teal-600 text-white font-mono font-black">
              {activeInspectVisual.toothCode}
            </span>
            <span className="font-black text-slate-900 dark:text-white">
              {activeInspectVisual.persianName}
            </span>
            {activeInspectVisual.hasImplant && (
              <span className="px-2 py-0.5 rounded-lg bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200 font-bold text-[11px]">
                ایمپلنت {activeInspectVisual.implantBrand || ''} (
                {IMPLANT_STAGE_FA[activeInspectVisual.implantStage || 'CROWN'] || 'کاشت فیکسچر'})
              </span>
            )}
            {activeInspectVisual.hasRCT && (
              <span className="px-2 py-0.5 rounded-lg bg-orange-100 dark:bg-orange-900/40 text-orange-800 dark:text-orange-200 font-bold text-[11px]">
                درمان ریشه (RCT)
              </span>
            )}
            {activeInspectVisual.hasCrown && (
              <span className="px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-bold text-[11px]">
                روکش / پروتز
              </span>
            )}
            {activeInspectVisual.hasActiveLab && (
              <span className="px-2 py-0.5 rounded-lg bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-200 font-bold text-[11px]">
                لابراتوار: {LAB_STATUS_FA[activeInspectVisual.labs[0]?.status] || 'در جریان'}
              </span>
            )}
            {activeInspectVisual.hasActivePlan && (
              <span className="px-2 py-0.5 rounded-lg bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200 font-bold text-[11px]">
                طرح درمان: {activeInspectVisual.plans.map((p) => p.title).join('، ')}
              </span>
            )}
          </div>
          {activeInspectVisual.records.length > 0 && (
            <span className="text-[11px] font-bold text-teal-700 dark:text-teal-300 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              آخرین کار: {activeInspectVisual.records[0].title}
            </span>
          )}
        </div>
      )}

      {/* Professional Clinical Legend Toolbar */}
      <ClinicalLegendToolbar />

      {/* Clinical Symbology Legend */}
      <div
        dir="rtl"
        className="flex flex-wrap gap-x-4 gap-y-2 items-center justify-center text-[11px] font-bold text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-3"
      >
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-white border border-slate-400"></span>
          <span>دندان سالم</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-rose-500"></span>
          <span>پوسیدگی فعال</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-teal-500"></span>
          <span>ترمیم انجام‌شده</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3.5 h-1 rounded-full bg-orange-500"></span>
          <span>عصب‌کشی (RCT)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-amber-300 border-2 border-amber-600"></span>
          <span>روکش (Crown)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-gradient-to-b from-slate-300 to-slate-600 border border-sky-500"></span>
          <span>ایمپلنت فیکسچر واقعی</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full border-2 border-dashed border-sky-500 bg-sky-50"></span>
          <span>طرح درمان پیشنهادی</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-purple-600"></span>
          <span>سفارش لابراتوار</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-rose-500 font-black text-base leading-none">×</span>
          <span>کشیده‌شده</span>
        </div>
      </div>
    </div>
  );
}
