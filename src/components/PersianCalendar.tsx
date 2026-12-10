import React, { useState } from 'react';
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
  isToday 
} from 'date-fns-jalali';
import { ChevronRight, ChevronLeft } from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';

interface PersianCalendarProps {
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  events?: { date: string; type?: 'normal' | 'warning' | 'success' | 'holiday' }[];
}

export function PersianCalendar({ selectedDate, onSelectDate, events = [] }: PersianCalendarProps) {
  const [currentMonth, setCurrentMonth] = useState(startOfMonth(selectedDate));

  const handlePrevMonth = () => {
    triggerHaptic('light');
    setCurrentMonth(subMonths(currentMonth, 1));
  };
  
  const handleNextMonth = () => {
    triggerHaptic('light');
    setCurrentMonth(addMonths(currentMonth, 1));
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

  const dateFormat = 'd';
  const days = eachDayOfInterval({
    start: startDate,
    end: endDate
  });

  const weekDays = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

  const hasEventOnDate = (date: Date) => {
    const formattedDate = format(date, 'yyyy-MM-dd');
    return events.filter(e => e.date.startsWith(formattedDate));
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-3xl p-3 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 w-full" dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <button 
          onClick={handlePrevMonth}
          className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-colors text-gray-600 dark:text-gray-400"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
        <div className="text-center">
          <span className="text-lg font-bold text-gray-900 dark:text-white">
            {format(currentMonth, 'MMMM')}
          </span>
          <span className="text-sm font-medium text-gray-500 dark:text-gray-400 mr-2">
            {toPersianDigits(format(currentMonth, 'yyyy'))}
          </span>
        </div>
        <button 
          onClick={handleNextMonth}
          className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-colors text-gray-600 dark:text-gray-400"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
      </div>

      {/* Week days */}
      <div className="grid grid-cols-7 mb-2">
        {weekDays.map((day, idx) => (
          <div 
            key={idx} 
            className={cn(
              "text-center text-xs font-bold py-2",
              idx === 6 ? "text-red-500" : "text-gray-400" // Friday is red
            )}
          >
            {day}
          </div>
        ))}
      </div>

      {/* Days grid */}
      <div className="grid grid-cols-7 gap-y-0.5 gap-x-0.5">
        {days.map((day, dayIdx) => {
          const isSelected = isSameDay(day, selectedDate);
          const isCurrentMonth = isSameMonth(day, currentMonth);
          const isTodayDate = isToday(day);
          const isFriday = day.getDay() === 5; // 5 is Friday in JS Date if week starts on Saturday? Actually getDay() 5 is Friday.
          
          const dayEvents = hasEventOnDate(day);
          
          // Determine if it's a holiday (Friday or marked as holiday in events)
          const isHoliday = isFriday || dayEvents.some(e => e.type === 'holiday');

          return (
            <div 
              key={day.toString()} 
              className="flex flex-col items-center justify-start h-9"
            >
              <button
                onClick={() => handleSelectDate(day)}
                className={cn(
                  "relative w-7 h-7 text-xs rounded-full flex items-center justify-center text-sm font-bold transition-all",
                  isSelected 
                    ? "bg-teal-600 text-white shadow-md shadow-teal-600/30" 
                    : isTodayDate 
                      ? "bg-gray-100 dark:bg-gray-700 text-teal-600 dark:text-teal-400" 
                      : isHoliday 
                        ? isCurrentMonth ? "text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20" : "text-red-300 dark:text-red-800"
                        : isCurrentMonth 
                          ? "text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700" 
                          : "text-gray-300 dark:text-gray-600"
                )}
              >
                {toPersianDigits(format(day, dateFormat))}
              </button>
              
              {/* Event Dots */}
              {dayEvents.length > 0 && !isSelected && (
                <div className="flex gap-0.5 mt-1">
                  {dayEvents.slice(0, 3).map((e, i) => (
                    <div 
                      key={i} 
                      className={cn(
                        "w-1 h-1 rounded-full",
                        e.type === 'warning' ? 'bg-amber-500' :
                        e.type === 'holiday' ? 'bg-red-500' :
                        e.type === 'success' ? 'bg-green-500' :
                        'bg-teal-500'
                      )}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
