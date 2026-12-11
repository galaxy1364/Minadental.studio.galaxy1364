import React from 'react';
import { cn } from '../utils';

interface AnimatedToothLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showGlow?: boolean;
}

export function AnimatedToothLogo({ className, size = 'md', showGlow = true }: AnimatedToothLogoProps) {
  const sizeClasses = {
    sm: 'w-7 h-7 text-xs',
    md: 'w-10 h-10 text-base',
    lg: 'w-14 h-14 text-xl',
    xl: 'w-20 h-20 text-3xl',
  }[size];

  return (
    <div className={cn('relative inline-flex items-center justify-center group', sizeClasses, className)}>
      {showGlow && (
        <div className="absolute inset-0 rounded-2xl bg-gradient-to-tr from-purple-600 via-fuchsia-500 to-teal-400 opacity-75 blur-md animate-pulse group-hover:opacity-100 transition-opacity" />
      )}
      <div className="relative w-full h-full rounded-2xl bg-gradient-to-br from-violet-600 via-purple-600 to-teal-600 p-0.5 shadow-lg shadow-purple-500/30 flex items-center justify-center transform group-hover:scale-105 transition-transform duration-300">
        <div className="w-full h-full rounded-[14px] bg-slate-900/90 dark:bg-slate-950/90 backdrop-blur-md flex items-center justify-center overflow-hidden relative">
          {/* Animated background sheen */}
          <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-purple-500/20 to-teal-400/30 animate-[spin_8s_linear_infinite]" />
          
          {/* Vector Tooth Icon with Glowing Spark */}
          <svg
            viewBox="0 0 512 512"
            xmlns="http://www.w3.org/2000/svg"
            className="w-3/4 h-3/4 drop-shadow-[0_0_8px_rgba(168,85,247,0.6)]"
          >
            <defs>
              <linearGradient id="toothGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#f3e8ff" />
                <stop offset="50%" stopColor="#e9d5ff" />
                <stop offset="100%" stopColor="#99f6e4" />
              </linearGradient>
              <linearGradient id="sparkGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="100%" stopColor="#fbbf24" />
              </linearGradient>
            </defs>
            {/* Tooth Body */}
            <path
              d="M168 140c-36 0-64 30-64 70 0 50 22 88 36 140 8 32 18 50 36 50 16 0 24-16 30-40l14-52c4-14 16-24 30-24h32c14 0 26 10 30 24l14 52c6 24 14 40 30 40 18 0 28-18 36-50 14-52 36-90 36-140 0-40-28-70-64-70-28 0-52 14-70 28-18-14-42-28-70-28z"
              fill="url(#toothGrad)"
              className="transition-all duration-500"
            />
            {/* Inner Dental Cross Spark */}
            <circle cx="256" cy="220" r="28" fill="url(#sparkGrad)" opacity="0.9" />
            <path d="M256 195v50M231 220h50" stroke="#7c3aed" strokeWidth="8" strokeLinecap="round" />
          </svg>
        </div>
      </div>
    </div>
  );
}
