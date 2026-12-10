with open("src/pages/Implants.tsx", "r") as f:
    content = f.read()

old_header = r"""    <div className="pb-24 pt-4 px-4 max-w-7xl mx-auto h-full flex flex-col gap-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">مرکز ایمپلنت</h2>
          <p className="text-slate-500 mt-1">مدیریت چرخه عمر بیماران ایمپلنت و مراحل بالینی</p>
        </div>"""

new_header = r"""    <div className="pt-2 px-2 sm:px-4 max-w-7xl mx-auto h-full flex flex-col gap-3" dir="rtl">
      {/* Header */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white shrink-0">مرکز ایمپلنت</h2>
        </div>"""

content = content.replace(old_header, new_header)

old_grid = r"""        {/* Dashboard KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-sm ring-1 ring-slate-900/5 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-slate-500">
              <Activity className="w-4 h-4 text-teal-500" />
              <span className="text-xs font-bold">جاری (Active)</span>
            </div>
            <span className="text-2xl font-bold text-slate-900 dark:text-white">
              {toPersianDigits(implantCases.filter(c => c.stage !== 'COMPLETED').length)}
            </span>
          </div>
          <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-sm ring-1 ring-slate-900/5 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-slate-500">
              <Clock className="w-4 h-4 text-amber-500" />
              <span className="text-xs font-bold">دوره هیلینگ</span>
            </div>
            <span className="text-2xl font-bold text-slate-900 dark:text-white">
              {toPersianDigits(implantCases.filter(c => c.stage === 'HEALING').length)}
            </span>
          </div>
          <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-sm ring-1 ring-slate-900/5 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-slate-500">
              <Package className="w-4 h-4 text-indigo-500" />
              <span className="text-xs font-bold">قالب‌گیری و لابراتوار</span>
            </div>
            <span className="text-2xl font-bold text-slate-900 dark:text-white">
              {toPersianDigits(implantCases.filter(c => ['IMPRESSION', 'ABUTMENT'].includes(c.stage)).length)}
            </span>
          </div>
          <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-sm ring-1 ring-slate-900/5 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span className="text-xs font-bold">تکمیل‌شده</span>
            </div>
            <span className="text-2xl font-bold text-slate-900 dark:text-white">
              {toPersianDigits(implantCases.filter(c => c.stage === 'COMPLETED').length)}
            </span>
          </div>
        </div>"""

new_grid = r"""        {/* Dashboard KPIs */}
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          <div className="bg-white dark:bg-slate-800 p-2.5 sm:p-3 rounded-xl shadow-sm ring-1 ring-slate-900/5 flex flex-col gap-1 sm:gap-2">
            <div className="flex items-center gap-1 sm:gap-2 text-slate-500">
              <Activity className="w-3 h-3 sm:w-4 sm:h-4 text-teal-500" />
              <span className="text-[10px] sm:text-xs font-bold">جاری</span>
            </div>
            <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {toPersianDigits(implantCases.filter(c => c.stage !== 'COMPLETED').length)}
            </span>
          </div>
          <div className="bg-white dark:bg-slate-800 p-2.5 sm:p-3 rounded-xl shadow-sm ring-1 ring-slate-900/5 flex flex-col gap-1 sm:gap-2">
            <div className="flex items-center gap-1 sm:gap-2 text-slate-500">
              <Clock className="w-3 h-3 sm:w-4 sm:h-4 text-amber-500" />
              <span className="text-[10px] sm:text-xs font-bold">هیلینگ</span>
            </div>
            <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {toPersianDigits(implantCases.filter(c => c.stage === 'HEALING').length)}
            </span>
          </div>
          <div className="bg-white dark:bg-slate-800 p-2.5 sm:p-3 rounded-xl shadow-sm ring-1 ring-slate-900/5 flex flex-col gap-1 sm:gap-2">
            <div className="flex items-center gap-1 sm:gap-2 text-slate-500">
              <Package className="w-3 h-3 sm:w-4 sm:h-4 text-indigo-500" />
              <span className="text-[10px] sm:text-xs font-bold whitespace-nowrap">قالب‌گیری/لابراتوار</span>
            </div>
            <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {toPersianDigits(implantCases.filter(c => ['IMPRESSION', 'ABUTMENT'].includes(c.stage)).length)}
            </span>
          </div>
          <div className="bg-white dark:bg-slate-800 p-2.5 sm:p-3 rounded-xl shadow-sm ring-1 ring-slate-900/5 flex flex-col gap-1 sm:gap-2">
            <div className="flex items-center gap-1 sm:gap-2 text-slate-500">
              <ShieldCheck className="w-3 h-3 sm:w-4 sm:h-4 text-emerald-500" />
              <span className="text-[10px] sm:text-xs font-bold">تکمیل‌شده</span>
            </div>
            <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {toPersianDigits(implantCases.filter(c => c.stage === 'COMPLETED').length)}
            </span>
          </div>
        </div>"""

content = content.replace(old_grid, new_grid)

old_search = r"""        {/* Search */}
        <div className="relative">
          <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            placeholder="جستجوی بیمار ایمپلنت..."
            className="w-full pl-4 pr-11 py-3 bg-white dark:bg-slate-800 border-none rounded-xl shadow-sm ring-1 ring-slate-900/5 focus:ring-2 focus:ring-teal-600 transition-all text-right"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        {/* Tabs */}
        <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl w-max">
          <button
            onClick={() => setActiveTab('ACTIVE')}
            className={cn("px-6 py-2 text-sm font-bold rounded-lg transition-all", activeTab === 'ACTIVE' ? "bg-white dark:bg-slate-700 shadow-sm text-teal-600" : "text-slate-500 hover:text-slate-700")}
          >
            جاری
          </button>
          <button
            onClick={() => setActiveTab('COMPLETED')}
            className={cn("px-6 py-2 text-sm font-bold rounded-lg transition-all", activeTab === 'COMPLETED' ? "bg-white dark:bg-slate-700 shadow-sm text-teal-600" : "text-slate-500 hover:text-slate-700")}
          >
            تکمیل‌شده
          </button>
        </div>"""

new_search = r"""        {/* Search and Tabs */}
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="جستجوی بیمار ایمپلنت..."
              className="w-full pl-3 pr-9 py-2 bg-white dark:bg-slate-800 border-none rounded-xl shadow-sm ring-1 ring-slate-900/5 focus:ring-2 focus:ring-teal-600 transition-all text-sm"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg shrink-0">
            <button
              onClick={() => setActiveTab('ACTIVE')}
              className={cn("px-4 py-1.5 text-xs font-bold rounded-md transition-all", activeTab === 'ACTIVE' ? "bg-white dark:bg-slate-700 shadow-sm text-teal-600" : "text-slate-500 hover:text-slate-700")}
            >
              جاری
            </button>
            <button
              onClick={() => setActiveTab('COMPLETED')}
              className={cn("px-4 py-1.5 text-xs font-bold rounded-md transition-all", activeTab === 'COMPLETED' ? "bg-white dark:bg-slate-700 shadow-sm text-teal-600" : "text-slate-500 hover:text-slate-700")}
            >
              تکمیل‌شده
            </button>
          </div>
        </div>"""

content = content.replace(old_search, new_search)

old_card = r"""              <button
                key={ic.id}
                onClick={() => setSelectedCaseId(ic.id)}
                className={cn(
                  "w-full flex items-start justify-between p-4 rounded-2xl transition-all border text-right",
                  isSelected 
                    ? "bg-teal-50 dark:bg-teal-900/20 border-teal-200 dark:border-teal-900/50" 
                    : "bg-white dark:bg-slate-800 border-slate-100 dark:border-slate-800 hover:border-teal-200 dark:hover:border-slate-700"
                )}
              >
                <div className="flex gap-4 items-center">
                  <div className="w-12 h-12 bg-slate-100 dark:bg-slate-700 rounded-2xl flex items-center justify-center font-bold text-slate-700 dark:text-slate-300">
                    {p?.firstName?.[0]}
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="font-bold text-slate-900 dark:text-white text-lg">
                      {p?.firstName} {p?.lastName}
                    </span>
                    <div className="flex items-center gap-2 text-sm text-slate-500">
                      <span className="font-mono">{toPersianDigits(ic.teeth.join(', '))}</span>
                      <span className="w-1 h-1 bg-slate-300 rounded-full" />
                      <span>{ic.brand}</span>
                    </div>
                  </div>
                </div>
                
                <div className="flex flex-col items-end gap-2">
                  <span className={cn(
                    "px-3 py-1 rounded-full text-xs font-bold",
                    ic.stage === 'COMPLETED' ? "bg-emerald-100 text-emerald-700" :
                    ic.stage === 'HEALING' ? "bg-amber-100 text-amber-700" :
                    "bg-teal-100 text-teal-700"
                  )}>
                    {STAGES.find(s => s.id === ic.stage)?.label}
                  </span>
                  <span className="text-xs text-slate-400 font-medium">
                    {toPersianDigits(format(new Date(ic.surgeryDate), 'yyyy/MM/dd'))}
                  </span>
                </div>
              </button>"""

new_card = r"""              <button
                key={ic.id}
                onClick={() => setSelectedCaseId(ic.id)}
                className={cn(
                  "w-full flex items-start justify-between p-3 rounded-xl transition-all border text-right",
                  isSelected 
                    ? "bg-teal-50 dark:bg-teal-900/20 border-teal-200 dark:border-teal-900/50" 
                    : "bg-white dark:bg-slate-800 border-slate-100 dark:border-slate-800 hover:border-teal-200 dark:hover:border-slate-700"
                )}
              >
                <div className="flex gap-3 items-center">
                  <div className="w-10 h-10 bg-slate-100 dark:bg-slate-700 rounded-xl flex items-center justify-center font-bold text-slate-700 dark:text-slate-300">
                    {p?.firstName?.[0]}
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-bold text-slate-900 dark:text-white text-base">
                      {p?.firstName} {p?.lastName}
                    </span>
                    <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-500">
                      <span className="font-mono">{toPersianDigits(ic.teeth.join(', '))}</span>
                      <span className="w-1 h-1 bg-slate-300 rounded-full" />
                      <span>{ic.brand}</span>
                    </div>
                  </div>
                </div>
                
                <div className="flex flex-col items-end gap-1.5">
                  <span className={cn(
                    "px-2 py-0.5 rounded-md text-[10px] sm:text-xs font-bold",
                    ic.stage === 'COMPLETED' ? "bg-emerald-100 text-emerald-700" :
                    ic.stage === 'HEALING' ? "bg-amber-100 text-amber-700" :
                    "bg-teal-100 text-teal-700"
                  )}>
                    {STAGES.find(s => s.id === ic.stage)?.label}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium">
                    {toPersianDigits(format(new Date(ic.surgeryDate), 'yyyy/MM/dd'))}
                  </span>
                </div>
              </button>"""

content = content.replace(old_card, new_card)

with open("src/pages/Implants.tsx", "w") as f:
    f.write(content)
