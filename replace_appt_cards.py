import re

with open('src/pages/Appointments.tsx', 'r') as f:
    content = f.read()

# We will match the entire block:
# todayAppointments.map((appt) => { ... })
# up to the end of the LIST mode, before: </div> ) : ( <div className="flex gap-4 ...">

list_mode_search = r"todayAppointments\.map\(\(appt\) => \{(.*?)\}\)\n\s*\)\}\n\s*</div>\n\s*\) : \(\n\s*<div className=\"flex gap-4"

list_mode_replace = r"""todayAppointments.map((appt) => {
                const patient = patients.find(p => p.id === appt.patientId);
                const time = format(new Date(appt.date), 'HH:mm');
                const isExpanded = expandedApptId === appt.id;
                
                return (
                  <div key={appt.id} className="group flex flex-col bg-white dark:bg-gray-800 rounded-xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 hover:shadow-md transition-all cursor-pointer overflow-hidden" onClick={() => { triggerHaptic('light'); setExpandedApptId(isExpanded ? null : appt.id); }}>
                    <div className="flex items-center gap-2 p-2">
                      <div className="flex flex-col items-center justify-center w-12 bg-gray-50 dark:bg-gray-700/50 rounded-lg py-1 border border-gray-100 dark:border-gray-700 shrink-0">
                        <span className="text-sm font-bold text-gray-900 dark:text-white font-mono">{toPersianDigits(time)}</span>
                      </div>
                      
                      <div className="flex-1 min-w-0 flex items-center justify-between">
                        <div className="flex flex-col">
                          <Link to={patient ? `/patients?id=${patient.id}` : '#'} onClick={(e) => e.stopPropagation()} className="font-bold text-sm text-gray-900 dark:text-white truncate hover:text-teal-600 transition-colors flex items-center gap-1.5">
                            {patient
                               ? `${patient.firstName} ${patient.lastName}`
                              : appt.tempPatient
                                 ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName} (بدون پرونده)`
                               : 'بیمار ناشناس'}
                            {patient && patient.medicalHistory?.allergies?.length > 0 && (
                              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" title="دارای آلرژی ثبت شده"></span>
                            )}
                          </Link>
                          <div className="flex items-center gap-1.5 text-[10px] text-gray-500 mt-0.5">
                            <span className="truncate">{appt.type}</span>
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
                           {!patient && appt.tempPatient && (
                             <button 
                               onClick={() => handleCreatePatient(appt)}
                               className="flex items-center justify-center gap-1 flex-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-2 py-1.5 rounded-lg text-[11px] font-bold transition-colors"
                             >
                               <UserPlus className="w-3.5 h-3.5" />
                               تشکیل پرونده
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
                               <option value="PENDING_PAYMENT">ارجاع به صندوق</option>
                               <option value="COMPLETED">تسویه و بایگانی</option>
                               <option value="CANCELLED">کنسل شده</option>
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
        ) : (
          <div className="flex gap-4"""

content = re.sub(list_mode_search, list_mode_replace, content, flags=re.DOTALL)

with open('src/pages/Appointments.tsx', 'w') as f:
    f.write(content)

