with open("src/pages/Lab.tsx", "r") as f:
    content = f.read()

old_header = r"""    <div className="pb-24 pt-4 px-4 max-w-7xl mx-auto h-full flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">لابراتوار</h2>
          <p className="text-gray-500 mt-1">مدیریت سفارشات، پیگیری زمان و تحویل کارها</p>
        </div>
        
        <button 
          onClick={() => {
            triggerHaptic('success');
            setIsAddModalOpen(true);
          }}
          className="w-full sm:w-auto flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-5 py-2.5 rounded-xl font-medium transition-all shadow-lg shadow-purple-600/20"
        >
          <Plus className="w-5 h-5" />
          ثبت سفارش جدید
        </button>
      </div>"""

new_header = r"""    <div className="pt-2 px-2 sm:px-4 max-w-7xl mx-auto h-full flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white shrink-0">لابراتوار</h2>
        
        <div className="flex items-center gap-2 w-full justify-end">
          <button 
            onClick={() => {
              triggerHaptic('success');
              setIsAddModalOpen(true);
            }}
            className="flex items-center gap-1.5 bg-purple-600 hover:bg-purple-700 text-white px-3 py-1.5 rounded-lg font-medium transition-all shadow-md shadow-purple-600/20 text-xs sm:text-sm"
          >
            <Plus className="w-4 h-4" />
            <span>ثبت سفارش</span>
          </button>
        </div>
      </div>"""

content = content.replace(old_header, new_header)

old_grid = r"""      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm ring-1 ring-gray-900/5">
          <p className="font-bold text-gray-700 dark:text-gray-300 mb-2">در انتظار دریافت</p>
          <p className="text-2xl font-bold text-blue-600">{toPersianDigits(labOrders.filter(o => o.status === 'SENT').length)} <span className="text-sm font-normal text-blue-400">سفارش</span></p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm ring-1 ring-red-500/20 border-b-4 border-red-500">
          <p className="font-bold text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-500" /> دارای تأخیر
          </p>
          <p className="text-2xl font-bold text-red-600">{toPersianDigits(labOrders.filter(o => o.status === 'DELAYED').length)} <span className="text-sm font-normal text-red-400">سفارش</span></p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm ring-1 ring-gray-900/5">
          <p className="font-bold text-gray-700 dark:text-gray-300 mb-2">دریافت شده (آماده امتحان)</p>
          <p className="text-2xl font-bold text-green-600">{toPersianDigits(labOrders.filter(o => o.status === 'RECEIVED').length)} <span className="text-sm font-normal text-green-400">سفارش</span></p>
        </div>
      </div>"""

new_grid = r"""      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="bg-white dark:bg-gray-800 p-2.5 sm:p-3 rounded-xl shadow-sm ring-1 ring-gray-900/5">
          <p className="text-[11px] sm:text-xs font-bold text-gray-500 mb-1">در انتظار دریافت</p>
          <p className="text-sm sm:text-base font-bold text-blue-600 flex items-center gap-1">
            <span dir="ltr">{toPersianDigits(labOrders.filter(o => o.status === 'SENT').length)}</span>
            <span className="text-[10px] font-normal text-blue-400">سفارش</span>
          </p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-2.5 sm:p-3 rounded-xl shadow-sm ring-1 ring-red-500/20 border-b-2 sm:border-b-4 border-red-500">
          <p className="text-[11px] sm:text-xs font-bold text-red-500 mb-1 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> تأخیر</p>
          <p className="text-sm sm:text-base font-bold text-red-600 flex items-center gap-1">
            <span dir="ltr">{toPersianDigits(labOrders.filter(o => o.status === 'DELAYED').length)}</span>
            <span className="text-[10px] font-normal text-red-400">سفارش</span>
          </p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-2.5 sm:p-3 rounded-xl shadow-sm ring-1 ring-gray-900/5">
          <p className="text-[11px] sm:text-xs font-bold text-gray-500 mb-1">دریافت شده</p>
          <p className="text-sm sm:text-base font-bold text-green-600 flex items-center gap-1">
            <span dir="ltr">{toPersianDigits(labOrders.filter(o => o.status === 'RECEIVED').length)}</span>
            <span className="text-[10px] font-normal text-green-400">سفارش</span>
          </p>
        </div>
      </div>"""

content = content.replace(old_grid, new_grid)

old_search = r"""      <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex-1 flex flex-col overflow-hidden">
        <div className="p-4 border-b border-gray-100 dark:border-gray-800 flex gap-4">
          <div className="relative flex-1">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="جستجوی بیمار یا نام لابراتوار..."
              className="w-full pl-4 pr-9 py-2.5 bg-gray-50 dark:bg-gray-900 border-none rounded-xl text-sm focus:ring-2 focus:ring-purple-600"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>"""

new_search = r"""      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex-1 flex flex-col overflow-hidden">
        <div className="p-2 sm:p-3 border-b border-gray-100 dark:border-gray-800 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="جستجوی بیمار یا لابراتوار..."
              className="w-full pl-3 pr-9 py-2 bg-gray-50 dark:bg-gray-900 border-none rounded-xl text-sm focus:ring-2 focus:ring-purple-600"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>"""

content = content.replace(old_search, new_search)

old_card = r"""                <div key={order.id} className={cn(
                  "p-4 bg-gray-50 dark:bg-gray-900/50 rounded-2xl border transition-all",
                  isDelayed ? "border-red-200 dark:border-red-900/50 hover:bg-red-50/50 dark:hover:bg-red-900/10" : "border-gray-100 dark:border-gray-800 hover:bg-gray-100"
                )}>"""

new_card = r"""                <div key={order.id} className={cn(
                  "p-3 bg-gray-50 dark:bg-gray-900/50 rounded-xl border transition-all",
                  isDelayed ? "border-red-200 dark:border-red-900/50 hover:bg-red-50/50 dark:hover:bg-red-900/10" : "border-gray-100 dark:border-gray-800 hover:bg-gray-100"
                )}>"""

content = content.replace(old_card, new_card)

with open("src/pages/Lab.tsx", "w") as f:
    f.write(content)
