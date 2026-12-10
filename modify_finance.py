with open("src/pages/Finance.tsx", "r") as f:
    content = f.read()

old_header = r"""    <div className="pb-24 pt-4 px-4 max-w-7xl mx-auto space-y-6 h-full flex flex-col">
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">امور مالی</h2>
          <p className="text-gray-500 mt-1">مدیریت صندوق، دریافت‌ها و بدهی‌ها</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <Link to="/personal-finance" className="flex items-center gap-2 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-900/30 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-400 px-4 py-2.5 rounded-xl font-bold transition-colors justify-center">
            <Wallet className="w-5 h-5" />
            مالی شخصی
          </Link>
          <button className="flex items-center gap-2 bg-teal-600 hover:bg-teal-700 text-white px-5 py-2.5 rounded-xl font-medium transition-all shadow-lg shadow-teal-600/20 w-full sm:w-auto justify-center">
            <Plus className="w-5 h-5" />
            ثبت فاکتور / دریافت
          </button>
        </div>
      </div>"""

new_header = r"""    <div className="pt-2 px-2 sm:px-4 max-w-7xl mx-auto space-y-3 h-full flex flex-col">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white shrink-0">امور مالی</h2>
        <div className="flex items-center gap-2 w-full justify-end">
          <Link to="/personal-finance" onClick={() => triggerHaptic('light')} className="flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-900/30 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-400 px-3 py-1.5 rounded-lg font-bold transition-colors text-xs sm:text-sm">
            <Wallet className="w-4 h-4" />
            <span className="hidden sm:inline">مالی شخصی</span>
          </Link>
          <button onClick={() => triggerHaptic('success')} className="flex items-center gap-1.5 bg-teal-600 hover:bg-teal-700 text-white px-3 py-1.5 rounded-lg font-medium transition-all shadow-md shadow-teal-600/20 text-xs sm:text-sm">
            <Plus className="w-4 h-4" />
            <span>فاکتور/دریافت</span>
          </button>
        </div>
      </div>"""

content = content.replace(old_header, new_header)

old_grid = r"""      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm ring-1 ring-gray-900/5">
          <p className="text-sm font-medium text-gray-500 mb-1">درآمد امروز</p>
          <p className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-1">
            <span dir="ltr">{toPersianDigits(6500000)}</span>
            <span className="text-xs font-normal text-gray-400">تومان</span>
          </p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm ring-1 ring-gray-900/5">
          <p className="text-sm font-medium text-gray-500 mb-1">بدهی معوق</p>
          <p className="text-xl font-bold text-red-600 flex items-center gap-1">
            <span dir="ltr">{toPersianDigits(12000000)}</span>
            <span className="text-xs font-normal text-red-400">تومان</span>
          </p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm ring-1 ring-gray-900/5">
          <p className="text-sm font-medium text-gray-500 mb-1">چک‌های سررسید (ماه)</p>
          <p className="text-xl font-bold text-orange-500 flex items-center gap-1">
            <span dir="ltr">{toPersianDigits(4)}</span>
            <span className="text-xs font-normal text-orange-400">فقره</span>
          </p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm ring-1 ring-gray-900/5">
          <p className="text-sm font-medium text-gray-500 mb-1">موجودی صندوق</p>
          <p className="text-xl font-bold text-teal-600 flex items-center gap-1">
            <span dir="ltr">{toPersianDigits(1500000)}</span>
            <span className="text-xs font-normal text-teal-400">تومان</span>
          </p>
        </div>
      </div>"""

new_grid = r"""      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        <div className="bg-white dark:bg-gray-800 p-2.5 sm:p-3 rounded-xl shadow-sm ring-1 ring-gray-900/5">
          <p className="text-[11px] sm:text-xs font-bold text-gray-500 mb-1">درآمد امروز</p>
          <p className="text-sm sm:text-base font-bold text-gray-900 dark:text-white flex items-center gap-1">
            <span dir="ltr">{toPersianDigits(6500000)}</span>
            <span className="text-[10px] font-normal text-gray-400">تومان</span>
          </p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-2.5 sm:p-3 rounded-xl shadow-sm ring-1 ring-gray-900/5">
          <p className="text-[11px] sm:text-xs font-bold text-gray-500 mb-1">بدهی معوق</p>
          <p className="text-sm sm:text-base font-bold text-red-600 flex items-center gap-1">
            <span dir="ltr">{toPersianDigits(12000000)}</span>
            <span className="text-[10px] font-normal text-red-400">تومان</span>
          </p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-2.5 sm:p-3 rounded-xl shadow-sm ring-1 ring-gray-900/5">
          <p className="text-[11px] sm:text-xs font-bold text-gray-500 mb-1">چک‌های سررسید (ماه)</p>
          <p className="text-sm sm:text-base font-bold text-orange-500 flex items-center gap-1">
            <span dir="ltr">{toPersianDigits(4)}</span>
            <span className="text-[10px] font-normal text-orange-400">فقره</span>
          </p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-2.5 sm:p-3 rounded-xl shadow-sm ring-1 ring-gray-900/5">
          <p className="text-[11px] sm:text-xs font-bold text-gray-500 mb-1">موجودی صندوق</p>
          <p className="text-sm sm:text-base font-bold text-teal-600 flex items-center gap-1">
            <span dir="ltr">{toPersianDigits(1500000)}</span>
            <span className="text-[10px] font-normal text-teal-400">تومان</span>
          </p>
        </div>
      </div>"""

content = content.replace(old_grid, new_grid)

with open("src/pages/Finance.tsx", "w") as f:
    f.write(content)
