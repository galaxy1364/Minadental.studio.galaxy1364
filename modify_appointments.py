import re

with open("src/pages/Appointments.tsx", "r") as f:
    content = f.read()

# 1. Compact Header and add Date Nav
header_search = r"""      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white mr-1">نوبت‌دهی</h2>
          
          <Link to="/online-booking" onClick={() => triggerHaptic('light')} className="flex items-center gap-1.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/30 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-400 px-3 py-2 rounded-xl font-bold transition-colors text-sm">
            <Globe className="w-4 h-4 text-indigo-500" />
            <span className="hidden sm:inline">نوبت آنلاین</span>
          </Link>
          <button 
            onClick={() => { triggerHaptic('success'); setIsModalOpen(true); }}
            className="flex items-center gap-1.5 bg-teal-600 hover:bg-teal-700 text-white px-3 py-2 rounded-xl font-medium transition-all shadow-md shadow-teal-600/20 text-sm"
          >
            <Plus className="w-4 h-4 text-white" />
            <span>ثبت نوبت</span>
          </button>
        </div>
        
        <button 
          onClick={() => { triggerHaptic('light'); setIsSearchOpen(!isSearchOpen); }}
          className={cn("p-2 rounded-xl transition-colors", isSearchOpen ? "bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-400" : "bg-gray-100 hover:bg-gray-200 text-gray-600 dark:bg-gray-800 dark:text-gray-400")}
        >
          <Search className="w-5 h-5" />
        </button>
      </div>"""

new_header = r"""      <div className="flex items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white mr-1">نوبت‌دهی</h2>
          
          <div className="flex items-center bg-gray-100 dark:bg-gray-800 rounded-lg p-0.5">
            <button onClick={() => { triggerHaptic('light'); handlePrevDay(); }} className="p-1 sm:p-1.5 rounded-md hover:bg-white dark:hover:bg-gray-700 text-gray-600 transition-colors">
              <ChevronRight className="w-4 h-4" />
            </button>
            <button 
              onClick={() => setIsCalendarExpanded(true)}
              className="px-2 py-1 text-xs sm:text-sm font-bold text-gray-800 dark:text-gray-200 hover:bg-white dark:hover:bg-gray-700 rounded-md transition-colors flex items-center gap-1"
            >
              {toPersianDigits(format(selectedDate, 'd MMM'))}
              <CalendarIcon className="w-3.5 h-3.5 text-teal-600" />
            </button>
            <button onClick={() => { triggerHaptic('light'); handleNextDay(); }} className="p-1 sm:p-1.5 rounded-md hover:bg-white dark:hover:bg-gray-700 text-gray-600 transition-colors">
              <ChevronLeft className="w-4 h-4" />
            </button>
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
            onClick={() => { triggerHaptic('light'); setIsSearchOpen(!isSearchOpen); }}
            className={cn("p-1.5 sm:p-2 rounded-lg transition-colors", isSearchOpen ? "bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-400" : "bg-gray-100 hover:bg-gray-200 text-gray-600 dark:bg-gray-800 dark:text-gray-400")}
          >
            <Search className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>
      </div>"""

content = content.replace(header_search, new_header)

# 2. Compact Chips
chips_search = r"""      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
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
      </div>"""

new_chips = r"""      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 items-center">
        <div className="flex bg-gray-100 dark:bg-gray-800 p-0.5 rounded-lg shrink-0 ml-1">
          <button onClick={() => { triggerHaptic('light'); setViewMode('LIST'); }} className={cn("p-1.5 rounded-md flex items-center justify-center transition-all", viewMode === 'LIST' ? "bg-white dark:bg-gray-700 shadow-sm text-teal-600" : "text-gray-500")}><List className="w-3.5 h-3.5" /></button>
          <button onClick={() => { triggerHaptic('light'); setViewMode('UNIT'); }} className={cn("p-1.5 rounded-md flex items-center justify-center transition-all", viewMode === 'UNIT' ? "bg-white dark:bg-gray-700 shadow-sm text-teal-600" : "text-gray-500")}><LayoutGrid className="w-3.5 h-3.5" /></button>
        </div>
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
      </div>"""

content = content.replace(chips_search, new_chips)

# 3. Remove old Date Navigation completely
old_nav_search = r"""      {/* Date Navigation & Collapsible Calendar */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl p-2 sm:p-3 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex flex-col gap-2 shrink-0">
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
      </div>"""

content = content.replace(old_nav_search, "")

# 4. Make cards compact
card_search = r"""                  <div key={appt.id} className="group flex flex-col bg-white dark:bg-gray-800 p-4 rounded-3xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 hover:shadow-md transition-all">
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
                      </div>"""

new_card = r"""                  <div key={appt.id} className="group flex flex-col bg-white dark:bg-gray-800 p-2.5 sm:p-3 rounded-2xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 hover:shadow-md transition-all">
                    <div className="flex flex-col sm:flex-row gap-2.5 items-start sm:items-center w-full">
                      
                      {/* Time & Unit Box */}
                      <div className="flex sm:flex-col items-center justify-between sm:justify-center w-full sm:w-24 sm:border-l border-gray-100 dark:border-gray-700 shrink-0 pb-2 sm:pb-0 border-b sm:border-b-0">
                        <div className="flex flex-col items-center">
                          <span className="text-xl font-bold text-gray-900 dark:text-white font-mono">{toPersianDigits(time)}</span>
                          <span className="text-[10px] font-medium text-gray-400 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {toPersianDigits(appt.durationMinutes)} دقیقه
                          </span>
                        </div>
                        <span className={cn(
                          "mt-0 sm:mt-1.5 flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold",
                          appt.unitId === 'BLUE' ? "bg-blue-50 text-blue-600" :
                          appt.unitId === 'YELLOW' ? "bg-yellow-50 text-yellow-600" :
                          appt.unitId === 'PURPLE' ? "bg-purple-50 text-purple-600" :
                          "bg-gray-50 text-gray-600"
                        )}>
                          <User className="w-3 h-3" />
                          {appt.unitId === 'NONE' ? 'بدون یونیت' : unitNames[appt.unitId]?.replace('یونیت ', '')}
                        </span>
                      </div>"""

content = content.replace(card_search, new_card)

# Need to update Modal for calendar
modal_search = r"""      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingAppt(null);
        }}
        title={editingAppt ? "ویرایش نوبت" : "ثبت نوبت جدید"}
      >
        <AppointmentForm 
          onSave={handleSaveAppt} 
          onCancel={() => {
            setIsModalOpen(false);
            setEditingAppt(null);
          }}
          initialDate={selectedDate}
          initialData={editingAppt}
        />
      </Modal>
    </div>
  );
}"""

new_modal = r"""      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingAppt(null);
        }}
        title={editingAppt ? "ویرایش نوبت" : "ثبت نوبت جدید"}
      >
        <AppointmentForm 
          onSave={handleSaveAppt} 
          onCancel={() => {
            setIsModalOpen(false);
            setEditingAppt(null);
          }}
          initialDate={selectedDate}
          initialData={editingAppt}
        />
      </Modal>

      <Modal
        isOpen={isCalendarExpanded}
        onClose={() => setIsCalendarExpanded(false)}
        title="انتخاب تاریخ"
      >
        <div className="p-4">
          <PersianCalendar 
            selectedDate={selectedDate} 
            onSelectDate={(date) => {
              setSelectedDate(date);
              setIsCalendarExpanded(false);
            }} 
            events={calendarEvents as any}
          />
        </div>
      </Modal>
    </div>
  );
}"""

content = content.replace(modal_search, new_modal)

with open("src/pages/Appointments.tsx", "w") as f:
    f.write(content)
