import re

with open('src/pages/Patients.tsx', 'r') as f:
    content = f.read()

patients_search = r'<div \s*key=\{patient\.id\}.*?className="bg-white dark:bg-gray-800 p-3 sm:p-4 rounded-2xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"\s*>\s*<div>.*?</div>\s*</div>\s*</div>'

patients_replace = r"""<div 
                key={patient.id}
                onClick={() => {
                  triggerHaptic('medium');
                  setSelectedPatient(patient);
                }}
                className="bg-white dark:bg-gray-800 p-2.5 sm:p-3 rounded-xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 hover:shadow-md hover:border-teal-200 transition-all cursor-pointer group flex flex-col justify-between border border-transparent"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 sm:gap-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-teal-500 to-teal-700 text-white rounded-xl flex items-center justify-center font-bold text-lg shadow-inner shrink-0">
                      {patient.firstName[0]}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm sm:text-base text-gray-900 dark:text-white group-hover:text-teal-600 transition-colors truncate">
                        {patient.firstName} {patient.lastName}
                      </h3>
                      <div className="flex items-center gap-2 mt-0.5 text-[10px] sm:text-xs text-gray-500">
                         <span className="flex items-center gap-1 font-mono bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded text-gray-600 dark:text-gray-300">
                           {toPersianDigits(patient.fileNumber)}
                         </span>
                         <span className="flex items-center" dir="ltr">{toPersianDigits(patient.mobile)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center justify-center w-8 h-8 rounded-full bg-gray-50 dark:bg-gray-700 text-gray-400 group-hover:bg-teal-50 group-hover:text-teal-600 transition-colors">
                    <ChevronLeft className="w-4 h-4" />
                  </div>
                </div>
              </div>"""

content = re.sub(patients_search, patients_replace, content, flags=re.DOTALL)

with open('src/pages/Patients.tsx', 'w') as f:
    f.write(content)

