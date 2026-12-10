import React, { useRef, useState, useEffect } from 'react';
import { RotateCcw, CheckCircle2, PenTool } from 'lucide-react';
import { cn, triggerHaptic } from '../utils';

interface SignaturePadProps {
  value?: string;
  onChange: (dataUrl: string) => void;
  label?: string;
  className?: string;
}

/**
 * Touch & mouse compatible digital consent signature pad.
 * Emits a clean SVG data URI or canvas PNG data URI so it works reliably on phones, tablets, and headless DOM tests.
 */
export function SignaturePad({
  value,
  onChange,
  label = 'امضای دیجیتال بیمار / ولی قانونی',
  className,
}: SignaturePadProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [paths, setPaths] = useState<string[]>([]);
  const [currentPath, setCurrentPath] = useState<string>('');
  const isDrawingRef = useRef(false);

  useEffect(() => {
    if (!value) {
      setPaths([]);
      setCurrentPath('');
    }
  }, [value]);

  const getRelativePoint = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) {
      return { x: Math.round(e.clientX || 24), y: Math.round(e.clientY || 24) };
    }
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 320);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 110);
    return {
      x: Math.max(2, Math.min(318, x)),
      y: Math.max(2, Math.min(108, y)),
    };
  };

  const serializeSvgDataUrl = (allPaths: string[]) => {
    if (allPaths.length === 0) return '';
    const dPaths = allPaths
      .map(
        (d) =>
          `<path d="${d}" fill="none" stroke="#0f172a" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`
      )
      .join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 110" width="320" height="110">${dPaths}</svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    isDrawingRef.current = true;
    const pt = getRelativePoint(e);
    setCurrentPath(`M ${pt.x} ${pt.y}`);
    triggerHaptic('light');
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDrawingRef.current) return;
    const pt = getRelativePoint(e);
    setCurrentPath((prev) => (prev ? `${prev} L ${pt.x} ${pt.y}` : `M ${pt.x} ${pt.y}`));
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const finalized = currentPath.includes('L')
      ? currentPath
      : currentPath
        ? `${currentPath} l 2 0`
        : '';
    if (finalized) {
      const nextPaths = [...paths, finalized];
      setPaths(nextPaths);
      setCurrentPath('');
      onChange(serializeSvgDataUrl(nextPaths));
    }
  };

  const handleClear = () => {
    triggerHaptic('light');
    setPaths([]);
    setCurrentPath('');
    onChange('');
  };

  const hasSignature = paths.length > 0 || Boolean(value);

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <PenTool className="w-3.5 h-3.5 text-indigo-600" />
          {label}
        </span>
        <div className="flex items-center gap-2">
          {hasSignature && (
            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" /> امضا ثبت شد
            </span>
          )}
          <button
            type="button"
            onClick={handleClear}
            className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold flex items-center gap-1 hover:bg-slate-200"
          >
            <RotateCcw className="w-3 h-3" /> پاک کردن
          </button>
        </div>
      </div>

      <div className="relative rounded-2xl border-2 border-dashed border-indigo-200 dark:border-indigo-800/70 bg-white dark:bg-slate-950 overflow-hidden touch-none">
        {!hasSignature && !currentPath && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] font-bold text-slate-400">
            با انگشت یا قلم اینجا امضا کنید
          </div>
        )}
        <svg
          ref={svgRef}
          data-testid="consent-signature-pad"
          viewBox="0 0 320 110"
          className="w-full h-28 cursor-crosshair touch-none block"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          {paths.map((d, idx) => (
            <path
              key={idx}
              d={d}
              fill="none"
              stroke="currentColor"
              className="text-slate-900 dark:text-white"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          {currentPath && (
            <path
              d={currentPath}
              fill="none"
              stroke="currentColor"
              className="text-indigo-600 dark:text-indigo-400"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>
      </div>
    </div>
  );
}
