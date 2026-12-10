cat << 'INNER_EOF' > src/pages/Appointments.tsx
import React, { useState, useMemo } from 'react';
import { useAppStore } from '../store';
import { Calendar as CalendarIcon, Plus, ChevronRight, ChevronLeft, Clock, MoreVertical, Globe, User, Phone, List, LayoutGrid, Search, Filter, FileText, UserPlus, FileSignature, CheckCircle2 } from 'lucide-react';
import { format, addDays, subDays } from 'date-fns-jalali';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { AddAppointmentModal } from '../components/AddAppointmentModal';
import { WaitlistModal } from '../components/WaitlistModal';
import { PersianCalendar } from '../components/PersianCalendar';
import { Link, useNavigate } from 'react-router-dom';

export default function Appointments() {
  const { appointments, patients, updateAppointmentStatus, waitlist, addPatient } = useAppStore();
  const navigate = useNavigate();
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isWaitlistOpen, setIsWaitlistOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'LIST' | 'UNIT'>('LIST');
  const [isCalendarExpanded, setIsCalendarExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'BOOKED' | 'ARRIVED' | 'IN_UNIT' | 'TREATED' | 'PENDING_PAYMENT' | 'COMPLETED' | 'CANCELLED_NO_SHOW'>('ALL');

  const handlePrevDay = () => setSelectedDate(subDays(selectedDate, 1));
  const handleNextDay = () => setSelectedDate(addDays(selectedDate, 1));
  const handleToday = () => setSelectedDate(new Date());

  const todayAppointments = useMemo(() => {
    let filtered = appointments.filter(a => {
      const apptDate = new Date(a.date);
      return apptDate.getDate() === selectedDate.getDate() &&
             apptDate.getMonth() === selectedDate.getMonth() &&
             apptDate.getFullYear() === selectedDate.getFullYear();
    });

    if (activeFilter !== 'ALL') {
      if (activeFilter === 'CANCELLED_NO_SHOW') {
        filtered = filtered.filter(a => a.status === 'CANCELLED' || a.status === 'NO_SHOW');
      } else {
        filtered = filtered.filter(a => a.status === activeFilter);
      }
    }

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(a => {
        const patient = patients.find(p => p.id === a.patientId);
        const nameMatch = patient 
          ? \`\${patient.firstName} \${patient.lastName}\`.toLowerCase().includes(query)
          : a.tempPatient 
            ? \`\${a.tempPatient.firstName} \${a.tempPatient.lastName}\`.toLowerCase().includes(query)
            : false;
        const phoneMatch = patient?.mobile.includes(query) || a.tempPatient?.mobile?.includes(query);
        return nameMatch || phoneMatch;
      });
    }

    return filtered.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [appointments, selectedDate, activeFilter, searchQuery, patients]);

  const units = ['BLUE', 'YELLOW', 'PURPLE'];
  const unitNames: Record<string, string> = { 'BLUE': 'یونیت آبی', 'YELLOW': 'یونیت زرد', 'PURPLE': 'یونیت بنفش', 'NONE': 'بدون یونیت' };
  
  const getUnitAppointments = (unitId: string) => {
    return todayAppointments.filter(a => a.unitId === unitId);
  };

  const calendarEvents = appointments.map(a => {
    let type: 'normal' | 'warning' | 'success' = 'normal';
    if (a.status === 'NO_SHOW' || a.status === 'CANCELLED') type = 'warning';
    if (a.status === 'COMPLETED' || a.status === 'TREATED') type = 'success';
    
    return {
      date: new Date(a.date).toISOString().split('T')[0],
      type
    };
  });

  const handleCreatePatient = (appt: any) => {
    if (!appt.tempPatient) return;
    triggerHaptic('success');
    const newPatient = {
      firstName: appt.tempPatient.firstName,
      lastName: appt.tempPatient.lastName,
      mobile: appt.tempPatient.mobile || '',
      nationalId: '',
      gender: 'UNKNOWN',
      birthDate: '',
      medicalHistory: {
        bloodType: 'UNKNOWN',
        allergies: [],
        conditions: [],
        medications: []
      }
    };
    // Normally you'd want the store to return the newly created ID, but for now we navigate to patients page
    navigate('/patients');
  };

  return (
    <div className="pb-24 pt-4 px-4 max-w-5xl mx-auto h-full flex flex-col gap-4">
      
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">نوبت‌دهی</h2>
          <button 
            onClick={() => { triggerHaptic('light'); setIsSearchOpen(!isSearchOpen); }}
            className={cn("p-2 rounded-xl transition-colors", isSearchOpen ? "bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-400" : "bg-gray-100 hover:bg-gray-200 text-gray-600 dark:bg-gray-800 dark:text-gray-400")}
          >
            <Search className="w-5 h-5" />
          </button>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <Link to="/online-booking" onClick={() => triggerHaptic('light')} className="flex items-center gap-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/30 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-400 px-4 py-2.5 rounded-xl font-bold transition-colors justify-center">
            <Globe className="w-5 h-5 text-indigo-500" />
            نوبت آنلاین
          </Link>
          <button 
            onClick={() => { triggerHaptic('success'); setIsModalOpen(true); }}
            className="flex items-center gap-2 bg-teal-600 hover:bg-teal-700 text-white px-5 py-2.5 rounded-xl font-medium transition-all shadow-lg shadow-teal-600/20 w-full sm:w-auto justify-center"
          >
            <Plus className="w-5 h-5 text-white" />
            ثبت نوبت
          </button>
        </div>
      </div>

      {/* Search Bar */}
      {isSearchOpen && (
        <div className="relative">
          <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input 
            type="text" 
            placeholder="جستجوی نام یا موبایل بیمار..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white dark:bg-gray-800 border-none rounded-2xl py-3.5 pr-12 pl-4 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 focus:ring-2 focus:ring-teal-500 text-sm font-medium"
          />
        </div>
      )}

      {/* Filter Chips */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'ALL', label: 'همه نوبت‌ها' },
          { id: 'BOOKED', label: 'در انتظار' },
          { id: 'ARRIVED', label: 'پذیرش شده' },
          { id: 'IN_UNIT', label: 'درمانگاه' },
          { id: 'TREATED', label: 'درمان شده' },
          { id: 'PENDING_PAYMENT', label: 'صندوق' },
          { id: 'COMPLETED', label: 'بایگانی' },
          { id: 'CANCELLED_NO_SHOW', label: 'کنسل/غایب' },
        ].map(filter => (
          <button
            key={filter.id}
            onClick={() => { triggerHaptic('light'); setActiveFilter(filter.id as any); }}
            className={cn(
              "px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors border",
              activeFilter === filter.id 
                ? "bg-gray-900 text-white border-gray-900 dark:bg-white dark:text-gray-900 dark:border-white" 
                : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-700"
            )}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {/* Date Navigation & Collapsible Calendar */}
      <div className="bg-white dark:bg-gray-800 rounded-3xl p-4 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={() => { triggerHaptic('light'); handlePrevDay(); }} className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 transition-colors">
              <ChevronRight className="w-6 h-6" />
            </button>
            <button 
              onClick={() => setIsCalendarExpanded(!isCalendarExpanded)}
              className="flex flex-col items-center min-w-[140px] px-4 py-1 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-xl transition-colors cursor-pointer"
            >
              <span className="text-sm font-medium text-teal-600 dark:text-teal-400 mb-1">
                {format(selectedDate, 'EEEE')}
              </span>
              <span className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                {toPersianDigits(format(selectedDate, 'd MMMM yyyy'))}
                <ChevronLeft className={cn("w-4 h-4 transition-transform text-gray-400", isCalendarExpanded ? "rotate-90" : "-rotate-90")} />
              </span>
            </button>
            <button onClick={() => { triggerHaptic('light'); handleNextDay(); }} className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 transition-colors">
              <ChevronLeft className="w-6 h-6" />
            </button>
          </div>
          
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex bg-gray-100 dark:bg-gray-700 p-1 rounded-xl">
              <button 
                onClick={() => { triggerHaptic('light'); setViewMode('LIST'); }}
                className={cn("p-2 rounded-lg flex items-center justify-center transition-all", viewMode === 'LIST' ? "bg-white dark:bg-gray-800 shadow text-teal-600" : "text-gray-500 hover:text-gray-900")}
              >
                <List className="w-4 h-4" />
              </button>
              <button 
                onClick={() => { triggerHaptic('light'); setViewMode('UNIT'); }}
                className={cn("p-2 rounded-lg flex items-center justify-center transition-all", viewMode === 'UNIT' ? "bg-white dark:bg-gray-800 shadow text-teal-600" : "text-gray-500 hover:text-gray-900")}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
            <button 
              onClick={() => { triggerHaptic('light'); handleToday(); }}
              className="px-4 py-2 bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-xl text-sm font-medium transition-colors"
            >
              امروز
            </button>
          </div>
        </div>
        
        {isCalendarExpanded && (
          <div className="pt-4 border-t border-gray-100 dark:border-gray-700 mt-2">
            <PersianCalendar 
              selectedDate={selectedDate} 
              onSelectDate={(date) => {
                setSelectedDate(date);
                setIsCalendarExpanded(false);
              }} 
              events={calendarEvents as any}
            />
          </div>
        )}
      </div>

      {/* Appointment List */}
      <div className="flex-1 overflow-auto no-scrollbar">
        {viewMode === 'LIST' ? (
          <div className="space-y-3 pb-8">
            {todayAppointments.length === 0 ? (
               <div className="text-center py-20 bg-white/50 dark:bg-gray-800/50 rounded-3xl border border-dashed border-gray-200 dark:border-gray-700">
                 <div className="w-16 h-16 bg-gray-50 dark:bg-gray-800 rounded-full flex items-center justify-center mx-auto mb-4">
                   <CalendarIcon className="w-8 h-8 text-gray-400" />
                 </div>
                 <p className="text-lg font-bold text-gray-900 dark:text-white mb-2">نوبتی یافت نشد</p>
                 <p className="text-gray-500">برای این روز و فیلتر انتخابی، هیچ نوبتی در سیستم ثبت نشده است.</p>
               </div>
            ) : (
              todayAppointments.map((appt) => {
                const patient = patients.find(p => p.id === appt.patientId);
                const time = format(new Date(appt.date), 'HH:mm');
                
                return (
                  <div key={appt.id} className="group flex flex-col bg-white dark:bg-gray-800 p-4 rounded-3xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 hover:shadow-md transition-all">
                    <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center w-full">
                      
                      {/* Time & Unit Box */}
                      <div className="flex sm:flex-col items-center justify-between sm:justify-center w-full sm:w-28 sm:border-l border-gray-100 dark:border-gray-700 shrink-0 pb-3 sm:pb-0 border-b sm:border-b-0">
                        <div className="flex flex-col items-center sm:gap-1">
                          <span className="text-2xl font-bold text-gray-900 dark:text-white font-mono">{toPersianDigits(time)}</span>
                          <span className="text-xs font-medium text-gray-400 flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {toPersianDigits(appt.durationMinutes)} دقیقه
                          </span>
                        </div>
                        <span className={cn(
                          "mt-0 sm:mt-3 flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium",
                          appt.unitId === 'BLUE' ? "bg-blue-50 text-blue-600" :
                          appt.unitId === 'YELLOW' ? "bg-yellow-50 text-yellow-600" :
                          appt.unitId === 'PURPLE' ? "bg-purple-50 text-purple-600" :
                          "bg-gray-50 text-gray-600"
                        )}>
                          <User className="w-3.5 h-3.5" />
                          {appt.unitId === 'NONE' ? 'بدون یونیت' : unitNames[appt.unitId]?.replace('یونیت ', '')}
                        </span>
                      </div>
                      
                      {/* Patient Info */}
                      <div className="flex-1 min-w-0 flex flex-col w-full">
                        <div className="flex items-center justify-between mb-2">
                          <Link to={patient ? \`/patients?id=\${patient.id}\` : '#'} className="font-bold text-lg text-gray-900 dark:text-white truncate hover:text-teal-600 transition-colors flex items-center gap-2">
                            {patient 
                               ? \`\${patient.firstName} \${patient.lastName}\`
                               : appt.tempPatient 
                                 ? \`\${appt.tempPatient.firstName} \${appt.tempPatient.lastName} (بدون پرونده)\`
                                : 'بیمار ناشناس'}
                            {patient && patient.medicalHistory.allergies.length > 0 && (
                              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" title="دارای آلرژی ثبت شده"></span>
                            )}
                          </Link>
                          
                          <span className={cn(
                            "px-3 py-1.5 text-xs font-bold rounded-xl shrink-0 flex items-center gap-1.5",
                            appt.status === 'BOOKED' ? "bg-amber-100 text-amber-700" :
                            appt.status === 'CONFIRMED' ? "bg-blue-100 text-blue-700" :
                            appt.status === 'ARRIVED' ? "bg-teal-100 text-teal-700" :
                            appt.status === 'IN_UNIT' ? "bg-purple-100 text-purple-700" :
                            appt.status === 'TREATED' ? "bg-green-100 text-green-700" :
                            appt.status === 'PENDING_PAYMENT' ? "bg-orange-100 text-orange-700" :
                            appt.status === 'COMPLETED' ? "bg-gray-200 text-gray-700" :
                            "bg-red-50 text-red-600"
                          )}>
                            {appt.status === 'COMPLETED' && <CheckCircle2 className="w-3.5 h-3.5" />}
                            {appt.status === 'BOOKED' ? 'در انتظار' :
                             appt.status === 'CONFIRMED' ? 'تایید شده' :
                             appt.status === 'ARRIVED' ? 'پذیرش شده' :
                             appt.status === 'IN_UNIT' ? 'درمانگاه' :
                             appt.status === 'TREATED' ? 'درمان شده' :
                             appt.status === 'PENDING_PAYMENT' ? 'صندوق' : 
                             appt.status === 'COMPLETED' ? 'تسویه و بایگانی' : 
                             appt.status === 'CANCELLED' ? 'کنسل شده' : 
                             appt.status === 'NO_SHOW' ? 'عدم حضور' : appt.status}
                          </span>
                        </div>
                        
                        <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600 dark:text-gray-400">
                          {patient ? (
                            <span className="flex items-center gap-1.5" dir="ltr">
                              <Phone className="w-4 h-4 text-gray-400" />
                              {toPersianDigits(patient.mobile)}
                            </span>
                          ) : appt.tempPatient?.mobile ? (
                            <span className="flex items-center gap-1.5" dir="ltr">
                              <Phone className="w-4 h-4 text-gray-400" />
                              {toPersianDigits(appt.tempPatient.mobile)}
                            </span>
                          ) : null}
                          <span className="flex items-center gap-1.5 bg-gray-50 dark:bg-gray-700/50 px-2 py-1 rounded-lg">
                            <span className="w-1.5 h-1.5 rounded-full bg-teal-500"></span>
                            {appt.type}
                          </span>
                        </div>
                      </div>

                      {/* Actions & Status Updates */}
                      <div className="w-full sm:w-auto flex flex-col gap-2 pt-3 sm:pt-0 mt-3 sm:mt-0 border-t sm:border-t-0 border-gray-100 dark:border-gray-700 justify-end">
                        {!patient && appt.tempPatient && (
                          <button 
                            onClick={() => handleCreatePatient(appt)}
                            className="flex items-center justify-center gap-2 w-full sm:w-auto bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 px-4 py-2 rounded-xl text-sm font-bold transition-colors"
                          >
                            <UserPlus className="w-4 h-4" />
                            تشکیل پرونده
                          </button>
                        )}
                        <div className="relative">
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
                          <button className="flex items-center justify-center w-full sm:w-auto gap-1 text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-900/30 px-4 py-2 rounded-xl hover:bg-teal-100 dark:hover:bg-teal-900/50 transition-colors text-sm font-bold">
                            بروزرسانی وضعیت
                            <ChevronLeft className="w-4 h-4 -rotate-90" />
                          </button>
                        </div>
                      </div>

                    </div>
                    
                    {/* Stage Tracking Bar (Progress) */}
                    {appt.status !== 'CANCELLED' && appt.status !== 'NO_SHOW' && (
                      <div className="mt-4 pt-4 border-t border-gray-50 dark:border-gray-700/50">
                        <div className="flex items-center justify-between text-[10px] font-bold text-gray-400 relative">
                          <div className="absolute top-1/2 left-0 right-0 h-0.5 bg-gray-100 dark:bg-gray-700 -z-10 -translate-y-1/2"></div>
                          <div className="absolute top-1/2 right-0 h-0.5 bg-teal-500 -z-10 -translate-y-1/2 transition-all duration-500" 
                               style={{ width: 
                                appt.status === 'BOOKED' ? '10%' : 
                                appt.status === 'CONFIRMED' ? '30%' : 
                                appt.status === 'ARRIVED' ? '50%' : 
                                appt.status === 'IN_UNIT' ? '70%' : 
                                (appt.status === 'TREATED' || appt.status === 'CONSULTATION_ONLY') ? '85%' : 
                                appt.status === 'PENDING_PAYMENT' ? '90%' : 
                                appt.status === 'COMPLETED' ? '100%' : '0%' 
                               }}></div>
                          
                          {['رزرو', 'پذیرش', 'یونیت', 'درمان', 'صندوق', 'پایان'].map((stage, idx) => {
                            const stageStatuses = {
                              'رزرو': ['BOOKED', 'CONFIRMED'],
                              'پذیرش': ['ARRIVED'],
                              'یونیت': ['IN_UNIT'],
                              'درمان': ['TREATED', 'CONSULTATION_ONLY'],
                              'صندوق': ['PENDING_PAYMENT'],
                              'پایان': ['COMPLETED']
                            };
                            
                            const isPast = (appt.status === 'COMPLETED') || 
                                         (appt.status === 'PENDING_PAYMENT' && idx < 5) || 
                                         ((appt.status === 'TREATED' || appt.status === 'CONSULTATION_ONLY') && idx < 4) ||
                                         (appt.status === 'IN_UNIT' && idx < 3) ||
                                         (appt.status === 'ARRIVED' && idx < 2) ||
                                         (appt.status === 'CONFIRMED' && idx < 1);
                                         
                            const isCurrent = stageStatuses[stage as keyof typeof stageStatuses].includes(appt.status);

                            return (
                              <div key={stage} className="flex flex-col items-center gap-1.5 bg-white dark:bg-gray-800 px-1">
                                <div className={cn(
                                  "w-3 h-3 rounded-full border-2 transition-colors",
                                  isCurrent ? "border-teal-500 bg-white dark:bg-gray-800" :
                                  isPast ? "border-teal-500 bg-teal-500" :
                                  "border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800"
                                )}></div>
                                <span className={cn(isCurrent ? "text-teal-600 dark:text-teal-400" : isPast ? "text-gray-600 dark:text-gray-300" : "text-gray-400")}>
                                  {stage}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="flex gap-4 h-full overflow-x-auto snap-x snap-mandatory pb-4 pt-2">
            {units.map((unitId) => {
              const unitAppts = getUnitAppointments(unitId);
              return (
                <div key={unitId} className="min-w-[300px] w-full max-w-[360px] snap-center flex flex-col h-full bg-white dark:bg-gray-800 rounded-3xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10">
                  <div className={cn("p-4 rounded-t-3xl border-b",
                    unitId === 'BLUE' ? "bg-blue-50/50 border-blue-100 dark:bg-blue-900/10 dark:border-blue-900/30" :
                    unitId === 'YELLOW' ? "bg-yellow-50/50 border-yellow-100 dark:bg-yellow-900/10 dark:border-yellow-900/30" :
                    "bg-purple-50/50 border-purple-100 dark:bg-purple-900/10 dark:border-purple-900/30"
                  )}>
                    <h3 className="font-bold text-gray-900 dark:text-white flex items-center justify-between">
                      {unitNames[unitId]}
                      <span className="text-xs px-2 py-1 bg-white dark:bg-gray-800 rounded-lg shadow-sm font-medium">
                        {toPersianDigits(unitAppts.length)} نوبت
                      </span>
                    </h3>
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {unitAppts.length === 0 ? (
                      <p className="text-center text-sm text-gray-500 py-10">نوبتی در این یونیت ثبت نشده است.</p>
                    ) : (
                      unitAppts.map(appt => {
                        const patient = patients.find(p => p.id === appt.patientId);
                        const time = format(new Date(appt.date), 'HH:mm');
                        return (
                          <div key={appt.id} className="bg-gray-50 dark:bg-gray-900 p-3 rounded-2xl border border-gray-100 dark:border-gray-800 group hover:shadow-md transition-all">
                            <div className="flex items-start justify-between mb-2">
                              <span className="font-bold text-lg font-mono text-gray-900 dark:text-white">{toPersianDigits(time)}</span>
                              <span className={cn(
                                "px-2 py-1 text-[10px] font-bold rounded-md",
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
                            </div>
                            <Link to={patient ? \`/patients?id=\${patient.id}\` : '#'} className="font-bold text-sm text-gray-900 dark:text-white truncate block hover:text-teal-600 transition-colors mb-1">
                              {patient ? \`\${patient.firstName} \${patient.lastName}\` : appt.tempPatient ? \`\${appt.tempPatient.firstName} \${appt.tempPatient.lastName}\` : 'ناشناس'}
                            </Link>
                            <p className="text-xs text-gray-500 mb-3 truncate">{appt.type}</p>
                            
                            <div className="relative">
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
                              <button className="w-full text-center text-xs font-bold text-teal-600 bg-white dark:bg-gray-800 border border-teal-100 dark:border-teal-900/50 py-1.5 rounded-xl hover:bg-teal-50 transition-colors">
                                بروزرسانی
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      
      {isModalOpen && <AddAppointmentModal onClose={() => setIsModalOpen(false)} />}
      {isWaitlistOpen && <WaitlistModal onClose={() => setIsWaitlistOpen(false)} />}
    </div>
  );
}
INNER_EOF
