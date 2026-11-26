import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Eye,
  FileText,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  formatDaysArabic,
  formatDzd,
  getAiClassificationLabelAr,
  getLifecycleLabelAr,
  getUtilityLabelAr,
  getViolationTypeLabelAr,
  type ViolationItem,
} from '../utils/auditRules';

interface ViolationsTableProps {
  violations: ViolationItem[];
  loading: boolean;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  utilityFilter: string;
  onUtilityFilterChange: (value: string) => void;
  onlyContradictions: boolean;
  onToggleContradictions: (value: boolean) => void;
  onInspectViolation: (violation: ViolationItem) => void;
  onGenerateComplaint: (violation: ViolationItem) => void;
  onResetFilters: () => void;
}

export function ViolationsTable({
  violations,
  loading,
  searchQuery,
  onSearchChange,
  utilityFilter,
  onUtilityFilterChange,
  onlyContradictions,
  onToggleContradictions,
  onInspectViolation,
  onGenerateComplaint,
  onResetFilters,
}: ViolationsTableProps) {
  return (
    <section
      aria-label="سجل تدقيق الانتهاكات"
      className="no-print rounded-xl border border-slate-800 bg-[#1e293b]"
    >
      <div className="flex flex-col gap-3 border-b border-slate-800 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-100">
            سجل الرصد الجنائي والتدقيق الميداني
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            ملفات مختومة ببصمة SHA-256، مصنّفة بالرؤية الحاسوبية، ومدققة مقابل مهلة الـ 15 يوماً
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 sm:flex-initial">
            <Search
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="بحث برقم الملف، الوكالة، البلدية..."
              aria-label="بحث في سجل الانتهاكات"
              className="w-full rounded-lg border border-slate-700 bg-[#0f172a] py-2 pr-9 pl-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <select
            value={utilityFilter}
            onChange={(e) => onUtilityFilterChange(e.target.value)}
            aria-label="تصفية حسب نوع المرفق"
            className="rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2 text-xs font-semibold text-slate-200 focus:border-amber-400 focus:outline-none"
          >
            <option value="all">جميع المرافق</option>
            <option value="electricity">الكهرباء</option>
            <option value="gas">الغاز الطبيعي</option>
            <option value="water">المياه</option>
          </select>

          <button
            type="button"
            onClick={() => onToggleContradictions(!onlyContradictions)}
            className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              onlyContradictions
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                : 'border-slate-700 bg-[#0f172a] text-slate-300 hover:border-slate-600'
            }`}
          >
            خروقات التعليمة فقط
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3 p-5">
          {[1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="h-12 animate-pulse rounded-lg bg-slate-800/70"
            />
          ))}
        </div>
      ) : violations.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <p className="text-sm font-semibold text-slate-200">
            لا توجد حالات مطابقة لمعايير التصفية الحالية
          </p>
          <p className="mt-1 text-xs text-slate-400">
            يمكنك إعادة ضبط المرشحات لعرض جميع الملفات الموثقة عبر الولايات
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700"
          >
            إعادة ضبط التصفية
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-right text-sm">
            <thead className="border-b border-slate-800 bg-[#0f172a]/50 text-xs text-slate-400">
              <tr>
                <th className="px-4 py-3 font-semibold">الملف والموقع</th>
                <th className="px-4 py-3 font-semibold">التصنيف البصري AI</th>
                <th className="px-4 py-3 font-semibold">آخر وصل دفع</th>
                <th className="px-4 py-3 font-semibold">التدقيق ومسار المعالجة</th>
                <th className="px-4 py-3 font-semibold">الخسارة المقدرة</th>
                <th className="px-4 py-3 font-semibold">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {violations.map((item) => {
                const isRecentCut = item.daysSincePayment < 15;
                const isResolved = item.lifecycleStatus === 'RESOLVED';
                return (
                  <tr
                    key={item.id}
                    className="transition-colors hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3.5">
                      <div className="font-mono-tabular text-xs font-semibold text-slate-200">
                        {item.caseCode}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-400">
                        <span>{item.wilayaName}</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>{item.commune}</span>
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                        <Cpu className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                        <span>
                          {item.aiClassification || getUtilityLabelAr(item.utilityType)}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {item.aiClassification
                          ? getAiClassificationLabelAr(item.aiClassification).split(' (')[0]
                          : getViolationTypeLabelAr(item.violationType)}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="font-mono-tabular text-xs font-semibold text-emerald-400">
                        {formatDzd(item.lastPaymentAmountDzd)}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-400 tabular-nums">
                        منذ {formatDaysArabic(item.daysSincePayment)} · {item.receiptNumber}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      {isResolved ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{getLifecycleLabelAr(item.lifecycleStatus)}</span>
                        </span>
                      ) : isRecentCut ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-400">
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>قطع تعسفي (أقل من 15 يوماً)</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>تناقض مع {item.violatedDirectiveCode}</span>
                        </span>
                      )}
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {getLifecycleLabelAr(item.lifecycleStatus)}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 font-mono-tabular text-xs font-bold text-slate-100">
                      {formatDzd(item.estimatedLossDzd)}
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onInspectViolation(item)}
                          aria-label={`معاينة ملف ${item.caseCode}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0f172a] px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:text-white whitespace-nowrap shrink-0"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>معاينة</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onGenerateComplaint(item)}
                          aria-label={`إنشاء ملف قانوني ${item.caseCode}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 border border-amber-500/35 px-2.5 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/25 whitespace-nowrap shrink-0"
                        >
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>ملف PDF</span>
                        </button>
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
