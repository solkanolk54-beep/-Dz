import { Building2, CheckCircle2, Clock, ShieldAlert } from 'lucide-react';
import type { AgencyAccountabilityItem } from '../utils/auditRules';

interface AgencyLeaderboardProps {
  agencies: AgencyAccountabilityItem[];
  loading?: boolean;
}

export function AgencyLeaderboard({
  agencies,
  loading = false,
}: AgencyLeaderboardProps) {
  return (
    <section
      aria-label="لوحة مساءلة الوكالات المحلية"
      className="no-print rounded-xl border border-slate-800 bg-[#1e293b]"
    >
      <div className="flex flex-col gap-1 border-b border-slate-800 p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
          <h2 className="text-base font-extrabold text-slate-100">
            لوحة مساءلة الوكالات المحلية ومؤشرات الامتثال
          </h2>
        </div>
        <p className="text-xs text-slate-400">
          متابعة دورة حياة الملفات (موثّقة ← شكوى مرسلة ← تمت المعالجة)، متوسط زمن الحل، ونسبة الامتثال للتعليمات الوزارية
        </p>
      </div>

      {loading ? (
        <div className="space-y-3 p-5">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-11 animate-pulse rounded-lg bg-slate-800/70"
            />
          ))}
        </div>
      ) : agencies.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-400">
          لا توجد بيانات أداء للوكالات حتى الآن.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-right text-xs">
            <thead className="border-b border-slate-800 bg-[#0f172a]/50 text-slate-400">
              <tr>
                <th className="px-4 py-3 font-semibold">الوكالة المحلية والولاية</th>
                <th className="px-4 py-3 font-semibold">إجمالي الملفات</th>
                <th className="px-4 py-3 font-semibold">حالة دورة المعالجة</th>
                <th className="px-4 py-3 font-semibold">متوسط زمن الحل</th>
                <th className="px-4 py-3 font-semibold">مؤشر الامتثال الوزاري</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {agencies.map((agency) => {
                const isLow = agency.complianceScore < 45;
                const isMedium =
                  agency.complianceScore >= 45 && agency.complianceScore < 75;
                return (
                  <tr
                    key={agency.agencyName}
                    className="transition-colors hover:bg-slate-800/35"
                  >
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-slate-100">
                        {agency.agencyName}
                      </div>
                      <div className="mt-0.5 text-slate-400">
                        ولاية {agency.wilayaName}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 font-mono-tabular font-bold text-slate-200">
                      {agency.totalCases} ملفات · {agency.contradictionCount} خروقات
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                        <span className="text-slate-300">
                          موثّقة: {agency.documentedCount}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-400">
                          شكاوى مرسلة: {agency.complaintSentCount}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-400">
                          معالجة: {agency.resolvedCount}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 font-mono-tabular text-slate-200">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        <span>
                          {agency.avgResolutionHours !== null
                            ? `${agency.avgResolutionHours} ساعة`
                            : 'قيد الانتظار'}
                        </span>
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        {isLow ? (
                          <ShieldAlert className="h-4 w-4 text-red-400 shrink-0" aria-hidden="true" />
                        ) : isMedium ? (
                          <Clock className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                        )}
                        <span
                          className={`font-mono-tabular font-extrabold ${
                            isLow
                              ? 'text-red-400'
                              : isMedium
                                ? 'text-amber-400'
                                : 'text-emerald-400'
                          }`}
                        >
                          {agency.complianceScore}%
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
