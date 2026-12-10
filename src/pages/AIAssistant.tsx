import React, { useState } from 'react';
import { Bot, Sparkles, Send, User, ChevronRight } from 'lucide-react';
import { cn, triggerHaptic } from '../utils';

export default function AIAssistant() {
  const [messages, setMessages] = useState<{role: 'user' | 'ai', text: string}[]>([
    { role: 'ai', text: 'سلام! من دستیار هوشمند مینادنت هستم. چطور می‌توانم کمک کنم؟' }
  ]);
  const [input, setInput] = useState('');

  const handleSend = () => {
    if (!input.trim()) return;
    triggerHaptic('light');
    setMessages(prev => [...prev, { role: 'user', text: input }]);
    setInput('');
    
    // Simulate AI thinking
    setTimeout(() => {
      triggerHaptic('medium');
      setMessages(prev => [...prev, { 
        role: 'ai', 
        text: 'در حال حاضر در نسخه دمو هستم و امکان پردازش واقعی هوش مصنوعی وجود ندارد. این بخش در آینده برای تحلیل رادیوگرافی، پیشنهاد طرح درمان و پاسخ به سوالات کلینیکی فعال خواهد شد.' 
      }]);
    }, 1500);
  };

  return (
    <div className="pb-24 pt-4 px-4 max-w-3xl mx-auto space-y-4 h-full flex flex-col">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-12 h-12 bg-purple-100 dark:bg-purple-900/30 text-purple-600 rounded-2xl flex items-center justify-center">
          <Bot className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            دستیار هوشمند <Sparkles className="w-5 h-5 text-amber-500" />
          </h2>
          <p className="text-gray-500 mt-1">پاسخگویی به سوالات، تحلیل پرونده‌ها و پیشنهادهای درمانی</p>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-sm ring-1 ring-gray-900/5 flex-1 overflow-hidden flex flex-col relative">
        {/* Chat Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((msg, i) => (
            <div key={i} className={cn(
              "flex gap-3 max-w-[85%]",
              msg.role === 'user' ? "mr-auto flex-row-reverse" : "ml-auto"
            )}>
              <div className={cn(
                "w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-1",
                msg.role === 'user' ? "bg-gray-100 dark:bg-gray-700 text-gray-500" : "bg-purple-100 dark:bg-purple-900/30 text-purple-600"
              )}>
                {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>
              <div className={cn(
                "p-3 rounded-2xl text-sm leading-relaxed",
                msg.role === 'user' 
                  ? "bg-teal-600 text-white rounded-tl-sm" 
                  : "bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-200 rounded-tr-sm border border-gray-100 dark:border-gray-800"
              )}>
                {msg.text}
              </div>
            </div>
          ))}
        </div>

        {/* Suggested Queries */}
        <div className="px-4 py-2 flex gap-2 overflow-x-auto no-scrollbar">
          {['خلاصه مالی امروز', 'بیماران نیازمند پیگیری', 'تحلیل عکس OPG بیمار رضایی'].map((q, i) => (
            <button 
              key={i}
              onClick={() => setInput(q)}
              className="px-3 py-1.5 bg-gray-50 hover:bg-gray-100 dark:bg-gray-900 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-300 rounded-xl text-xs font-bold whitespace-nowrap transition-colors border border-gray-200 dark:border-gray-700"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Input Area */}
        <div className="p-4 bg-white dark:bg-gray-800 border-t border-gray-100 dark:border-gray-800">
          <div className="flex items-end gap-2 bg-gray-50 dark:bg-gray-900 rounded-2xl p-2 border border-gray-200 dark:border-gray-700 focus-within:border-purple-500 focus-within:ring-1 focus-within:ring-purple-500 transition-all">
            <textarea 
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="سوال خود را بپرسید..."
              className="flex-1 max-h-32 min-h-[44px] bg-transparent border-none focus:ring-0 resize-none text-sm p-2 py-2.5 text-gray-900 dark:text-white"
              rows={1}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
            />
            <button 
              onClick={handleSend}
              disabled={!input.trim()}
              className="w-10 h-10 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white flex items-center justify-center shrink-0 transition-colors shadow-sm"
            >
              <Send className="w-5 h-5 rotate-180" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
