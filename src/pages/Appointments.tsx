import React, { useState, useMemo } from 'react';
import { useAppStore } from '../store';
import { Calendar as CalendarIcon, Plus, ChevronRight, ChevronLeft, Clock, MoreVertical, Globe, User, Phone, List, LayoutGrid, Search, Filter, FileText, UserPlus, FileSignature, CheckCircle2, Share2 } from 'lucide-react';
import { format, addDays, subDays } from 'date-fns-jalali';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { AddAppointmentModal } from '../components/AddAppointmentModal';
import { WaitlistModal } from '../components/WaitlistModal';
import { PersianCalendar } from '../components/PersianCalendar';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

export default function Appointments() {
  const {
    appointments,
    patients,
    doctors,
    updateAppointmentStatus,
    convertTempAppointmentToPatient,
    canManageAppointments,
  } = useAppStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    const param = searchParams.get('date');
    if (param) {
      const parsed = new Date(param);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
    return new Date();
  });
  const initialPatientId = searchParams.get('patientId');
  const initialCallerPhone = searchParams.get('callerPhone') || '';
  const [isModalOpen, setIsModalOpen] = useState(() => Boolean(initialPatientId || initialCallerPhone));
  const [prefilledSlot, setPrefilledSlot] = useState<{ unitId?: string; time?: string } | null>(null);
  const [isWaitlistOpen, setIsWaitlistOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'LIST' | 'UNIT' | 'TIMELINE' | 'WEEK'>('LIST');
  const [doctorFilter, setDoctorFilter] = useState<string>('ALL');
  const [isCalendarExpanded, setIsCalendarExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  const [isSearchOpen, setIsSearchOpen] = useState(() => Boolean(searchParams.get('q')));
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'BOOKED' | 'ARRIVED' | 'IN_UNIT' | 'TREATED' | 'PENDING_PAYMENT' | 'COMPLETED' | 'CANCELLED_NO_SHOW'>('ALL');
  const [expandedApptId, setExpandedApptId] = useState<string | null>(null);
  const [convertingApptId, setConvertingApptId] = useState<string | null>(null);

  const handlePrevDay = () => setSelectedDate(subDays(selectedDate, 1));
  const handleNextDay = () => setSelectedDate(addDays(selectedDate, 1));
  const handleToday = () => setSelectedDate(new Date());

  const handleShareAppointment = async (appt: any, patient: any) => {
    triggerHaptic('light');
    const time = format(new Date(appt.date), 'HH:mm');
    const dateStr = format(new Date(appt.date), 'yyyy/MM/dd');
    const pName = patient ? `${patient.firstName} ${patient.lastName}` : appt.tempPatient ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}` : 'ناشناس';
    const trackingLine = appt.trackingCode ? `\nکد پیگیری: ${appt.trackingCode}` : '';
    const text = `نوبت دندانپزشکی مینادنتال\nبیمار: ${pName}\nتاریخ: ${dateStr}\nساعت: ${time}${trackingLine}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'نوبت دندانپزشکی',
          text,
        });
      } catch (err) {
        console.error('Error sharing', err);
      }
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(text).catch(() => {});
    }
  };

  const todayAppointments = useMemo(() => {
    let filtered = appointments.filter(a => {
      const apptDate = new Date(a.date);
      return apptDate.getDate() === selectedDate.getDate() &&
             apptDate.getMonth() === selectedDate.getMonth() &&
             apptDate.getFullYear() === selectedDate.getFullYear();
    });

    if (doctorFilter !== 'ALL') {
      filtered = filtered.filter((a) => a.doctorId === doctorFilter);
    }

    if (activeFilter !== 'ALL') {
      if (activeFilter === 'CANCELLED_NO_SHOW') {
        filtered = filtered.filter(a => a.status === 'CANCELLED' || a.status === 'NO_SHOW');
      } else {
        filtered = filtered.filter(a => a.status === activeFilter);
      }
    }

    if (searchQuery.trim()) {
      const query = searchQuery.trim().toLowerCase();
      filtered = filtered.filter(a => {
        const patient = patients.find(p => p.id === a.patientId);
        const nameMatch = patient 
          ? `${patient.firstName} ${patient.lastName}`.toLowerCase().includes(query)
          : a.tempPatient 
            ? `${a.tempPatient.firstName} ${a.tempPatient.lastName}`.toLowerCase().includes(query)
            : false;
        const phoneMatch = Boolean(patient?.mobile.includes(query) || a.tempPatient?.mobile?.includes(query));
        const trackingMatch = Boolean(a.trackingCode?.toLowerCase().includes(query));
        return nameMatch || phoneMatch || trackingMatch;
      });
    }

    return filtered.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [appointments, selectedDate, doctorFilter, activeFilter, searchQuery, patients]);

  const timelineHours = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => {
      const dayDate = addDays(selectedDate, idx);
      const dayAppts = appointments
        .filter((a) => {
          const d = new Date(a.date);
          return (
            d.getDate() === dayDate.getDate() &&
            d.getMonth() === dayDate.getMonth() &&
            d.getFullYear() === dayDate.getFullYear() &&
            (doctorFilter === 'ALL' || a.doctorId === doctorFilter)
          );
        })
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      return { offset: idx, date: dayDate, appointments: dayAppts };
    });
  }, [selectedDate, appointments, doctorFilter]);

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

  const handleCreatePatient = async (appt: any) => {
    if (!appt.tempPatient || convertingApptId === appt.id) return;
    setConvertingApptId(appt.id);
    triggerHaptic('success');
    try {
      const createdPatient = await convertTempAppointmentToPatient(appt.id);
      if (createdPatient) {
        navigate(`/patients/${createdPatient.id}`);
      }
    } catch (error) {
      console.error('Failed to create patient:', error);
    } finally {
      setConvertingApptId(null);
    }
  };

  return (
    <div className="pt-2 px-2 sm:px-4 max-w-5xl mx-auto h-full flex flex-col gap-1.5">
      
      {/* Header Row */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          <h2 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white mr-1">نوبت‌دهی</h2>
          
          <div className="relative flex items-center bg-gray-100 dark:bg-gray-800 rounded-md p-0.5">
            <button onClick={() => { triggerHaptic('light'); handlePrevDay(); }} className="p-1 rounded-md hover:bg-white dark:hover:bg-gray-700 text-gray-600 transition-colors">
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button 
              onClick={() => setIsCalendarExpanded(!isCalendarExpanded)}
              className="px-1.5 py-1 text-xs font-bold text-gray-800 dark:text-gray-200 hover:bg-white dark:hover:bg-gray-700 rounded-md transition-colors flex items-center gap-1"
            >
              {toPersianDigits(format(selectedDate, 'd MMM'))}
              <CalendarIcon className="w-3 h-3 text-teal-600" />
            </button>
            <button onClick={() => { triggerHaptic('light'); handleNextDay(); }} className="p-1 rounded-md hover:bg-white dark:hover:bg-gray-700 text-gray-600 transition-colors">
              <ChevronLeft className="w-3.5 h-3.5" />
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
          </div>
        </div>
        
        <div className="flex items-center gap-1.5">
          <Link to="/online-booking" onClick={() => triggerHaptic('light')} className="flex items-center justify-center bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 p-1.5 sm:px-2 sm:py-1.5 rounded-lg font-bold transition-colors text-xs">
            <Globe className="w-4 h-4 sm:mr-1" />
            <span className="hidden sm:inline">آنلاین</span>
          </Link>
          <button 
            onClick={() => { triggerHaptic('success'); setIsModalOpen(true); }}
            className="flex items-center justify-center bg-teal-600 hover:bg-teal-700 text-white p-1.5 sm:px-2 sm:py-1.5 rounded-lg font-medium transition-all shadow-md shadow-teal-600/20 text-xs"
          >
            <Plus className="w-4 h-4 sm:mr-1" />
            <span className="hidden sm:inline">نوبت</span>
          </button>
          <button 
            title="جستجوی نوبت"
            aria-label="جستجوی نوبت"
            onClick={() => { triggerHaptic('light'); setIsSearchOpen(!isSearchOpen); }}
            className={cn("p-1.5 sm:p-2 rounded-lg transition-colors", isSearchOpen ? "bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-400" : "bg-gray-100 hover:bg-gray-200 text-gray-600 dark:bg-gray-800 dark:text-gray-400")}
          >
            <Search className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>
      </div>



      {/* Filter Chips & View Switcher */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 items-center">
        <div className="flex bg-gray-100 dark:bg-gray-800 p-0.5 rounded-lg shrink-0 ml-1 gap-0.5">
          <button
            type="button"
            data-testid="appointments-view-list"
            onClick={() => { triggerHaptic('light'); setViewMode('LIST'); }}
            className={cn("px-2 py-1.5 rounded-md flex items-center gap-1 text-[11px] font-bold transition-all whitespace-nowrap", viewMode === 'LIST' ? "bg-white dark:bg-gray-700 shadow-sm text-teal-600" : "text-gray-500")}
          >
            <List className="w-3.5 h-3.5" />
            <span>لیست</span>
          </button>
          <button
            type="button"
            data-testid="appointments-view-timeline"
            onClick={() => { triggerHaptic('light'); setViewMode('TIMELINE'); }}
            className={cn("px-2 py-1.5 rounded-md flex items-center gap-1 text-[11px] font-bold transition-all whitespace-nowrap", viewMode === 'TIMELINE' ? "bg-white dark:bg-gray-700 shadow-sm text-teal-600" : "text-gray-500")}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>تایم‌لاین روز</span>
          </button>
          <button
            type="button"
            data-testid="appointments-view-week"
            onClick={() => { triggerHaptic('light'); setViewMode('WEEK'); }}
            className={cn("px-2 py-1.5 rounded-md flex items-center gap-1 text-[11px] font-bold transition-all whitespace-nowrap", viewMode === 'WEEK' ? "bg-white dark:bg-gray-700 shadow-sm text-teal-600" : "text-gray-500")}
          >
            <CalendarIcon className="w-3.5 h-3.5" />
            <span>هفتگی</span>
          </button>
          <button
            type="button"
            data-testid="appointments-view-unit"
            onClick={() => { triggerHaptic('light'); setViewMode('UNIT'); }}
            className={cn("px-2 py-1.5 rounded-md flex items-center gap-1 text-[11px] font-bold transition-all whitespace-nowrap", viewMode === 'UNIT' ? "bg-white dark:bg-gray-700 shadow-sm text-teal-600" : "text-gray-500")}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>یونیت‌ها</span>
          </button>
        </div>

        <select
          data-testid="appointments-doctor-filter"
          value={doctorFilter}
          onChange={(e) => {
            triggerHaptic('light');
            setDoctorFilter(e.target.value);
          }}
          className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 shrink-0"
          dir="rtl"
        >
          <option value="ALL">همه پزشکان</option>
          {doctors.map((doc) => (
            <option key={doc.id} value={doc.id}>
              {doc.name}
            </option>
          ))}
        </select>
        {[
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
              "px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors border",
              activeFilter === filter.id 
                ? "bg-gray-900 text-white border-gray-900 dark:bg-white dark:text-gray-900 dark:border-white" 
                : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-700"
            )}
          >
            {filter.label}
          </button>
        ))}
      </div>
      {/* Search Bar */}
      {isSearchOpen && (
        <div className="relative">
          <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input 
            type="text" 
            placeholder="جستجوی نام، موبایل یا کد پیگیری (APT-)..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white dark:bg-gray-800 border-none rounded-2xl py-2 pr-10 pl-4 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 focus:ring-2 focus:ring-teal-500 text-base font-medium"
          />
        </div>
      )}


      {/* Appointment List */}
      <div className="flex-1 overflow-auto no-scrollbar">
        {viewMode === 'LIST' ? (
          <div className="space-y-2 pb-8">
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
                const isExpanded = expandedApptId === appt.id;
                
                return (
                  <div key={appt.id} className="group flex flex-col bg-white dark:bg-gray-800 rounded-lg shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 hover:shadow-md transition-all cursor-pointer overflow-hidden" onClick={() => { triggerHaptic('light'); setExpandedApptId(isExpanded ? null : appt.id); }}>
                    <div className="flex items-center gap-2 p-1.5">
                      <div className="flex flex-col items-center justify-center w-10 bg-gray-50 dark:bg-gray-700/50 rounded-md py-1 border border-gray-100 dark:border-gray-700 shrink-0">
                        <span className="text-xs font-bold text-gray-900 dark:text-white font-mono">{toPersianDigits(time)}</span>
                      </div>
                      
                      <div className="flex-1 min-w-0 flex items-center justify-between">
                        <div className="flex flex-col">
                          <Link to={patient ? `/patients?id=${patient.id}` : '#'} onClick={(e) => e.stopPropagation()} className="font-bold text-[13px] text-gray-900 dark:text-white truncate hover:text-teal-600 transition-colors flex items-center gap-1.5">
                            {patient
                               ? `${patient.firstName} ${patient.lastName}`
                              : appt.tempPatient
                                 ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName} (بدون پرونده)`
                               : 'بیمار ناشناس'}
                            {patient && typeof patient.allergies === 'string' && patient.allergies.trim().length > 0 && (
                              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" title="دارای آلرژی ثبت شده"></span>
                            )}
                          </Link>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-gray-500 mt-0.5">
                            <span className="truncate">{appt.type}</span>
                            {appt.trackingCode && (
                              <span dir="ltr" className="font-mono font-bold px-1.5 py-0.2 rounded bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300">
                                {appt.trackingCode}
                              </span>
                            )}
                            {patient ? (
                              <span className="flex items-center" dir="ltr">
                                {toPersianDigits(patient.mobile)}
                              </span>
                            ) : appt.tempPatient?.mobile ? (
                              <span className="flex items-center" dir="ltr">
                                {toPersianDigits(appt.tempPatient.mobile)}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={cn(
                            "px-1.5 py-0.5 text-[10px] font-bold rounded-md flex items-center gap-1",
                            appt.status === 'BOOKED' ? "bg-amber-100 text-amber-700" :
                            appt.status === 'CONFIRMED' ? "bg-blue-100 text-blue-700" :
                            appt.status === 'ARRIVED' ? "bg-teal-100 text-teal-700" :
                            appt.status === 'IN_UNIT' ? "bg-purple-100 text-purple-700" :
                            appt.status === 'TREATED' ? "bg-green-100 text-green-700" :
                            appt.status === 'PENDING_PAYMENT' ? "bg-orange-100 text-orange-700" :
                            appt.status === 'COMPLETED' ? "bg-gray-200 text-gray-700" :
                            "bg-red-50 text-red-600"
                          )}>
                            {appt.status === 'COMPLETED' && <CheckCircle2 className="w-3 h-3" />}
                            {appt.status === 'BOOKED' ? 'در انتظار' :
                             appt.status === 'CONFIRMED' ? 'تایید شده' :
                             appt.status === 'ARRIVED' ? 'پذیرش شده' :
                             appt.status === 'IN_UNIT' ? 'درمانگاه' :
                             appt.status === 'TREATED' ? 'درمان شده' :
                             appt.status === 'PENDING_PAYMENT' ? 'صندوق' :
                             appt.status === 'COMPLETED' ? 'بایگانی' :
                             appt.status === 'CANCELLED' ? 'کنسل' :
                             appt.status === 'NO_SHOW' ? 'عدم حضور' : appt.status}
                          </span>
                          <div className={cn("w-1 h-6 rounded-full",
                             appt.unitId === 'BLUE' ? "bg-blue-500" :
                             appt.unitId === 'YELLOW' ? "bg-yellow-500" :
                             appt.unitId === 'PURPLE' ? "bg-purple-500" :
                             "bg-gray-300"
                          )} />
                        </div>
                      </div>
                    </div>
                    
                    {isExpanded && (
                      <div className="bg-gray-50/50 dark:bg-gray-800/50 p-2 border-t border-gray-100 dark:border-gray-700 flex flex-col gap-2" onClick={e => e.stopPropagation()}>
                        <div className="flex gap-2">
                           <div className="flex-1 bg-white dark:bg-gray-700 rounded-lg p-1.5 border border-gray-100 dark:border-gray-600 flex items-center justify-center gap-1 text-[10px] text-gray-500">
                             <Clock className="w-3 h-3" />
                             {toPersianDigits(appt.durationMinutes)} دقیقه
                           </div>
                           <div className="flex-1 bg-white dark:bg-gray-700 rounded-lg p-1.5 border border-gray-100 dark:border-gray-600 flex items-center justify-center gap-1 text-[10px] text-gray-500">
                             <User className="w-3 h-3" />
                             {appt.unitId === 'NONE' ? 'بدون یونیت' : unitNames[appt.unitId]?.replace('یونیت ', '')}
                           </div>
                        </div>
                        <div className="flex items-center gap-2">
                           <button 
                             onClick={(e) => { e.stopPropagation(); handleShareAppointment(appt, patient); }}
                             className="flex items-center justify-center gap-1 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 px-2 py-1.5 rounded-lg text-[11px] font-bold transition-colors shrink-0"
                           >
                             <Share2 className="w-3.5 h-3.5" />
                           </button>
                           {!patient && appt.tempPatient && (
                             <button 
                               disabled={convertingApptId === appt.id}
                               onClick={() => handleCreatePatient(appt)}
                               className="flex items-center justify-center gap-1 flex-1 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-indigo-700 px-2 py-1.5 rounded-lg text-[11px] font-bold transition-colors"
                             >
                               <UserPlus className="w-3.5 h-3.5" />
                               {convertingApptId === appt.id ? 'در حال ثبت...' : 'تشکیل پرونده'}
                             </button>
                           )}
                           <div className="relative flex-1">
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
                               {canManageAppointments && <option value="PENDING_PAYMENT">ارجاع به صندوق</option>}
                               {canManageAppointments && <option value="COMPLETED">تسویه و بایگانی</option>}
                               {canManageAppointments && <option value="CANCELLED">کنسل شده</option>}
                               <option value="NO_SHOW">عدم حضور</option>
                             </select>
                             <button className="flex items-center justify-center w-full gap-1 text-teal-600 bg-teal-50 px-2 py-1.5 rounded-lg hover:bg-teal-100 transition-colors text-[11px] font-bold border border-teal-100">
                               بروزرسانی وضعیت
                               <ChevronLeft className="w-3.5 h-3.5 -rotate-90" />
                             </button>
                           </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : viewMode === 'TIMELINE' ? (
          <div
            data-testid="appointments-day-timeline"
            className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 overflow-hidden mb-8"
          >
            <div className="grid grid-cols-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-900/50 text-xs font-black text-gray-700 dark:text-gray-200">
              <div className="p-2.5 text-center border-l border-gray-100 dark:border-gray-700">ساعت</div>
              {units.map((unitId) => (
                <div
                  key={unitId}
                  className={cn(
                    "p-2.5 text-center border-l last:border-l-0 border-gray-100 dark:border-gray-700",
                    unitId === 'BLUE' ? "text-blue-700 dark:text-blue-300" :
                    unitId === 'YELLOW' ? "text-amber-700 dark:text-amber-300" :
                    "text-purple-700 dark:text-purple-300"
                  )}
                >
                  {unitNames[unitId]}
                </div>
              ))}
            </div>

            <div className="divide-y divide-gray-100 dark:divide-gray-700/70">
              {timelineHours.map((hour) => {
                const timeLabel = `${String(hour).padStart(2, '0')}:00`;
                return (
                  <div key={hour} className="grid grid-cols-4 min-h-[64px]">
                    <div className="p-2 flex items-center justify-center font-mono text-xs font-bold text-gray-500 dark:text-gray-400 bg-gray-50/40 dark:bg-gray-900/20 border-l border-gray-100 dark:border-gray-700/60 tabular-nums">
                      {toPersianDigits(timeLabel)}
                    </div>
                    {units.map((unitId) => {
                      const slotAppts = todayAppointments.filter(
                        (a) => a.unitId === unitId && new Date(a.date).getHours() === hour
                      );
                      return (
                        <div
                          key={`${unitId}-${hour}`}
                          className="p-1.5 border-l last:border-l-0 border-gray-100 dark:border-gray-700/60 flex flex-col gap-1 justify-center"
                        >
                          {slotAppts.length > 0 ? (
                            slotAppts.map((appt) => {
                              const patient = patients.find((p) => p.id === appt.patientId);
                              const pName = patient
                                ? `${patient.firstName} ${patient.lastName}`
                                : appt.tempPatient
                                  ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}`
                                  : 'بیمار';
                              return (
                                <div
                                  key={appt.id}
                                  className={cn(
                                    "p-2 rounded-xl text-[11px] border transition-all",
                                    unitId === 'BLUE'
                                      ? "bg-blue-50/80 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/60"
                                      : unitId === 'YELLOW'
                                        ? "bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60"
                                        : "bg-purple-50/80 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800/60"
                                  )}
                                >
                                  <div className="flex items-center justify-between gap-1 font-bold text-gray-900 dark:text-white">
                                    <span className="truncate">{pName}</span>
                                    <span className="font-mono text-[10px] text-gray-500 tabular-nums shrink-0">
                                      {toPersianDigits(format(new Date(appt.date), 'HH:mm'))}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between gap-1 mt-1 text-[10px] text-gray-600 dark:text-gray-300">
                                    <span className="truncate">{appt.type}</span>
                                    {patient && (
                                      <Link
                                        to={`/treatments?patientId=${patient.id}`}
                                        className="font-bold text-teal-600 dark:text-teal-400 hover:underline shrink-0"
                                      >
                                        چارت
                                      </Link>
                                    )}
                                  </div>
                                </div>
                              );
                            })
                          ) : (
                            <button
                              type="button"
                              data-testid={`timeline-slot-${unitId}-${hour}`}
                              onClick={() => {
                                triggerHaptic('light');
                                setPrefilledSlot({ unitId, time: timeLabel });
                                setIsModalOpen(true);
                              }}
                              className="w-full h-full min-h-[44px] rounded-xl border border-dashed border-gray-200 dark:border-gray-700 hover:border-teal-500 hover:bg-teal-50/40 dark:hover:bg-teal-950/20 text-[10px] font-bold text-gray-400 hover:text-teal-700 dark:hover:text-teal-300 transition-all flex items-center justify-center gap-1"
                            >
                              <Plus className="w-3 h-3" />
                              <span>رزرو {toPersianDigits(timeLabel)}</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        ) : viewMode === 'WEEK' ? (
          <div
            data-testid="appointments-week-timeline"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pb-8"
          >
            {weekDays.map((day) => {
              const blueCount = day.appointments.filter((a) => a.unitId === 'BLUE').length;
              const yellowCount = day.appointments.filter((a) => a.unitId === 'YELLOW').length;
              const purpleCount = day.appointments.filter((a) => a.unitId === 'PURPLE').length;
              return (
                <div
                  key={day.offset}
                  data-testid={`week-day-card-${day.offset}`}
                  className="bg-white dark:bg-gray-800 rounded-2xl p-3.5 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-gray-100 dark:border-gray-700">
                      <div>
                        <h3 className="font-black text-xs text-gray-900 dark:text-white">
                          {toPersianDigits(format(day.date, 'EEEE d MMMM'))}
                        </h3>
                        <p className="text-[10px] text-gray-500 mt-0.5 tabular-nums">
                          آبی: {toPersianDigits(blueCount)} · زرد: {toPersianDigits(yellowCount)} · بنفش: {toPersianDigits(purpleCount)}
                        </p>
                      </div>
                      <span className="text-xs font-black text-teal-600 dark:text-teal-400 tabular-nums">
                        {toPersianDigits(day.appointments.length)} نوبت
                      </span>
                    </div>

                    {day.appointments.length === 0 ? (
                      <p className="text-[11px] text-gray-400 py-4 text-center">بدون نوبت ثبت‌شده</p>
                    ) : (
                      <div className="space-y-1.5 max-h-44 overflow-y-auto no-scrollbar">
                        {day.appointments.map((appt) => {
                          const patient = patients.find((p) => p.id === appt.patientId);
                          const pName = patient
                            ? `${patient.firstName} ${patient.lastName}`
                            : appt.tempPatient
                              ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}`
                              : 'بیمار';
                          return (
                            <div
                              key={appt.id}
                              className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-700"
                            >
                              <span className="font-bold text-gray-800 dark:text-gray-200 truncate">{pName}</span>
                              <span className="font-mono text-[10px] text-gray-500 tabular-nums shrink-0">
                                {toPersianDigits(format(new Date(appt.date), 'HH:mm'))}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setSelectedDate(day.date);
                      setViewMode('TIMELINE');
                    }}
                    className="w-full py-2 rounded-xl bg-teal-50 dark:bg-teal-900/30 hover:bg-teal-100 text-teal-700 dark:text-teal-300 text-xs font-bold transition-colors"
                  >
                    مشاهده تایم‌لاین این روز
                  </button>
                </div>
              );
            })}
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
                            <Link to={patient ? `/patients?id=${patient.id}` : '#'} className="font-bold text-sm text-gray-900 dark:text-white truncate block hover:text-teal-600 transition-colors mb-1">
                              {patient ? `${patient.firstName} ${patient.lastName}` : appt.tempPatient ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}` : 'ناشناس'}
                            </Link>
                            <p className="text-xs text-gray-500 mb-3 truncate">{appt.type}</p>
                            
                            <div className="relative">
                              <select
                                data-testid={`unit-status-select-${appt.id}`}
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
                                {canManageAppointments && <option value="PENDING_PAYMENT">ارجاع به صندوق</option>}
                                {canManageAppointments && <option value="COMPLETED">تسویه و بایگانی</option>}
                                {canManageAppointments && <option value="CANCELLED">کنسل شده</option>}
                                <option value="NO_SHOW">عدم حضور</option>
                              </select>
                              <div className="flex gap-2">
                                <button 
                                  onClick={(e) => { e.stopPropagation(); handleShareAppointment(appt, patient); }}
                                  className="flex items-center justify-center px-2 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-xl transition-colors"
                                >
                                  <Share2 className="w-4 h-4" />
                                </button>
                                <button className="flex-1 text-center text-xs font-bold text-teal-600 bg-white dark:bg-gray-800 border border-teal-100 dark:border-teal-900/50 py-1.5 rounded-xl hover:bg-teal-50 transition-colors">
                                  بروزرسانی
                                </button>
                              </div>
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
      
      {isModalOpen && (
        <AddAppointmentModal
          initialPatientId={initialPatientId}
          initialCallerPhone={initialCallerPhone}
          initialUnitId={prefilledSlot?.unitId}
          initialTime={prefilledSlot?.time}
          initialDate={selectedDate}
          onClose={() => {
            setIsModalOpen(false);
            setPrefilledSlot(null);
          }}
        />
      )}
      {isWaitlistOpen && <WaitlistModal onClose={() => setIsWaitlistOpen(false)} />}
    </div>
  );
}
