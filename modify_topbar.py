with open("src/components/layout/TopBar.tsx", "r") as f:
    content = f.read()

old_content = r"""    <header className="sticky top-0 z-40 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md border-b border-gray-200 dark:border-gray-800">
      <div className="flex items-center justify-between px-4 py-3 max-w-7xl mx-auto">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center text-teal-600 dark:text-teal-400 font-bold shadow-sm">
            M
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white leading-tight tracking-tight">مینادنت</h1>
            <p className="text-xs font-medium text-teal-600 dark:text-teal-400">سامانه مدیریت کلینیک</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <Link to="/inventory" className="hidden sm:flex p-2 text-gray-500 hover:text-orange-600 dark:text-gray-400 dark:hover:text-orange-400 rounded-full hover:bg-orange-50 dark:hover:bg-orange-900/30 transition-colors">
            <Package className="w-5 h-5" />
          </Link>
          <button className="hidden sm:flex p-2 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
            <Search className="w-5 h-5" />
          </button>
          <Link to="/ai-assistant" className="hidden sm:flex p-2 text-teal-600 hover:text-teal-700 dark:text-teal-400 dark:hover:text-teal-300 rounded-full hover:bg-teal-50 dark:hover:bg-teal-900/30 transition-colors bg-teal-50/50 dark:bg-teal-900/10">
            <Bot className="w-5 h-5" />
          </Link>
          <button className="relative p-2 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
            <Bell className="w-5 h-5" />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full ring-2 ring-white dark:ring-gray-900" />
          </button>
          <Link to="/settings" className="hidden sm:flex p-2 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
            <Settings className="w-5 h-5" />
          </Link>
          <div className="h-8 w-px bg-gray-200 dark:bg-gray-700 mx-1" />
          <button className="flex items-center gap-2 p-1 pr-3 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-semibold text-gray-900 dark:text-white">{currentUser?.name}</p>
              <p className="text-xs text-gray-500">{currentUser?.role === 'DOCTOR' ? 'پزشک' : currentUser?.role}</p>
            </div>
            <UserCircle className="w-8 h-8 text-gray-400" />
          </button>
        </div>"""

new_content = r"""    <header className="sticky top-0 z-40 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md border-b border-gray-200 dark:border-gray-800">
      <div className="flex items-center justify-between px-2 sm:px-4 py-2 max-w-7xl mx-auto">
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center text-teal-600 dark:text-teal-400 font-bold shadow-sm text-sm sm:text-base">
            M
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white leading-tight tracking-tight">مینادنت</h1>
            <p className="text-[10px] sm:text-xs font-medium text-teal-600 dark:text-teal-400">سامانه مدیریت کلینیک</p>
          </div>
        </div>
        
        <div className="flex items-center gap-1 sm:gap-2">
          <Link to="/inventory" className="hidden sm:flex p-1.5 text-gray-500 hover:text-orange-600 dark:text-gray-400 dark:hover:text-orange-400 rounded-full hover:bg-orange-50 dark:hover:bg-orange-900/30 transition-colors">
            <Package className="w-4 h-4 sm:w-5 sm:h-5" />
          </Link>
          <button className="hidden sm:flex p-1.5 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
            <Search className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <Link to="/ai-assistant" className="hidden sm:flex p-1.5 text-teal-600 hover:text-teal-700 dark:text-teal-400 dark:hover:text-teal-300 rounded-full hover:bg-teal-50 dark:hover:bg-teal-900/30 transition-colors bg-teal-50/50 dark:bg-teal-900/10">
            <Bot className="w-4 h-4 sm:w-5 sm:h-5" />
          </Link>
          <button className="relative p-1.5 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
            <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="absolute top-1 right-1 w-1.5 h-1.5 sm:w-2 sm:h-2 bg-red-500 rounded-full ring-2 ring-white dark:ring-gray-900" />
          </button>
          <Link to="/settings" className="hidden sm:flex p-1.5 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
            <Settings className="w-4 h-4 sm:w-5 sm:h-5" />
          </Link>
          <div className="h-6 sm:h-8 w-px bg-gray-200 dark:bg-gray-700 mx-0.5 sm:mx-1" />
          <button className="flex items-center gap-1.5 sm:gap-2 p-1 pr-2 sm:pr-3 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
            <div className="text-right hidden sm:block">
              <p className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white">{currentUser?.name}</p>
              <p className="text-[10px] sm:text-xs text-gray-500">{currentUser?.role === 'DOCTOR' ? 'پزشک' : currentUser?.role}</p>
            </div>
            <UserCircle className="w-6 h-6 sm:w-8 sm:h-8 text-gray-400" />
          </button>
        </div>"""

content = content.replace(old_content, new_content)

with open("src/components/layout/TopBar.tsx", "w") as f:
    f.write(content)
