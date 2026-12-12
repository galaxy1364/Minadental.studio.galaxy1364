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
import { getFdiFromPalmer, getUpperCanonicalGeometry } from './dental/toothAnatomy';
import { ClinicalLegendToolbar, CLINICAL_SYMBOLS } from './dental/ClinicalLegendToolbar';
import { Layers, Moon, Sun, ZoomIn, ZoomOut, Sparkles, Activity } from 'lucide-react';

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

const ZOOM_LEVELS = [70, 85, 100, 115, 130] as const;

export type ArchViewFilter = 'ALL' | 'UPPER' | 'LOWER' | 'RIGHT' | 'LEFT';

export interface DentalChartProps {
  onToothClick?: (quadrant: string, number: string | number, surface?: string) => void;
  selectedTooth?: { quadrant: string; number: string | number } | null;
  selectedTeeth?: Array<{ quadrant: string; number: string | number }>;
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
  fdiCode: string;
  persianName: string;
  effectiveStatus: ToothState['status'];
  hasCaries: boolean;
  hasRestoration: boolean;
  hasRCT: boolean;
  hasCrown: boolean;
  hasImplant: boolean;
  hasFracture: boolean;
  hasAbscess: boolean;
  hasTartar: boolean;
  hasSealant: boolean;
  hasVeneer: boolean;
  hasInlay: boolean;
  hasBracket: boolean;
  hasMobility: boolean;
  hasNecrosis: boolean;
  hasResorption: boolean;
  implantStage: ImplantLifecycle['stage'] | null;
  implantBrand: string | null;
  hasActivePlan: boolean;
  hasActiveLab: boolean;
  isExtracted: boolean;
  surfaces: ToothState['surfaces'];
  conditions: string[];
  historyCount: number;
  records: TreatmentRecord[];
  plans: TreatmentPlanItem[];
  implants: ImplantLifecycle[];
  labs: LabOrder[];
}

export function DentalChart({
  onToothClick,
  selectedTooth,
  selectedTeeth = [],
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
  const [selectedSymbolId, setSelectedSymbolId] = useState<string | null>(null);
  const [zoomIndex, setZoomIndex] = useState<number>(2); // default 100%
  const [archViewFilter, setArchViewFilter] = useState<ArchViewFilter>('ALL');
  const [fitMobileScreen, setFitMobileScreen] = useState<boolean>(false);
  const [canvasMode, setCanvasMode] = useState<'SURGICAL_DARK' | 'CLINICAL_LIGHT'>('SURGICAL_DARK');
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);

  const scrollToSegment = (position: 'RIGHT' | 'CENTER' | 'LEFT') => {
    if (!scrollContainerRef.current) return;
    const el = scrollContainerRef.current;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (position === 'RIGHT') {
      el.scrollTo({ left: 0, behavior: 'smooth' });
    } else if (position === 'CENTER') {
      el.scrollTo({ left: maxScroll / 2, behavior: 'smooth' });
    } else {
      el.scrollTo({ left: maxScroll, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    setChartType(isPediatric ? 'PRIMARY' : 'PERMANENT');
  }, [isPediatric]);

  const zoomPercent = fitMobileScreen ? 70 : ZOOM_LEVELS[zoomIndex];
  const isSurgicalDark = canvasMode === 'SURGICAL_DARK';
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
    const fdiCode = getFdiFromPalmer(quadrant, id);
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
    const conditions = state?.conditions || [];
    const condSet = new Set(conditions.map((c) => c.toUpperCase()));
    const combinedText = [
      state?.notes || '',
      ...records.map((r) => `${r.title} ${r.notes || ''}`),
      ...plans.map((p) => p.title),
    ].join(' ');

    const hasSurfaceMark =
      surfaces.mesial || surfaces.distal || surfaces.occlusal || surfaces.buccal || surfaces.lingual;

    const latestImplant = implants[0] || null;
    const hasImplantRecord = records.some(
      (r) => r.category === 'IMPLANT' || /ایمپلنت|فیکسچر|implant/i.test(r.title)
    );
    const hasImplant = Boolean(
      state?.status === 'IMPLANT' || condSet.has('IMPLANT') || latestImplant || hasImplantRecord
    );

    const hasRCT = Boolean(
      state?.status === 'ROOT_CANAL' ||
        condSet.has('ENDO') ||
        records.some((r) => r.category === 'ENDO' || /عصب|ریشه|اندو|rct|conducto/i.test(r.title))
    );

    const hasVeneer = Boolean(
      condSet.has('VENEER') || /ونیر|لمینت|veneer|carilla/i.test(combinedText)
    );
    const hasInlay = Boolean(
      condSet.has('INLAY') || /اینله|آنله|inlay|onlay|incrustaci/i.test(combinedText)
    );
    const hasCrown = Boolean(
      state?.status === 'CROWN' ||
        condSet.has('CROWN') ||
        records.some(
          (r) =>
            r.category === 'PROSTHESIS' ||
            /روکش|زیرکونیا|پروتز|crown|corona/i.test(r.title)
        ) ||
        latestImplant?.stage === 'CROWN' ||
        latestImplant?.stage === 'COMPLETED'
    );

    const hasRestoration = Boolean(
      condSet.has('FILLING') ||
        records.some(
          (r) =>
            r.category === 'RESTORATION' ||
            /ترمیم|کامپوزیت|آمالگام|پرکردن|filling|restoration|obturaci/i.test(r.title)
        )
    );

    const isExtractedByRecord = records.some(
      (r) => r.category === 'SURGERY' && /کشید|جراحی خارج|extraction/i.test(r.title)
    );
    const isExtracted = Boolean(
      !hasImplant &&
        (state?.status === 'EXTRACTED' ||
          state?.status === 'MISSING' ||
          condSet.has('EXTRACTION') ||
          isExtractedByRecord)
    );

    const hasCaries = Boolean(
      !isExtracted &&
        !hasImplant &&
        (state?.status === 'DECAYED' || condSet.has('CARIES') || (hasSurfaceMark && !hasRestoration))
    );

    const hasFracture = Boolean(
      condSet.has('FRACTURE') || /شکست|ترک|fractur/i.test(combinedText)
    );
    const hasAbscess = Boolean(
      condSet.has('ABSCESS') ||
        condSet.has('PERIAPICAL') ||
        /آبسه|پری‌اپیکال|اپیکال|absces|periapical/i.test(combinedText)
    );
    const hasTartar = Boolean(
      condSet.has('SARRO') || /جرم|سارو|calculus|sarro/i.test(combinedText)
    );
    const hasSealant = Boolean(
      condSet.has('SEALANT') || /سیلانت|فیشور|sealant|sellante/i.test(combinedText)
    );
    const hasBracket = Boolean(
      condSet.has('BRACKET') || /ارتودنسی|براکت|bracket/i.test(combinedText)
    );
    const hasMobility = Boolean(
      condSet.has('MOBILITY') || /لقی|mobil/i.test(combinedText)
    );
    const hasNecrosis = Boolean(
      condSet.has('NECROSIS') || /نکروز|necros/i.test(combinedText)
    );
    const hasResorption = Boolean(
      condSet.has('RESORPTION') || /تحلیل ریشه|reabsor/i.test(combinedText)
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
      fdiCode,
      persianName: anatomy.persianName,
      effectiveStatus,
      hasCaries,
      hasRestoration,
      hasRCT,
      hasCrown,
      hasImplant,
      hasFracture,
      hasAbscess,
      hasTartar,
      hasSealant,
      hasVeneer,
      hasInlay,
      hasBracket,
      hasMobility,
      hasNecrosis,
      hasResorption,
      implantStage: latestImplant?.stage || (hasImplant ? 'CROWN' : null),
      implantBrand: latestImplant?.brand || null,
      hasActivePlan,
      hasActiveLab,
      isExtracted,
      surfaces,
      conditions,
      historyCount,
      records,
      plans,
      implants,
      labs,
    };
  };

  const doesVisualMatchSymbol = (visual: SynthesizedToothVisual, symbolId: string | null): boolean => {
    if (!symbolId) return false;
    switch (symbolId) {
      case 'CARIES':
        return visual.hasCaries;
      case 'SARRO':
        return visual.hasTartar;
      case 'FRACTURE':
        return visual.hasFracture;
      case 'NECROSIS':
        return visual.hasNecrosis;
      case 'ABSCESS':
      case 'PERIAPICAL':
        return visual.hasAbscess;
      case 'RESORPTION':
        return visual.hasResorption;
      case 'MOBILITY':
        return visual.hasMobility;
      case 'ENDO':
        return visual.hasRCT;
      case 'FILLING':
        return visual.hasRestoration;
      case 'SEALANT':
        return visual.hasSealant;
      case 'EXTRACTION':
        return visual.isExtracted;
      case 'CROWN':
        return visual.hasCrown;
      case 'IMPLANT':
        return visual.hasImplant;
      case 'INLAY':
        return visual.hasInlay;
      case 'VENEER':
        return visual.hasVeneer;
      case 'BRACKET':
        return visual.hasBracket;
      default:
        return false;
    }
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
    let recordedHistoryCount = Object.values(toothTreatmentCounts).reduce((a, b) => a + b, 0);

    const seenCodes = new Set<string>();
    for (const { visual } of allCurrentCodes) {
      seenCodes.add(visual.toothCode);
      if (visual.hasCaries) decayed += 1;
      if (visual.hasRCT) rct += 1;
      if (visual.hasCrown) crown += 1;
      if (visual.hasImplant) implant += 1;
      if (visual.isExtracted) extracted += 1;
    }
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

    return { decayed, rct, crown, implant, extracted, recordedHistoryCount };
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

  const matchingSymbolCount = useMemo(() => {
    if (!selectedSymbolId) return 0;
    return allCurrentCodes.filter(({ visual }) => doesVisualMatchSymbol(visual, selectedSymbolId)).length;
  }, [allCurrentCodes, selectedSymbolId]);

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
    const abscessGradId = `md-abscess-${uid}`;
    const compositeGradId = `md-comp-${uid}`;
    const amalgamGradId = `md-amal-${uid}`;

    const archTransform = [
      !isUpper ? 'translate(0, 136) scale(1, -1)' : '',
      !isRight ? 'translate(100, 0) scale(-1, 1)' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const isGhostExtracted = visual.isExtracted;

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
          isGhostExtracted ? 'opacity-30 grayscale' : 'opacity-100 drop-shadow-sm'
        )}
      >
        <defs>
          <linearGradient id={rootGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={isSurgicalDark ? '#efe4d2' : '#f7f1e6'} />
            <stop offset="35%" stopColor={isSurgicalDark ? '#dccea8' : '#ede2ca'} />
            <stop offset="70%" stopColor={isSurgicalDark ? '#c5ad83' : '#dbcaab'} />
            <stop offset="100%" stopColor={isSurgicalDark ? '#9c8152' : '#be9f6b'} />
          </linearGradient>
          <linearGradient id={crownGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="35%" stopColor={isSurgicalDark ? '#f8fafc' : '#ffffff'} />
            <stop offset="75%" stopColor={isSurgicalDark ? '#e2e8f0' : '#f1f5f9'} />
            <stop offset="100%" stopColor={isSurgicalDark ? '#cbd5e1' : '#e2e8f0'} />
          </linearGradient>
          <linearGradient id={crownCeramicId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="35%" stopColor="#fde047" />
            <stop offset="70%" stopColor="#eab308" />
            <stop offset="100%" stopColor="#ca8a04" />
          </linearGradient>
          <linearGradient id={compositeGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f0fdfa" />
            <stop offset="50%" stopColor="#5eead4" />
            <stop offset="100%" stopColor="#0d9488" />
          </linearGradient>
          <linearGradient id={amalgamGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#94a3b8" />
            <stop offset="50%" stopColor="#64748b" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
          <linearGradient id={tiGradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#1e293b" />
            <stop offset="25%" stopColor="#64748b" />
            <stop offset="50%" stopColor="#f8fafc" />
            <stop offset="75%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
          <linearGradient id={tiDarkGradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#090d16" />
            <stop offset="50%" stopColor="#334155" />
            <stop offset="100%" stopColor="#020617" />
          </linearGradient>
          <radialGradient id={abscessGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ef4444" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#dc2626" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#dc2626" stopOpacity="0" />
          </radialGradient>
        </defs>

        <g transform={archTransform}>
          {/* Periapical Abscess / Lesion Halo */}
          {visual.hasAbscess && (
            <circle
              cx={geom.apicalCenter.x}
              cy={geom.apicalCenter.y}
              r="14"
              fill={`url(#${abscessGradId})`}
            />
          )}

          {visual.hasImplant ? (
            /* === REALISTIC HELICAL TITANIUM SCREW IMPLANT === */
            <g
              data-testid={`tooth-implant-fixture-${quadrant}-${id}`}
              data-implant-stage={visual.implantStage || 'CROWN'}
            >
              <path
                d="M 33,69 L 36,16 C 37,10 63,10 64,16 L 67,69 Z"
                fill="#0ea5e9"
                opacity="0.12"
              />
              <path
                d="M 41,66 L 41,22 C 41,14 45,9 50,9 C 55,9 59,14 59,22 L 59,66 Z"
                fill={`url(#${tiGradId})`}
                stroke="#1e293b"
                strokeWidth="1.2"
              />
              {[18, 25, 32, 39, 46, 53, 60].map((ty, idx) => (
                <path
                  key={idx}
                  d={`M 38,${ty + 2} L 62,${ty - 1.5} L 62,${ty + 1.5} L 38,${ty + 5} Z`}
                  fill={`url(#${tiGradId})`}
                  stroke="#0f172a"
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />
              ))}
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
                  <path
                    d="M 43,71 L 57,71 L 54,88 L 46,88 Z"
                    fill="#64748b"
                    opacity="0.45"
                  />
                  <path
                    d={geom.crownPath}
                    fill={`url(#${crownGradId})`}
                    stroke="#0284c7"
                    strokeWidth="2.2"
                  />
                  <path d={geom.enamelHighlightPath} fill="#ffffff" opacity="0.75" />
                  <path d={geom.pulpChamberPath} fill="#38bdf8" opacity="0.22" />
                </g>
              )}
            </g>
          ) : (
            /* === SCULPTED 3D ANATOMICAL TOOTH === */
            <g>
              {/* Anatomical Root(s) with Wheeler's Biological Contour */}
              <path
                d={geom.rootPath}
                fill={`url(#${rootGradId})`}
                stroke={isSurgicalDark ? '#64748b' : '#94a3b8'}
                strokeWidth="1.2"
                strokeLinejoin="round"
                strokeDasharray={visual.hasResorption ? '4 2.5' : undefined}
              />

              {/* Root Furcation Shading */}
              {geom.furcationShadowPath && (
                <path
                  d={geom.furcationShadowPath}
                  fill={isSurgicalDark ? '#1e293b' : '#94a3b8'}
                  opacity="0.35"
                />
              )}

              {/* Longitudinal Root Specular Highlights */}
              {geom.rootHighlightPaths.map((rh, idx) => (
                <path
                  key={idx}
                  d={rh}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  opacity="0.38"
                />
              ))}

              {/* Root Canal / Endodontic Fill OR Subtle Pulp Shadow */}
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
                      strokeWidth="3.4"
                      strokeLinecap="round"
                    />
                  ))}
                </g>
              ) : (
                <g opacity={visual.hasNecrosis ? '0.65' : '0.24'}>
                  {geom.canalPaths.map((cp, idx) => (
                    <path
                      key={idx}
                      d={cp}
                      fill="none"
                      stroke={visual.hasNecrosis ? '#334155' : '#94a3b8'}
                      strokeWidth={visual.hasNecrosis ? '2.2' : '1.1'}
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
                        : isSurgicalDark
                          ? '#94a3b8'
                          : '#64748b'
                }
                strokeWidth={visual.hasCrown || visual.hasActivePlan ? '2.2' : '1.4'}
                strokeDasharray={visual.hasActivePlan && !visual.hasCrown ? '4 2.5' : undefined}
                strokeLinejoin="round"
              />

              {/* 3D Specular Enamel Gloss */}
              <path
                d={geom.enamelHighlightPath}
                fill="#ffffff"
                opacity={visual.hasCrown ? '0.45' : '0.82'}
              />

              {/* Occlusal Developmental Grooves */}
              {!visual.hasCrown &&
                geom.fissurePaths.map((fp, idx) => (
                  <path
                    key={idx}
                    d={fp}
                    fill="none"
                    stroke="#94a3b8"
                    strokeWidth="1"
                    strokeLinecap="round"
                    opacity="0.45"
                  />
                ))}

              {/* Cervical Enamel Junction (CEJ) Collar */}
              <path
                d={`M ${50 - geom.crownWidth * 0.42},70 Q 50,75 ${50 + geom.crownWidth * 0.42},70`}
                fill="none"
                stroke={visual.hasCrown ? '#b45309' : '#94a3b8'}
                strokeWidth="1.2"
                opacity="0.75"
              />

              {/* Labial Veneer Facing */}
              {visual.hasVeneer && (
                <path
                  d={geom.veneerPath}
                  fill="#38bdf8"
                  opacity="0.35"
                  stroke="#0284c7"
                  strokeWidth="1.4"
                />
              )}

              {/* Fissure Sealant */}
              {visual.hasSealant && (
                <path
                  d={geom.sealantPath}
                  fill="#06b6d4"
                  opacity="0.75"
                  stroke="#0e7490"
                  strokeWidth="1"
                />
              )}

              {/* Inlay / Onlay OR Completed Restoration */}
              {visual.hasInlay ? (
                <path
                  d={geom.inlayPath}
                  fill="#fbbf24"
                  opacity="0.82"
                  stroke="#b45309"
                  strokeWidth="1.2"
                />
              ) : (
                visual.hasRestoration &&
                !visual.hasCrown && (
                  <path
                    d={geom.inlayPath}
                    fill={`url(#${compositeGradId})`}
                    opacity="0.88"
                    stroke="#ffffff"
                    strokeWidth="1"
                  />
                )
              )}

              {/* Cervical Tartar / Calculus */}
              {visual.hasTartar && (
                <path
                  d={geom.tartarPath}
                  fill="#f59e0b"
                  stroke="#b45309"
                  strokeWidth="0.9"
                  opacity="0.9"
                />
              )}

              {/* Active Caries Lesion */}
              {visual.hasCaries && (
                <path
                  d={geom.cariesPath}
                  fill="#ef4444"
                  opacity="0.92"
                  stroke="#991b1b"
                  strokeWidth="1.1"
                />
              )}

              {/* Crown / Root Fracture Zigzag */}
              {visual.hasFracture && (
                <path
                  d={geom.fracturePath}
                  fill="none"
                  stroke="#dc2626"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Orthodontic Bracket + Archwire */}
              {visual.hasBracket && (
                <g>
                  <line x1="16" y1="95" x2="84" y2="95" stroke="#38bdf8" strokeWidth="1.8" />
                  <rect
                    x="41"
                    y="86"
                    width="18"
                    height="18"
                    rx="3"
                    fill="#e2e8f0"
                    stroke="#334155"
                    strokeWidth="1.4"
                  />
                  <circle cx="50" cy="95" r="2.5" fill="#0284c7" />
                </g>
              )}

              {/* Mobility Lateral Indicators */}
              {visual.hasMobility && (
                <path
                  d="M 14,95 H 24 M 76,95 H 86"
                  stroke="#f59e0b"
                  strokeWidth="2.4"
                  strokeLinecap="round"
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

        {/* Top-corner Graphic Condition Badges (pure SVG symbols — zero text nodes inside button!) */}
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
    const { surfaces, hasCaries, hasRestoration, hasActivePlan, hasCrown, hasImplant, isExtracted } =
      visual;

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
        if (hasImplant) {
          return 'fill-sky-500 stroke-sky-200';
        }
        if (hasRestoration && !hasCaries) {
          return 'fill-teal-500 stroke-teal-200';
        }
        return 'fill-rose-500 stroke-rose-200';
      }
      if (hasImplant) {
        return isSurgicalDark
          ? 'fill-sky-900/60 stroke-sky-500/80'
          : 'fill-sky-100 stroke-sky-500/80';
      }
      if (hasCrown) {
        return isSurgicalDark
          ? 'fill-amber-900/50 stroke-amber-500/80'
          : 'fill-amber-100 stroke-amber-500/80';
      }
      if (hasActivePlan) {
        return isSurgicalDark
          ? 'fill-sky-950/60 stroke-sky-500/80'
          : 'fill-sky-50 stroke-sky-400/80';
      }
      if (isSurgicalDark) {
        return isCenter
          ? 'fill-slate-800 stroke-slate-500 hover:fill-sky-900/60'
          : 'fill-[#111c38] stroke-slate-600 hover:fill-sky-950/70';
      }
      return isCenter
        ? 'fill-slate-100 stroke-slate-400 hover:fill-teal-100'
        : 'fill-white stroke-slate-300 hover:fill-teal-50';
    };

    const centerMarked = Boolean(
      surfaces.occlusal || (hasRestoration && !hasCaries && !hasCrown)
    );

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
          className={cn('stroke-[1.7] cursor-pointer transition-colors', surfaceColorClass(surfaces[topSurface]))}
        />
        <path
          onClick={(e) => handleSurfaceClick(e, quadrant, id, rightSurface.charAt(0).toUpperCase())}
          d={rightPath}
          className={cn('stroke-[1.7] cursor-pointer transition-colors', surfaceColorClass(surfaces[rightSurface]))}
        />
        <path
          onClick={(e) => handleSurfaceClick(e, quadrant, id, bottomSurface.charAt(0).toUpperCase())}
          d={bottomPath}
          className={cn('stroke-[1.7] cursor-pointer transition-colors', surfaceColorClass(surfaces[bottomSurface]))}
        />
        <path
          onClick={(e) => handleSurfaceClick(e, quadrant, id, leftSurface.charAt(0).toUpperCase())}
          d={leftPath}
          className={cn('stroke-[1.7] cursor-pointer transition-colors', surfaceColorClass(surfaces[leftSurface]))}
        />
        <circle
          onClick={(e) => handleSurfaceClick(e, quadrant, id, 'O')}
          cx="50"
          cy="40"
          r="13.5"
          className={cn('stroke-[1.7] cursor-pointer transition-colors', surfaceColorClass(centerMarked, true))}
        />
      </svg>
    );
  };

  const selectedTeethCodeSet = useMemo(() => {
    const set = new Set<string>();
    if (selectedTooth) {
      set.add(`${selectedTooth.quadrant}${selectedTooth.number}`);
    }
    for (const item of selectedTeeth) {
      set.add(`${item.quadrant}${item.number}`);
    }
    return set;
  }, [selectedTooth, selectedTeeth]);

  const renderTooth = (quadrant: PalmerQuadrant, number: string | number) => {
    const isSelected = selectedTeethCodeSet.has(`${quadrant}${number}`);
    const isUpper = quadrant.startsWith('U');
    const visual = getToothVisual(quadrant, number);
    const isSymbolMatch = doesVisualMatchSymbol(visual, selectedSymbolId);
    const isDimmedBySymbol = Boolean(selectedSymbolId && !isSymbolMatch);

    const palmerCornerClass =
      quadrant === 'UR'
        ? 'border-r-2 border-b-2 border-teal-500/70 rounded-br-[3px]'
        : quadrant === 'UL'
          ? 'border-l-2 border-b-2 border-teal-500/70 rounded-bl-[3px]'
          : quadrant === 'LR'
            ? 'border-r-2 border-t-2 border-teal-500/70 rounded-tr-[3px]'
            : 'border-l-2 border-t-2 border-teal-500/70 rounded-tl-[3px]';

    const toothSlotEl = (
      <div
        className={cn(
          'relative w-full rounded-2xl flex items-center justify-center transition-all px-0.5 py-0.5 border',
          compact ? 'h-[74px]' : 'h-[88px]',
          isSelected
            ? isSurgicalDark
              ? 'bg-teal-900/45 border-teal-400 shadow-[0_0_0_2px_rgba(45,212,191,0.4)]'
              : 'bg-teal-50 border-teal-600 shadow-[0_0_0_2px_rgba(13,148,136,0.35)]'
            : isSymbolMatch
              ? isSurgicalDark
                ? 'bg-amber-950/40 border-amber-400 ring-2 ring-amber-400/50'
                : 'bg-amber-50 border-amber-500 ring-2 ring-amber-400/40'
              : visual.hasImplant
                ? isSurgicalDark
                  ? 'bg-sky-950/40 border-sky-500/40'
                  : 'bg-sky-50/70 border-sky-300'
                : visual.hasActivePlan
                  ? isSurgicalDark
                    ? 'bg-sky-950/25 border-dashed border-sky-400/50'
                    : 'bg-sky-50/40 border-dashed border-sky-400/60'
                  : visual.historyCount > 0
                    ? isSurgicalDark
                      ? 'bg-teal-950/30 border-teal-500/35'
                      : 'bg-teal-50/50 border-teal-300'
                    : isSurgicalDark
                      ? 'bg-slate-900/50 border-slate-800/80 hover:border-slate-600 hover:bg-slate-800/60'
                      : 'bg-white border-slate-200/80 hover:border-teal-400 hover:bg-slate-50'
        )}
      >
        {renderAnatomicalToothSVG(quadrant, number, visual)}
      </div>
    );

    const rosetteEl = renderOcclusalRosette(quadrant, number, visual);

    // CRITICAL: The span below is the ONLY text node inside <button> so .textContent?.trim() === '۶' exactly
    const numberBadgeEl = (
      <span
        className={cn(
          'text-[11px] font-black font-mono px-1.5 py-0.5 leading-none tabular-nums',
          palmerCornerClass,
          isSelected
            ? isSurgicalDark
              ? 'text-teal-300 border-teal-400'
              : 'text-teal-700 border-teal-600'
            : visual.hasImplant
              ? isSurgicalDark
                ? 'text-sky-300'
                : 'text-sky-700'
              : isSurgicalDark
                ? 'text-slate-300'
                : 'text-slate-700'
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
        data-fdi-code={visual.fdiCode}
        data-tooth-status={visual.effectiveStatus}
        data-has-history={visual.historyCount > 0 ? 'true' : 'false'}
        data-has-implant={visual.hasImplant ? 'true' : 'false'}
        data-has-plan={visual.hasActivePlan ? 'true' : 'false'}
        aria-label={`${visual.persianName} ${visual.toothCode} FDI ${visual.fdiCode}`}
        onMouseEnter={() => setHoveredToothCode(visual.toothCode)}
        onMouseLeave={() => setHoveredToothCode(null)}
        onClick={() => {
          triggerHaptic('light');
          onToothClick?.(quadrant, number);
        }}
        className={cn(
          compact ? 'w-11 h-[142px]' : 'w-12 h-[160px]',
          'flex flex-col items-center justify-between group transition-all shrink-0 relative py-1 rounded-2xl border',
          isSurgicalDark
            ? 'bg-[#101b33]/60 border-slate-800/80 hover:bg-[#152342] hover:border-slate-700'
            : 'bg-slate-100/60 border-slate-200/90 hover:bg-white hover:border-slate-300 shadow-xs',
          isSelected
            ? isSurgicalDark
              ? 'scale-105 z-10 border-teal-400 ring-2 ring-teal-400/30 bg-[#132c44]'
              : 'scale-105 z-10 border-teal-600 ring-2 ring-teal-500/20 bg-teal-50/50'
            : 'hover:scale-105 hover:z-10',
          isDimmedBySymbol && 'opacity-30'
        )}
      >
        {isUpper ? (
          <>
            {toothSlotEl}
            {numberBadgeEl}
            {rosetteEl}
          </>
        ) : (
          <>
            {rosetteEl}
            {numberBadgeEl}
            {toothSlotEl}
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
          const isSelected = selectedTeethCodeSet.has(`${quadrant}${num}`);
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

  const selectedSymbolObj = selectedSymbolId
    ? CLINICAL_SYMBOLS.find((s) => s.id === selectedSymbolId)
    : null;

  return (
    <div
      data-testid="dental-chart-root"
      className={cn(
        'bg-white dark:bg-[#0f172a] rounded-3xl shadow-sm ring-1 ring-slate-900/5 dark:ring-slate-100/10 space-y-4',
        compact ? 'p-3 sm:p-4' : 'p-4 sm:p-6'
      )}
      dir="ltr"
    >
      {/* Chart Header, Arch View Controls, Zoom & Surgical Canvas Toggle */}
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div dir="rtl">
          <h3 className="font-black text-slate-900 dark:text-white text-sm sm:text-base flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>چارت آناتومیک پالمر دندان (L-شکل واقعی)</span>
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            نمای مستقیم ریشه، تاج و سطوح ۵گانه (M/D/O/B/L) · کدهای پالمر و FDI · رندرینگ آناتومیک پزشکی و پالت ۱۷ نماد بالینی
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Arch View Filter (ALL / UPPER / LOWER) */}
          <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200/70 dark:border-slate-700" dir="rtl">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setArchViewFilter('ALL');
              }}
              className={cn(
                'px-2.5 py-1 text-xs font-bold rounded-lg transition-all',
                archViewFilter === 'ALL'
                  ? 'bg-white dark:bg-slate-700 shadow-sm text-teal-700 dark:text-teal-300'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              )}
            >
              هر دو فک
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setArchViewFilter('UPPER');
              }}
              className={cn(
                'px-2.5 py-1 text-xs font-bold rounded-lg transition-all',
                archViewFilter === 'UPPER'
                  ? 'bg-white dark:bg-slate-700 shadow-sm text-teal-700 dark:text-teal-300'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              )}
            >
              فک بالا (UR/UL)
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setArchViewFilter('LOWER');
              }}
              className={cn(
                'px-2.5 py-1 text-xs font-bold rounded-lg transition-all',
                archViewFilter === 'LOWER'
                  ? 'bg-white dark:bg-slate-700 shadow-sm text-teal-700 dark:text-teal-300'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              )}
            >
              فک پایین (LR/LL)
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setArchViewFilter('RIGHT');
              }}
              className={cn(
                'px-2.5 py-1 text-xs font-bold rounded-lg transition-all',
                archViewFilter === 'RIGHT'
                  ? 'bg-white dark:bg-slate-700 shadow-sm text-teal-700 dark:text-teal-300'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              )}
            >
              نیمه راست (UR/LR)
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setArchViewFilter('LEFT');
              }}
              className={cn(
                'px-2.5 py-1 text-xs font-bold rounded-lg transition-all',
                archViewFilter === 'LEFT'
                  ? 'bg-white dark:bg-slate-700 shadow-sm text-teal-700 dark:text-teal-300'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              )}
            >
              نیمه چپ (UL/LL)
            </button>
          </div>

          {/* Fit to Mobile Screen Toggle */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setFitMobileScreen((f) => !f);
            }}
            className={cn(
              'px-2.5 py-1.5 text-xs font-bold rounded-xl transition-all border whitespace-nowrap',
              fitMobileScreen
                ? 'bg-teal-600 text-white border-teal-700 shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            )}
            dir="rtl"
          >
            {fitMobileScreen ? 'نمای زوم ۱۰۰٪' : 'تطبیق کامل موبایل'}
          </button>

          {/* Interactive Zoom Stepper */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200/70 dark:border-slate-700">
            <button
              type="button"
              aria-label="کوچک‌نمایی"
              disabled={zoomIndex === 0}
              onClick={() => {
                triggerHaptic('light');
                setFitMobileScreen(false);
                setZoomIndex((z) => Math.max(0, z - 1));
              }}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40 transition-colors"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span
              data-testid="dental-chart-zoom-value"
              className="px-2 text-[11px] font-black font-mono tabular-nums text-slate-700 dark:text-slate-200"
            >
              {zoomPercent}%
            </span>
            <button
              type="button"
              aria-label="بزرگ‌نمایی"
              disabled={zoomIndex === ZOOM_LEVELS.length - 1}
              onClick={() => {
                triggerHaptic('light');
                setFitMobileScreen(false);
                setZoomIndex((z) => Math.min(ZOOM_LEVELS.length - 1, z + 1));
              }}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40 transition-colors"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Clinical Light vs Surgical Dark Canvas Toggle */}
          <button
            type="button"
            data-testid="dental-chart-canvas-mode-toggle"
            onClick={() => {
              triggerHaptic('light');
              setCanvasMode((m) => (m === 'SURGICAL_DARK' ? 'CLINICAL_LIGHT' : 'SURGICAL_DARK'));
            }}
            className={cn(
              'px-2.5 py-1.5 text-xs font-bold rounded-xl transition-all border flex items-center gap-1.5 whitespace-nowrap',
              isSurgicalDark
                ? 'bg-[#0b1329] text-sky-200 border-slate-700'
                : 'bg-white text-slate-700 border-slate-300'
            )}
            dir="rtl"
          >
            {isSurgicalDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-600" />}
            <span>{isSurgicalDark ? 'نمای کلینیکی روشن' : 'نمای شب جراحی'}</span>
          </button>

          {/* Permanent / Primary Dentition Toggle */}
          <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setChartType('PERMANENT');
              }}
              className={cn(
                'px-3 py-1.5 text-xs font-bold rounded-lg transition-all whitespace-nowrap',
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
                'px-3 py-1.5 text-xs font-bold rounded-lg transition-all whitespace-nowrap',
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

      {/* Active Symbol Filter Callout */}
      {selectedSymbolObj && (
        <div
          dir="rtl"
          className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center justify-between text-xs"
        >
          <span className="font-bold text-amber-900 dark:text-amber-200">
            فیلتر نماد بالینی فعال: <strong>{selectedSymbolObj.labelFa}</strong> ({selectedSymbolObj.labelClinical}) ·{' '}
            <span className="tabular-nums">{toPersianDigits(matchingSymbolCount)}</span> دندان یافت شد
          </span>
          <button
            type="button"
            onClick={() => setSelectedSymbolId(null)}
            className="text-xs font-black text-amber-700 dark:text-amber-300 underline"
          >
            نمایش همه
          </button>
        </div>
      )}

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

      {/* Mobile 1-Tap Quick Nav Jump Bar (UR/LR · Front · UL/LL) */}
      <div className="flex sm:hidden items-center justify-between gap-1.5 px-3 py-2 bg-slate-100 dark:bg-slate-800/90 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 text-[11px]" dir="rtl">
        <span className="font-bold text-slate-500 dark:text-slate-400 text-[10px]">جهش سریع نمای فک:</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              scrollToSegment('RIGHT');
            }}
            className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-700 text-teal-700 dark:text-teal-300 font-bold shadow-xs text-[10px] border border-slate-200 dark:border-slate-600 active:scale-95 transition-transform"
          >
            دندان‌های راست
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              scrollToSegment('CENTER');
            }}
            className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold shadow-xs text-[10px] border border-slate-200 dark:border-slate-600 active:scale-95 transition-transform"
          >
            میانی (قدامی)
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              scrollToSegment('LEFT');
            }}
            className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-700 text-teal-700 dark:text-teal-300 font-bold shadow-xs text-[10px] border border-slate-200 dark:border-slate-600 active:scale-95 transition-transform"
          >
            دندان‌های چپ
          </button>
        </div>
      </div>

      {/* Full Anatomical Odontogram with Symmetrical Occlusal Rosettes & Central Palmer Cross */}
      <div ref={scrollContainerRef} className="overflow-x-auto pb-2 no-scrollbar">
        <div
          data-testid="dental-chart-palmer-cross"
          style={zoomPercent !== 100 ? { zoom: zoomPercent / 100 } : undefined}
          className={cn(
            'min-w-[850px] flex flex-col items-center relative rounded-3xl py-5 px-3 border transition-colors',
            isSurgicalDark
              ? 'bg-[#0b1329] border-[#1e293b] shadow-2xl'
              : 'bg-slate-50/90 border-slate-200 shadow-sm'
          )}
        >
          {/* Central Vertical Palmer Axis */}
          <div
            aria-hidden="true"
            className={cn(
              'absolute left-1/2 top-2 bottom-2 w-[3px] -translate-x-1/2 rounded-full pointer-events-none',
              isSurgicalDark ? 'bg-teal-400/35' : 'bg-teal-600/30'
            )}
          />

          {/* Upper Jaw (Maxilla) */}
          {(archViewFilter === 'ALL' || archViewFilter === 'UPPER' || archViewFilter === 'RIGHT' || archViewFilter === 'LEFT') && (
            <div
              className={cn(
                'flex justify-center gap-4 relative w-full px-6',
                (archViewFilter === 'ALL' || archViewFilter === 'RIGHT' || archViewFilter === 'LEFT') && (isSurgicalDark ? 'border-b-[3px] border-teal-400/35 pb-4' : 'border-b-[3px] border-teal-600/30 pb-4')
              )}
            >
              <div className="absolute top-1.5 left-4 flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-900/90 border border-slate-700/80 text-[10px] font-mono text-slate-300 pointer-events-none shadow-xs" dir="ltr">
                <span className="font-black text-teal-400">UR</span>
                <span className="text-slate-600">|</span>
                <span className="text-[10px] text-slate-300 font-bold">Maxilla Right</span>
                <span className="text-teal-300 font-black text-xs">┘</span>
              </div>
              <div className="absolute top-1.5 right-4 flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-900/90 border border-slate-700/80 text-[10px] font-mono text-slate-300 pointer-events-none shadow-xs" dir="ltr">
                <span className="font-black text-teal-400">UL</span>
                <span className="text-slate-600">|</span>
                <span className="text-[10px] text-slate-300 font-bold">Maxilla Left</span>
                <span className="text-teal-300 font-black text-xs">└</span>
              </div>

              {archViewFilter !== 'LEFT' && (
                <div className="flex gap-1.5 pr-3 pt-5">
                  {quadrants.UR.map((num) => renderTooth('UR', num))}
                </div>
              )}
              {archViewFilter !== 'RIGHT' && (
                <div className="flex gap-1.5 pl-3 pt-5">
                  {quadrants.UL.map((num) => renderTooth('UL', num))}
                </div>
              )}
            </div>
          )}

          {/* Lower Jaw (Mandible) */}
          {(archViewFilter === 'ALL' || archViewFilter === 'LOWER' || archViewFilter === 'RIGHT' || archViewFilter === 'LEFT') && (
            <div className="flex justify-center gap-4 pt-4 relative w-full px-6">
              <div className="absolute bottom-1.5 left-4 flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-900/90 border border-slate-700/80 text-[10px] font-mono text-slate-300 pointer-events-none shadow-xs" dir="ltr">
                <span className="font-black text-teal-400">LR</span>
                <span className="text-slate-600">|</span>
                <span className="text-[10px] text-slate-300 font-bold">Mandible Right</span>
                <span className="text-teal-300 font-black text-xs">┐</span>
              </div>
              <div className="absolute bottom-1.5 right-4 flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-900/90 border border-slate-700/80 text-[10px] font-mono text-slate-300 pointer-events-none shadow-xs" dir="ltr">
                <span className="font-black text-teal-400">LL</span>
                <span className="text-slate-600">|</span>
                <span className="text-[10px] text-slate-300 font-bold">Mandible Left</span>
                <span className="text-teal-300 font-black text-xs">┌</span>
              </div>

              {archViewFilter !== 'LEFT' && (
                <div className="flex gap-1.5 pr-3 pb-5">
                  {quadrants.LR.map((num) => renderTooth('LR', num))}
                </div>
              )}
              {archViewFilter !== 'RIGHT' && (
                <div className="flex gap-1.5 pl-3 pb-5">
                  {quadrants.LL.map((num) => renderTooth('LL', num))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Live Hovered / Selected Tooth Inspector Bar with Quick-Action Treatment Tagging */}
      {activeInspectVisual && (
        <div
          data-testid="dental-chart-active-tooth-inspector"
          dir="rtl"
          className="p-3.5 rounded-2xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-800/60 space-y-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-slate-800 dark:text-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-black text-teal-700 dark:text-teal-300">
                {activeInspectVisual.toothCode}
              </span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                FDI {activeInspectVisual.fdiCode}
              </span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="font-black">{activeInspectVisual.persianName}</span>
              {activeInspectVisual.hasImplant && (
                <>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="font-bold text-sky-700 dark:text-sky-300">
                    ایمپلنت {activeInspectVisual.implantBrand || ''} (
                    {IMPLANT_STAGE_FA[activeInspectVisual.implantStage || 'CROWN'] || 'کاشت فیکسچر'})
                  </span>
                </>
              )}
              {activeInspectVisual.hasRCT && (
                <>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="font-bold text-orange-700 dark:text-orange-300">درمان ریشه (RCT)</span>
                </>
              )}
              {activeInspectVisual.hasCrown && (
                <>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="font-bold text-amber-700 dark:text-amber-300">روکش / پروتز</span>
                </>
              )}
              {activeInspectVisual.hasActiveLab && (
                <>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="font-bold text-purple-700 dark:text-purple-300">
                    لابراتوار: {LAB_STATUS_FA[activeInspectVisual.labs[0]?.status] || 'در جریان'}
                  </span>
                </>
              )}
              {activeInspectVisual.hasActivePlan && (
                <>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="font-bold text-sky-700 dark:text-sky-300">
                    طرح درمان: {activeInspectVisual.plans.map((p) => p.title).join('، ')}
                  </span>
                </>
              )}
            </div>

            {activeInspectVisual.records.length > 0 && (
              <span className="text-[11px] font-bold text-teal-700 dark:text-teal-300 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                آخرین کار: {activeInspectVisual.records[0].title}
              </span>
            )}
          </div>

          {/* Chairside 1-Tap Quick Actions Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-teal-200/60 dark:border-teal-800/50">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-black text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Activity className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                ثبت سریع سطوح پای صندلی:
              </span>
              <div className="flex items-center gap-1">
                {(['O', 'M', 'D', 'B', 'L'] as const).map((sCode) => {
                  const sLabel: Record<string, string> = {
                    O: 'O (اکلوزال)',
                    M: 'M (مزیال)',
                    D: 'D (دیستال)',
                    B: 'B (باکال)',
                    L: 'L (لینگوال)',
                  };
                  return (
                    <button
                      key={sCode}
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        const parsed = parsePalmerTooth(activeInspectVisual.toothCode);
                        if (parsed) onToothClick?.(parsed.quadrant, parsed.tooth, sCode);
                      }}
                      className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-[10px] font-bold text-slate-700 dark:text-slate-200 shadow-xs active:scale-95 transition-all"
                    >
                      {sLabel[sCode]}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                const parsed = parsePalmerTooth(activeInspectVisual.toothCode);
                if (parsed) onToothClick?.(parsed.quadrant, parsed.tooth);
              }}
              className="px-3 py-1 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-black text-xs shadow-xs active:scale-95 transition-all flex items-center gap-1"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>ثبت درمان در پرونده بیمار</span>
            </button>
          </div>
        </div>
      )}

      {/* Interactive 17-Symbol Clinical Symbology Palette */}
      <ClinicalLegendToolbar
        selectedSymbolId={selectedSymbolId}
        onSelectSymbol={(sym) => {
          triggerHaptic('light');
          setSelectedSymbolId(sym || null);
        }}
      />
    </div>
  );
}
