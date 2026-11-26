import {
  AlertTriangle,
  Banknote,
  FileWarning,
  ShieldAlert,
} from 'lucide-react';
import { formatDzd, type DashboardMetrics } from '../utils/auditRules';

interface KpiStripProps {
  metrics: DashboardMetrics;
  loading?: boolean;
}

export function KpiStrip({ metrics, loading = false }: KpiStripProps) {
  const cards = [
    {
      id: 'total',
      label: 'إجمالي الانتهاكات الموثقة',
      value: loading ? '—' : `${metrics.totalViolations}`,
      subtext: 'ملفات مرفقة بصور وإحداثيات GPS',
      icon: FileWarning,
      tone: 'text-slate-100',
      iconColor: 'text-slate-300',
    },
    {
      id: 'losses',
      label: 'خسائر البضائع المتلفة المقدرة',
      value: loading ? '—' : formatDzd(metrics.totalLossDzd),
      subtext: 'أضرار التجار والصيدليات والمخابز',
      icon: Banknote,
      tone: 'text-red-400',
      iconColor: 'text-red-400',
    },
    {
      id: 'recent-payment',
      label: 'قطع رغم الدفع الحديث (أقل من 15 يوماً)',
      value: loading ? '—' : `${metrics.recentPaymentPercentage}%`,
      subtext: `${metrics.recentPaymentCount} حالات بوصل دفع حديث`,
      icon: ShieldAlert,
      tone: 'text-emerald-400',
      iconColor: 'text-emerald-400',
    },
    {
      id: 'contradictions',
      label: 'تناقضات التعليمة الوزارية',
      value: loading ? '—' : `${metrics.contradictionCount}`,
      subtext: 'مخالفات صريحة للتعليمة 118 / 042',
      icon: AlertTriangle,
      tone: 'text-amber-400',
      iconColor: 'text-amber-400',
    },
  ];

  return (
    <section
      aria-label="مؤشرات الرصد الحي"
      className="no-print grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.id}
            className="rounded-xl border border-slate-800 bg-[#1e293b] p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-400">
                {card.label}
              </span>
              <Icon
                className={`h-4 w-4 shrink-0 ${card.iconColor}`}
                aria-hidden="true"
              />
            </div>
            <div
              className={`mt-3 text-2xl font-extrabold tracking-tight tabular-nums ${card.tone}`}
            >
              {card.value}
            </div>
            <p className="mt-1.5 text-xs text-slate-400">{card.subtext}</p>
          </div>
        );
      })}
    </section>
  );
}
