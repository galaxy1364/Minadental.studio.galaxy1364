import React, { useState } from 'react';
import { cn, toPersianDigits } from '../utils';
import { 
  MessageSquare, Send, Users, 
  Smartphone, Bell, Plus, CheckCircle2,
  Calendar, Clock, Filter, AlertCircle, FileText
} from 'lucide-react';

interface Campaign {
  id: string;
  title: string;
  channels: ('SMS' | 'WHATSAPP' | 'BALE' | 'RUBIKA')[];
  status: 'DRAFT' | 'SCHEDULED' | 'RUNNING' | 'COMPLETED';
  audienceCount: number;
  sentCount: number;
  scheduledFor?: Date;
}

const mockCampaigns: Campaign[] = [
  {
    id: '1',
    title: 'تخفیف ویژه عید نوروز - بلیچینگ',
    channels: ['SMS', 'WHATSAPP'],
    status: 'COMPLETED',
    audienceCount: 1250,
    sentCount: 1248,
  },
  {
    id: '2',
    title: 'یادآوری چکاپ ۶ ماهه',
    channels: ['BALE', 'SMS'],
    status: 'RUNNING',
    audienceCount: 300,
    sentCount: 145,
  },
  {
    id: '3',
    title: 'اطلاع‌رسانی تغییر ساعت کاری در رمضان',
    channels: ['RUBIKA', 'WHATSAPP', 'SMS'],
    status: 'SCHEDULED',
    audienceCount: 5000,
    sentCount: 0,
    scheduledFor: new Date(Date.now() + 86400000 * 2),
  }
];

export function CRMView() {
  const [activeTab, setActiveTab] = useState<'CAMPAIGNS' | 'TEMPLATES' | 'LOGS'>('CAMPAIGNS');

  const getChannelIcon = (channel: string) => {
    switch (channel) {
      case 'SMS': return <Smartphone className="w-4 h-4 text-slate-500" />;
      case 'WHATSAPP': return <MessageSquare className="w-4 h-4 text-green-500" />;
      case 'BALE': return <MessageSquare className="w-4 h-4 text-emerald-500" />; // Placeholder for Bale
      case 'RUBIKA': return <MessageSquare className="w-4 h-4 text-orange-500" />; // Placeholder for Rubika
      default: return <Bell className="w-4 h-4 text-slate-500" />;
    }
  };

  const getChannelName = (channel: string) => {
    switch (channel) {
      case 'SMS': return 'پیامک';
      case 'WHATSAPP': return 'واتس‌اپ';
      case 'BALE': return 'بله';
      case 'RUBIKA': return 'روبیکا';
      default: return channel;
    }
  };

  return (
    <div className="space-y-6 pb-20 pt-16 px-4 md:px-8 max-w-7xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500" dir="rtl">
      
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-black text-gray-900 dark:text-white flex items-center gap-3">
            <Send className="w-8 h-8 text-teal-600" />
            CRM و ارتباطات هوشمند
          </h1>
          <p className="text-gray-500 dark:text-gray-400 mt-2 text-sm">
            مدیریت کمپین‌های تبلیغاتی، یادآوری‌ها و پیام‌های چندکاناله
          </p>
        </div>
        <button className="bg-teal-600 hover:bg-teal-700 text-white px-5 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-sm shadow-teal-600/20">
          <Plus className="w-5 h-5" />
          کمپین جدید
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3 text-teal-600 dark:text-teal-400 mb-2">
            <Users className="w-5 h-5" />
            <span className="font-bold">مخاطبین فعال</span>
          </div>
          <div className="text-3xl font-black text-gray-900 dark:text-white">
            {toPersianDigits(12450)}
          </div>
        </div>
        <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3 text-blue-600 dark:text-blue-400 mb-2">
            <Send className="w-5 h-5" />
            <span className="font-bold">پیام‌های ارسال شده (ماه)</span>
          </div>
          <div className="text-3xl font-black text-gray-900 dark:text-white">
            {toPersianDigits(45800)}
          </div>
        </div>
        <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400 mb-2">
            <CheckCircle2 className="w-5 h-5" />
            <span className="font-bold">نرخ موفقیت تحویل</span>
          </div>
          <div className="text-3xl font-black text-gray-900 dark:text-white">
            {toPersianDigits(98.5)}%
          </div>
        </div>
        <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3 text-purple-600 dark:text-purple-400 mb-2">
            <MessageSquare className="w-5 h-5" />
            <span className="font-bold">کمپین‌های فعال</span>
          </div>
          <div className="text-3xl font-black text-gray-900 dark:text-white">
            {toPersianDigits(3)}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-gray-200 dark:border-gray-700 pb-px overflow-x-auto no-scrollbar">
        {[
          { id: 'CAMPAIGNS', label: 'کمپین‌ها', icon: Send },
          { id: 'TEMPLATES', label: 'قالب‌های پیام', icon: FileText },
          { id: 'LOGS', label: 'تاریخچه ارسال', icon: Clock },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={cn(
              "flex items-center gap-2 px-6 py-3 text-sm font-bold border-b-2 transition-colors whitespace-nowrap",
              activeTab === tab.id 
                ? "border-teal-600 text-teal-600 dark:text-teal-400" 
                : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300"
            )}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        
        {/* Toolbar */}
        <div className="p-4 border-b border-gray-100 dark:border-gray-700 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="relative">
              <input 
                type="text" 
                placeholder="جستجوی کمپین..." 
                className="pl-4 pr-10 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 outline-none w-64"
              />
              <Filter className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>
        </div>

        {/* List */}
        <div className="divide-y divide-gray-100 dark:divide-gray-700">
          {mockCampaigns.map(campaign => (
            <div key={campaign.id} className="p-4 md:p-6 hover:bg-gray-50 dark:hover:bg-gray-900/50 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4">
              
              <div className="flex items-start gap-4">
                <div className={cn(
                  "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                  campaign.status === 'RUNNING' ? "bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400" :
                  campaign.status === 'COMPLETED' ? "bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400" :
                  "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                )}>
                  <Send className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 dark:text-white">{campaign.title}</h3>
                  <div className="flex items-center gap-3 mt-2 text-xs">
                    <div className="flex items-center gap-1">
                      {campaign.channels.map(ch => (
                        <div key={ch} className="bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded-md flex items-center gap-1 text-gray-600 dark:text-gray-300">
                          {getChannelIcon(ch)}
                          <span>{getChannelName(ch)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-6 md:min-w-[400px] justify-between bg-gray-50 dark:bg-gray-900/50 p-3 rounded-xl">
                
                <div className="text-center">
                  <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">مخاطبین</div>
                  <div className="font-bold text-gray-900 dark:text-white font-mono">{toPersianDigits(campaign.audienceCount)}</div>
                </div>
                
                <div className="text-center">
                  <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">ارسال شده</div>
                  <div className="font-bold text-gray-900 dark:text-white font-mono">{toPersianDigits(campaign.sentCount)}</div>
                </div>

                <div className="text-center min-w-[80px]">
                  <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">وضعیت</div>
                  <span className={cn(
                    "text-xs font-bold px-2 py-1 rounded-md",
                    campaign.status === 'RUNNING' ? "bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-400" :
                    campaign.status === 'COMPLETED' ? "bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-400" :
                    "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400"
                  )}>
                    {campaign.status === 'RUNNING' ? 'در حال اجرا' : 
                     campaign.status === 'COMPLETED' ? 'پایان یافته' : 
                     campaign.status === 'SCHEDULED' ? 'زمان‌بندی شده' : 'پیش‌نویس'}
                  </span>
                </div>

              </div>
            </div>
          ))}
        </div>
      </div>
      
    </div>
  );
}
