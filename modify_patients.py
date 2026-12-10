with open("src/pages/Patients.tsx", "r") as f:
    content = f.read()

# 1. Compact container and header
old_header = r"""    <div className="pb-24 pt-4 px-4 max-w-7xl mx-auto space-y-6 h-full flex flex-col">
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">بیماران</h2>
          <p className="text-gray-500 mt-1">مدیریت پرونده‌ها و اطلاعات بیماران</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <Link to="/crm" className="flex items-center gap-2 bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/30 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-400 px-4 py-2.5 rounded-xl font-bold transition-colors justify-center">
            <Megaphone className="w-5 h-5" />
            ارتباط با بیمار
          </Link>
          <button 
            onClick={() => {
              triggerHaptic('light');
              setIsModalOpen(true);
            }}
            className="flex items-center gap-2 bg-teal-600 hover:bg-teal-700 text-white px-5 py-2.5 rounded-xl font-medium transition-all shadow-lg shadow-teal-600/20 w-full sm:w-auto justify-center"
          >
            <UserPlus className="w-5 h-5" />
            بیمار جدید
          </button>
        </div>
      </div>

      <div className="relative">
        <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
          <Search className="h-5 w-5 text-gray-400" />
        </div>
        <input
          type="text"
          className="block w-full pl-4 pr-11 py-4 bg-white dark:bg-gray-800 border-0 ring-1 ring-gray-900/5 dark:ring-gray-100/10 rounded-2xl text-gray-900 dark:text-white placeholder-gray-400 focus:ring-2 focus:ring-teal-600 transition-all shadow-sm"
          placeholder="جستجو با نام، موبایل یا شماره پرونده..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>"""

new_header = r"""    <div className="pt-2 px-2 sm:px-4 max-w-7xl mx-auto space-y-3 h-full flex flex-col">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white shrink-0">بیماران</h2>
        <div className="flex items-center gap-2 w-full justify-end">
          <Link to="/crm" onClick={() => triggerHaptic('light')} className="flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/30 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-400 px-3 py-1.5 rounded-lg font-bold transition-colors text-xs sm:text-sm">
            <Megaphone className="w-4 h-4" />
            <span className="hidden sm:inline">ارتباط با بیمار</span>
          </Link>
          <button 
            onClick={() => {
              triggerHaptic('success');
              setIsModalOpen(true);
            }}
            className="flex items-center gap-1.5 bg-teal-600 hover:bg-teal-700 text-white px-3 py-1.5 rounded-lg font-medium transition-all shadow-md shadow-teal-600/20 text-xs sm:text-sm"
          >
            <UserPlus className="w-4 h-4" />
            <span>بیمار جدید</span>
          </button>
        </div>
      </div>

      <div className="relative shrink-0">
        <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          className="block w-full pl-3 pr-9 py-2 bg-white dark:bg-gray-800 border-none rounded-xl text-sm font-medium text-gray-900 dark:text-white placeholder-gray-400 focus:ring-2 focus:ring-teal-500 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10"
          placeholder="جستجوی نام، موبایل یا شماره پرونده..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>"""

content = content.replace(old_header, new_header)

old_card = r"""              <div 
                key={patient.id}
                onClick={() => {
                  triggerHaptic('medium');
                  setSelectedPatient(patient);
                }}
                className="bg-white dark:bg-gray-800 p-5 rounded-3xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
              >
                <div>
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 bg-gradient-to-br from-teal-500 to-teal-700 text-white rounded-2xl flex items-center justify-center font-bold text-lg shadow-inner">
                        {patient.firstName[0]}
                      </div>
                      <div>
                        <h3 className="font-bold text-lg text-gray-900 dark:text-white group-hover:text-teal-600 transition-colors">
                          {patient.firstName} {patient.lastName}
                        </h3>
                        <p className="text-sm text-gray-500 flex items-center gap-1 mt-0.5">
                          <FileText className="w-3.5 h-3.5" />
                          شماره پرونده: <span className="font-mono">{toPersianDigits(patient.fileNumber)}</span>
                        </p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="space-y-2 mt-4">
                    <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                      <Phone className="w-4 h-4 text-gray-400" />
                      <span className="font-mono" dir="ltr">{toPersianDigits(patient.mobile)}</span>
                    </div>
                  </div>
                </div>"""

new_card = r"""              <div 
                key={patient.id}
                onClick={() => {
                  triggerHaptic('medium');
                  setSelectedPatient(patient);
                }}
                className="bg-white dark:bg-gray-800 p-3 sm:p-4 rounded-2xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
              >
                <div>
                  <div className="flex justify-between items-start mb-2 sm:mb-3">
                    <div className="flex items-center gap-2 sm:gap-3">
                      <div className="w-10 h-10 sm:w-12 sm:h-12 bg-gradient-to-br from-teal-500 to-teal-700 text-white rounded-xl sm:rounded-2xl flex items-center justify-center font-bold text-base sm:text-lg shadow-inner shrink-0">
                        {patient.firstName[0]}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-base sm:text-lg text-gray-900 dark:text-white group-hover:text-teal-600 transition-colors truncate">
                          {patient.firstName} {patient.lastName}
                        </h3>
                        <p className="text-xs sm:text-sm text-gray-500 flex items-center gap-1 mt-0.5">
                          <FileText className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                          شماره پرونده: <span className="font-mono">{toPersianDigits(patient.fileNumber)}</span>
                        </p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="space-y-1.5 mt-2 sm:mt-3">
                    <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-gray-600 dark:text-gray-400">
                      <Phone className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-gray-400" />
                      <span className="font-mono" dir="ltr">{toPersianDigits(patient.mobile)}</span>
                    </div>
                  </div>
                </div>"""

content = content.replace(old_card, new_card)

with open("src/pages/Patients.tsx", "w") as f:
    f.write(content)
