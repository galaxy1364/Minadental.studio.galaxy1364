import re

with open('src/pages/Appointments.tsx', 'r') as f:
    content = f.read()

# Add expandedApptId state
state_search = r"const \[activeFilter, setActiveFilter\].*?;\n"
state_replace = r"""const [activeFilter, setActiveFilter] = useState<'ALL' | 'BOOKED' | 'ARRIVED' | 'IN_UNIT' | 'TREATED' | 'PENDING_PAYMENT' | 'COMPLETED' | 'CANCELLED_NO_SHOW'>('ALL');
  const [expandedApptId, setExpandedApptId] = useState<string | null>(null);
"""
content = re.sub(state_search, state_replace, content, flags=re.DOTALL)

# Rewrite header row calendar logic
header_search = r'<div className="flex items-center bg-gray-100 dark:bg-gray-800 rounded-lg p-0.5">.*?<button onClick=\{.*?handlePrevDay\(\); \}\}.*?</button>.*?<button.*?onClick=\{.*?setIsCalendarExpanded\(true\)\}.*?</button>.*?<button onClick=\{.*?handleNextDay\(\); \}\}.*?</button>.*?</div>'

header_replace = r"""<div className="relative flex items-center bg-gray-100 dark:bg-gray-800 rounded-lg p-0.5">
            <button onClick={() => { triggerHaptic('light'); handlePrevDay(); }} className="p-1 sm:p-1.5 rounded-md hover:bg-white dark:hover:bg-gray-700 text-gray-600 transition-colors">
              <ChevronRight className="w-4 h-4" />
            </button>
            <button 
              onClick={() => setIsCalendarExpanded(!isCalendarExpanded)}
              className="px-2 py-1 text-xs sm:text-sm font-bold text-gray-800 dark:text-gray-200 hover:bg-white dark:hover:bg-gray-700 rounded-md transition-colors flex items-center gap-1"
            >
              {toPersianDigits(format(selectedDate, 'd MMM'))}
              <CalendarIcon className="w-3.5 h-3.5 text-teal-600" />
            </button>
            <button onClick={() => { triggerHaptic('light'); handleNextDay(); }} className="p-1 sm:p-1.5 rounded-md hover:bg-white dark:hover:bg-gray-700 text-gray-600 transition-colors">
              <ChevronLeft className="w-4 h-4" />
            </button>
            {isCalendarExpanded && (
              <div className="absolute top-full right-0 mt-2 w-72 z-50">
                <div className="fixed inset-0 z-40" onClick={() => setIsCalendarExpanded(false)} />
                <div className="relative z-50">
                  <PersianCalendar 
                    selectedDate={selectedDate} 
                    onSelectDate={(date) => { 
                      triggerHaptic('light'); 
                      setSelectedDate(date); 
                      setIsCalendarExpanded(false); 
                    }} 
                    events={calendarEvents} 
                  />
                </div>
              </div>
            )}
          </div>"""

content = re.sub(header_search, header_replace, content, flags=re.DOTALL)

# Compact the filters
filter_search = r'\{id: \'ALL\', label: \'همه\' \}.*?\} \)\}'
filter_replace = r"""{[
          { id: 'ALL', label: 'همه' },
          { id: 'BOOKED', label: 'در انتظار' },
          { id: 'ARRIVED', label: 'پذیرش' },
          { id: 'IN_UNIT', label: 'درمانگاه' },
          { id: 'TREATED', label: 'درمان شده' },
          { id: 'PENDING_PAYMENT', label: 'صندوق' },
          { id: 'COMPLETED', label: 'بایگانی' },
          { id: 'CANCELLED_NO_SHOW', label: 'کنسل' },
        ].map(filter => (
          <button
            key={filter.id}
            onClick={() => { triggerHaptic('light'); setActiveFilter(filter.id as any); }}
            className={cn(
              "px-2 py-1 rounded-md text-[10px] sm:text-xs font-bold whitespace-nowrap transition-colors border flex-shrink-0",
              activeFilter === filter.id 
                ? "bg-gray-900 text-white border-gray-900 dark:bg-white dark:text-gray-900 dark:border-white" 
                : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-700"
            )}
          >
            {filter.label}
          </button>
        ))}"""

# Replace the specific mapping function of filters
content = re.sub(r'\{\[\n.*?\{ id: \'ALL\', label: \'همه\' \},.*?\].map\(filter => \(.*?\n\s*\}\)\)\}', filter_replace, content, flags=re.DOTALL)

# Add flex-nowrap overflow-x-auto to filters container
content = re.sub(r'<div className="flex flex-wrap items-center gap-1\.5 sm:gap-2">', r'<div className="flex flex-nowrap overflow-x-auto items-center gap-1.5 sm:gap-2 pb-1 no-scrollbar">', content)
content = re.sub(r'<div className="flex flex-wrap items-center gap-2">', r'<div className="flex flex-nowrap overflow-x-auto items-center gap-2 pb-1 no-scrollbar">', content)

# Replace the List mode appointment rendering
list_appt_search = r'<div key=\{appt\.id\} className="flex gap-2 sm:gap-4 group">.*?</div>\s*</div>\s*</div>\s*\);\s*\}\)\s*\}\)\s*\}'
list_appt_replace = r"""
                        const isExpanded = expandedApptId === appt.id;
                        return (
                          <div 
                            key={appt.id} 
                            className="flex flex-col gap-1 group bg-white dark:bg-gray-800/80 rounded-xl border border-gray-100 dark:border-gray-800 p-2 cursor-pointer hover:border-teal-200 dark:hover:border-teal-800 transition-colors shadow-sm" 
                            onClick={() => { triggerHaptic('light'); setExpandedApptId(isExpanded ? null : appt.id); }}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-sm text-gray-900 dark:text-white font-mono w-12 text-center bg-gray-50 dark:bg-gray-700/50 rounded-md py-0.5 border border-gray-100 dark:border-gray-700">{toPersianDigits(time)}</span>
                                <div className="flex flex-col">
                                  <Link to={patient ? `/patients?id=${patient.id}` : '#'} onClick={(e) => e.stopPropagation()} className="font-bold text-sm text-gray-900 dark:text-white hover:text-teal-600 transition-colors">
                                    {patient ? `${patient.firstName} ${patient.lastName}` : appt.tempPatient ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}` : 'ناشناس'}
                                  </Link>
                                  <span className="text-[10px] text-gray-500">{appt.type}</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className={cn(
                                  "px-2 py-0.5 text-[10px] font-bold rounded-md whitespace-nowrap",
                                  appt.status === 'BOOKED' ? "bg-amber-100 text-amber-700" :
                                  appt.status === 'CONFIRMED' ? "bg-blue-100 text-blue-700" :
                                  appt.status === 'ARRIVED' ? "bg-teal-100 text-teal-700" :
                                  appt.status === 'IN_UNIT' ? "bg-purple-100 text-purple-700" :
                                  appt.status === 'TREATED' ? "bg-green-100 text-green-700" :
                                  appt.status === 'PENDING_PAYMENT' ? "bg-orange-100 text-orange-700" :
                                  "bg-gray-200 text-gray-700"
                                )}>
                                  {appt.status === 'BOOKED' ? 'در انتظار' :
                                   appt.status === 'CONFIRMED' ? 'تایید شده' :
                                   appt.status === 'ARRIVED' ? 'پذیرش شده' :
                                   appt.status === 'IN_UNIT' ? 'درمانگاه' :
                                   appt.status === 'TREATED' ? 'درمان شده' :
                                   appt.status === 'PENDING_PAYMENT' ? 'صندوق' : appt.status}
                                </span>
                                <div className={cn("w-1.5 h-8 rounded-full", 
                                  appt.unitId === 'BLUE' ? "bg-blue-500" : 
                                  appt.unitId === 'YELLOW' ? "bg-yellow-500" : 
                                  appt.unitId === 'PURPLE' ? "bg-purple-500" : "bg-gray-300"
                                )} />
                              </div>
                            </div>
                            
                            {isExpanded && (
                               <div className="mt-2 pt-2 border-t border-gray-100 dark:border-gray-700 grid grid-cols-1 sm:grid-cols-2 gap-2" onClick={e => e.stopPropagation()}>
                                  <div className="flex items-center gap-2">
                                    <div className="relative w-full">
                                      <select
                                        className="opacity-0 absolute inset-0 w-full h-full cursor-pointer z-10"
                                        value={appt.status}
                                        onChange={(e) => {
                                          triggerHaptic('light');
                                          updateAppointmentStatus(appt.id, e.target.value as any);
                                        }}
                                        dir="rtl"
                                      >
                                        <option value="BOOKED">در انتظار</option>
                                        <option value="CONFIRMED">تایید شده</option>
                                        <option value="ARRIVED">پذیرش شده (لابی)</option>
                                        <option value="IN_UNIT">درمانگاه (روی یونیت)</option>
                                        <option value="CONSULTATION_ONLY">فقط مشاوره</option>
                                        <option value="TREATED">درمان انجام شد</option>
                                        <option value="PENDING_PAYMENT">ارجاع به صندوق</option>
                                        <option value="COMPLETED">تسویه و بایگانی</option>
                                        <option value="CANCELLED">کنسل شده</option>
                                        <option value="NO_SHOW">عدم حضور</option>
                                      </select>
                                      <button className="w-full text-center text-xs font-bold text-teal-600 bg-teal-50 dark:bg-teal-900/20 border border-teal-100 dark:border-teal-900/50 py-1.5 rounded-lg hover:bg-teal-100 transition-colors">
                                        تغییر وضعیت
                                      </button>
                                    </div>
                                    <button className="w-full text-center text-xs font-bold text-gray-600 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 py-1.5 rounded-lg hover:bg-gray-100 transition-colors">
                                      ویرایش نوبت
                                    </button>
                                  </div>
                               </div>
                            )}
                          </div>
                        );
                      })
            )}
"""

content = re.sub(r'<div key=\{appt\.id\} className="flex gap-2 sm:gap-4 group">.*?\}\)\s*\}', list_appt_replace, content, flags=re.DOTALL)

with open('src/pages/Appointments.tsx', 'w') as f:
    f.write(content)

