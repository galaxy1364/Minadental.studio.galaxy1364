import React, { useEffect, useMemo, useState } from 'react';
import {
  format,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
} from 'date-fns-jalali';
import { ChevronRight, ChevronLeft, CalendarCheck2, Sparkles } from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import {
  formatTehranIsoDate,
  getIranianDayInfo,
  useLiveTehranToday,
} from '../utils/iranianCalendar';

interface PersianCalendarProps {
  selectedDate?: Date | null;
  onSelectDate: (date: Date) => void;
  events?: { date: string; type?: 'normal' | 'warning' | 'success' | 'holiday' }[];
}

export function PersianCalendar({ selectedDate, onSelectDate, events = [] }: PersianCalendarProps) {
  const { today, tehranIsoDate } = useLiveTehranToday();
  const validSelectedDate =
    selectedDate && !Number.isNaN(selectedDate.getTime()) ? selectedDate : null;
  const activeFocusDate = validSelectedDate ?? today;

  const [currentMonth, setCurrentMonth] = useState<Date>(() => startOfMonth(activeFocusDate));

  // Auto-sync month when external selectedDate changes significantly (e.g. "برو به امروز" or URL param)
  useEffect(() => {
    if (validSelectedDate && !isSameMonth(validSelectedDate, currentMonth)) {
      setCurrentMonth(startOfMonth(validSelectedDate));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [validSelectedDate?.getTime()]);

  const handlePrevMonth = () => {
    triggerHaptic('light');
    setCurrentMonth((m) => subMonths(m, 1));
  };

  const handleNextMonth = () => {
    triggerHaptic('light');
    setCurrentMonth((m) => addMonths(m, 1));
  };

  const handleGoToday = () => {
    triggerHaptic('light');
    setCurrentMonth(startOfMonth(today));
    onSelectDate(today);
  };

  const handleSelectDate = (date: Date) => {
    triggerHaptic('light');
    onSelectDate(date);
    if (!isSameMonth(date, currentMonth)) {
      setCurrentMonth(startOfMonth(date));
    }
  };

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const startDate = startOfWeek(monthStart);
  const endDate = endOfWeek(monthEnd);

  const days = useMemo(
    () => eachDayOfInterval({ start: startDate, end: endDate }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [monthStart.getTime(), monthEnd.getTime()]
  );

  // Index events by Gregorian Tehran ISO date (YYYY-MM-DD) AND Jalali YYYY-MM-DD for full compatibility
  const eventsByDate = useMemo(() => {
    const map = new Map<string, { date: string; type?: 'normal' | 'warning' | 'success' | 'holiday' }[]>();
    for (const ev of events) {
      if (!ev?.date) continue;
      const key = ev.date.includes('T') ? formatTehranIsoDate(ev.date) : ev.date.slice(0, 10);
      const arr = map.get(key) || [];
      arr.push(ev);
      map.set(key, arr);
    }
    return map;
  }, [events]);

  const monthHolidays = useMemo(() => {
    return days
      .filter((d) => isSameMonth(d, currentMonth))
      .map((d) => ({ day: d, info: getIranianDayInfo(d) }))
      .filter(({ info }) => info.holidays.some((h) => h.category !== 'WEEKEND'));
  }, [days, currentMonth]);

  const selectedDayInfo = useMemo(
    () => getIranianDayInfo(activeFocusDate),
    [activeFocusDate]
  );

  const weekDays = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];
  const isViewingCurrentMonth = isSameMonth(today, currentMonth);

  return (
    <div
      data-testid="persian-calendar-root"
      data-tehran-today={tehranIsoDate}
      className="bg-white dark:bg-gray-800 rounded-3xl p-3 sm:p-4 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 w-full space-y-2.5"
      dir="rtl"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handlePrevMonth}
          aria-label="ماه قبل"
          className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-colors text-gray-600 dark:text-gray-300"
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-center">
          <div>
            <span className="text-base sm:text-lg font-black text-gray-900 dark:text-white">
              {format(currentMonth, 'MMMM')}
            </span>
            <span className="text-sm font-bold text-gray-500 dark:text-gray-400 mr-1.5 tabular-nums">
              {toPersianDigits(format(currentMonth, 'yyyy'))}
            </span>
          </div>
          {(!isViewingCurrentMonth || (validSelectedDate && !isSameDay(validSelectedDate, today))) && (
            <button
              type="button"
              data-testid="persian-calendar-today-btn"
              onClick={handleGoToday}
              className="px-2 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 text-[11px] font-black transition-colors"
            >
              امروز
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleNextMonth}
          aria-label="ماه بعد"
          className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-colors text-gray-600 dark:text-gray-300"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
      </div>

      {/* Week days */}
      <div className="grid grid-cols-7">
        {weekDays.map((day, idx) => (
          <div
            key={day}
            className={cn(
              'text-center text-xs font-black py-1.5',
              idx === 6 ? 'text-rose-500 dark:text-rose-400' : 'text-gray-400 dark:text-gray-500'
            )}
          >
            {day}
          </div>
        ))}
      </div>

      {/* Days grid */}
      <div className="grid grid-cols-7 gap-y-1 gap-x-0.5">
        {days.map((day) => {
          const isSelected = Boolean(validSelectedDate && isSameDay(day, validSelectedDate));
          const isCurrentMonth = isSameMonth(day, currentMonth);
          const isTodayDate = isSameDay(day, today);
          const dayInfo = getIranianDayInfo(day);

          const jalaliIsoKey = dayInfo.jalaliKey.replace(/\//g, '-');
          const dayEvents = [
            ...(eventsByDate.get(dayInfo.tehranIsoDate) || []),
            ...(eventsByDate.get(jalaliIsoKey) || []),
          ];

          const isOfficialHoliday = dayInfo.isHoliday || dayEvents.some((e) => e.type === 'holiday');
          const hasNonWeekendHoliday = dayInfo.holidays.some((h) => h.category !== 'WEEKEND');
          const tooltipText = dayInfo.primaryLabel
            ? `${toPersianDigits(dayInfo.jalaliKey)} — ${dayInfo.primaryLabel}`
            : toPersianDigits(dayInfo.jalaliKey);

          return (
            <div
              key={dayInfo.tehranIsoDate}
              className="flex flex-col items-center justify-start h-10"
            >
              <button
                type="button"
                data-testid={`calendar-day-${dayInfo.tehranIsoDate}`}
                data-jalali-date={dayInfo.jalaliKey}
                data-holiday={isOfficialHoliday ? 'true' : 'false'}
                data-holiday-label={dayInfo.primaryLabel || ''}
                title={tooltipText}
                aria-label={tooltipText}
                onClick={() => handleSelectDate(day)}
                className={cn(
                  'relative w-8 h-8 rounded-full flex items-center justify-center text-xs sm:text-sm font-bold transition-all tabular-nums',
                  isSelected
                    ? isOfficialHoliday
                      ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                      : 'bg-teal-600 text-white shadow-md shadow-teal-600/30'
                    : isTodayDate
                      ? 'bg-teal-50 dark:bg-teal-900/50 text-teal-700 dark:text-teal-300 ring-1 ring-teal-500/60'
                      : isOfficialHoliday
                        ? isCurrentMonth
                          ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20'
                          : 'text-rose-300 dark:text-rose-800/70'
                        : isCurrentMonth
                          ? 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700'
                          : 'text-gray-300 dark:text-gray-600'
                )}
              >
                {toPersianDigits(format(day, 'd'))}
                {hasNonWeekendHoliday && !isSelected && isCurrentMonth && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-rose-500"
                  />
                )}
              </button>

              {/* Event / Appointment Dots */}
              {dayEvents.length > 0 && !isSelected && (
                <div className="flex gap-0.5 mt-0.5">
                  {dayEvents.slice(0, 3).map((e, i) => (
                    <div
                      key={i}
                      className={cn(
                        'w-1 h-1 rounded-full',
                        e.type === 'warning'
                          ? 'bg-amber-500'
                          : e.type === 'holiday'
                            ? 'bg-rose-500'
                            : e.type === 'success'
                              ? 'bg-emerald-500'
                              : 'bg-teal-500'
                      )}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Selected Day Iranian Official Holiday / Occasion Banner */}
      <div
        data-testid="persian-calendar-day-banner"
        className={cn(
          'rounded-2xl px-3 py-2 text-xs flex flex-col gap-1 border',
          selectedDayInfo.isHoliday
            ? 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
            : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-700/60 text-slate-700 dark:text-slate-300'
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-black flex items-center gap-1.5">
            <CalendarCheck2 className="w-3.5 h-3.5 shrink-0" />
            <span>{format(activeFocusDate, 'EEEE d MMMM yyyy')}</span>
          </span>
          {selectedDayInfo.hijriLabel && (
            <span className="text-[10px] font-bold opacity-75">{selectedDayInfo.hijriLabel}</span>
          )}
        </div>
        <p className="text-[11px] font-bold">
          {selectedDayInfo.primaryLabel
            ? `${selectedDayInfo.isHoliday ? 'تعطیل رسمی: ' : 'مناسبت: '}${selectedDayInfo.primaryLabel}`
            : 'روز کاری کلینیک (بدون تعطیلی رسمی)'}
        </p>

        {monthHolidays.length > 0 && (
          <div className="pt-1 mt-0.5 border-t border-black/5 dark:border-white/10 flex flex-wrap gap-1.5">
            {monthHolidays.slice(0, 4).map(({ day, info }) => (
              <button
                key={info.jalaliKey}
                type="button"
                onClick={() => handleSelectDate(day)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/80 dark:bg-slate-800/80 text-[10px] font-bold text-rose-700 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/50 hover:bg-rose-100/70 transition-colors"
              >
                <Sparkles className="w-2.5 h-2.5 shrink-0" />
                <span>{toPersianDigits(info.jalaliDay)} {format(day, 'MMMM')}:</span>
                <span className="truncate max-w-[140px]">
                  {info.holidays.filter((h) => h.category !== 'WEEKEND').map((h) => h.title).join('، ')}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
