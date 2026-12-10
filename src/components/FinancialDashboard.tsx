import React, { useMemo } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend,
} from 'recharts';
import { format, subMonths } from 'date-fns-jalali';
import { useAppStore } from '../store';
import { toPersianDigits } from '../utils';

export function FinancialDashboard() {
  const { financeTransactions, treatmentRecords, cheques, doctors } = useAppStore();

  const summary = useMemo(() => {
    const totalCollected = financeTransactions
      .filter((t) => t.type === 'PAYMENT' && t.status === 'COMPLETED')
      .reduce((acc, t) => acc + t.amount, 0);

    const totalProduction = treatmentRecords.reduce((acc, r) => acc + r.fee, 0);
    const totalDoctorShare = treatmentRecords.reduce((acc, r) => acc + r.calculatedDoctorShare, 0);
    const pendingClearing = cheques
      .filter((c) => c.chequeKind === 'CLEARING' && c.status === 'PENDING')
      .reduce((acc, c) => acc + c.amount, 0);
    const heldGuarantee = cheques
      .filter((c) => c.chequeKind === 'GUARANTEE' && c.status === 'HELD')
      .reduce((acc, c) => acc + c.amount, 0);

    return {
      totalCollected,
      totalProduction,
      totalDoctorShare,
      pendingClearing,
      heldGuarantee,
    };
  }, [financeTransactions, treatmentRecords, cheques]);

  const monthlyData = useMemo(() => {
    const now = new Date();
    const buckets: { key: string; name: string; collected: number; production: number; doctorShare: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = subMonths(now, i);
      const key = format(d, 'yyyy-MM');
      const name = format(d, 'MMMM');
      buckets.push({ key, name, collected: 0, production: 0, doctorShare: 0 });
    }

    financeTransactions.forEach((tx) => {
      if (tx.type !== 'PAYMENT' || tx.status !== 'COMPLETED') return;
      try {
        const key = format(new Date(tx.date), 'yyyy-MM');
        const bucket = buckets.find((b) => b.key === key);
        if (bucket) bucket.collected += tx.amount;
      } catch {
        // ignore invalid date
      }
    });

    treatmentRecords.forEach((rec) => {
      try {
        const key = format(new Date(rec.date), 'yyyy-MM');
        const bucket = buckets.find((b) => b.key === key);
        if (bucket) {
          bucket.production += rec.fee;
          bucket.doctorShare += rec.calculatedDoctorShare;
        }
      } catch {
        // ignore invalid date
      }
    });

    return buckets;
  }, [financeTransactions, treatmentRecords]);

  const doctorChartData = useMemo(() => {
    return doctors.map((doc) => {
      const recs = treatmentRecords.filter((r) => r.doctorId === doc.id);
      const production = recs.reduce((sum, r) => sum + r.fee, 0);
      const lab = recs.reduce((sum, r) => sum + r.labCost, 0);
      const share = recs.reduce((sum, r) => sum + r.calculatedDoctorShare, 0);
      return {
        name: doc.name.replace('دکتر ', ''),
        production,
        lab,
        share,
      };
    });
  }, [doctors, treatmentRecords]);

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white dark:bg-slate-800 p-3 rounded-xl shadow-lg border border-slate-100 dark:border-slate-700" dir="rtl">
          <p className="font-bold text-xs text-slate-900 dark:text-white mb-1.5">{label}</p>
          {payload.map((entry: any, index: number) => (
            <div key={index} className="flex items-center gap-2 text-xs mt-1">
              <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
              <span className="text-slate-600 dark:text-slate-300">{entry.name}:</span>
              <span className="font-bold tabular-nums" style={{ color: entry.color }}>
                {toPersianDigits(Number(entry.value || 0).toLocaleString())} تومان
              </span>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Real KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-700/60 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">دریافتی واقعی صندوق</p>
          <p className="text-base font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {toPersianDigits(summary.totalCollected.toLocaleString())} <span className="text-[10px] font-medium">تومان</span>
          </p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-700/60 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">کارکرد کل (پایه سهم پزشک)</p>
          <p className="text-base font-black text-teal-600 dark:text-teal-400 mt-1 tabular-nums">
            {toPersianDigits(summary.totalProduction.toLocaleString())} <span className="text-[10px] font-medium">تومان</span>
          </p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-700/60 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">چک پاس‌شونده در جریان</p>
          <p className="text-base font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
            {toPersianDigits(summary.pendingClearing.toLocaleString())} <span className="text-[10px] font-medium">تومان</span>
          </p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-700/60 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">چک ضمانت امانت (خارج از درآمد)</p>
          <p className="text-base font-black text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">
            {toPersianDigits(summary.heldGuarantee.toLocaleString())} <span className="text-[10px] font-medium">تومان</span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Monthly Production vs Real Cash Collections */}
        <div className="bg-white dark:bg-slate-800 p-5 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-700/50">
          <div className="mb-4">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">روند ۶ ماهه کارکرد و وصول واقعی</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">مقایسه کارکرد کلینیک، دریافتی نقدی و سهم پزشکان</p>
          </div>
          <div className="h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorProduction" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorCollected" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  tickFormatter={(value) => `${Math.round(value / 1000000)}M`}
                />
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" opacity={0.4} />
                <Tooltip content={<CustomTooltip />} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', paddingTop: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="production"
                  name="کارکرد کل"
                  stroke="#0d9488"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#colorProduction)"
                />
                <Area
                  type="monotone"
                  dataKey="collected"
                  name="دریافتی واقعی"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#colorCollected)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Doctor Production Share Comparison */}
        <div className="bg-white dark:bg-slate-800 p-5 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-700/50">
          <div className="mb-4">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">کارکرد و سهم پزشکان (مستقل از بدهی)</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">مقایسه کل کارکرد، هزینه لابراتوار و سهم خالص پزشک</p>
          </div>
          <div className="h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={doctorChartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" opacity={0.4} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  tickFormatter={(value) => `${Math.round(value / 1000000)}M`}
                />
                <Tooltip content={<CustomTooltip />} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', paddingTop: '12px' }} />
                <Bar dataKey="production" name="کارکرد کل" fill="#0d9488" radius={[6, 6, 0, 0]} />
                <Bar dataKey="share" name="سهم پزشک" fill="#6366f1" radius={[6, 6, 0, 0]} />
                <Bar dataKey="lab" name="لابراتوار" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
