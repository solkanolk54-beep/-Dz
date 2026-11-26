import { AlertOctagon, FileStack, MapPin, Users } from 'lucide-react';
import {
  formatDzd,
  type ClassActionCluster,
  type ViolationItem,
} from '../utils/auditRules';

interface ClusterEscalationPanelProps {
  clusters: ClassActionCluster[];
  allViolations: ViolationItem[];
  onLaunchClassActionDossier: (
    cluster: ClassActionCluster,
    matchedViolations: ViolationItem[],
  ) => void;
}

export function ClusterEscalationPanel({
  clusters,
  allViolations,
  onLaunchClassActionDossier,
}: ClusterEscalationPanelProps) {
  return (
    <section
      aria-label="التجمعات المكانية والشكاوى الجماعية"
      className="no-print rounded-xl border border-slate-800 bg-[#1e293b] p-5 space-y-4"
    >
      <div className="flex flex-col gap-2 border-b border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-red-500/35 bg-red-500/10 text-red-400">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-100">
              التصعيد الجماعي الآلي عبر PostGIS (نطاق 1 كم / 72 ساعة)
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              يرصد تلقائياً تجمعات 5 مخالفات فأكثر ضمن دائرة 1 كيلومتر خلال 72 ساعة لتوليد ملف شكوى جماعية موجّه للوالي ووسيط الجمهورية وجمعيات حماية المستهلك
            </p>
          </div>
        </div>
      </div>

      {clusters.length === 0 ? (
        <div className="rounded-lg border border-slate-800 bg-[#0f172a]/50 p-6 text-center text-xs text-slate-400">
          لم تتجاوز أي منطقة عتبة التجمع المكاني (3 حالات فأكثر ضمن 1 كم خلال 72 ساعة) حالياً.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {clusters.map((cluster) => {
            const matched = allViolations.filter((v) =>
              cluster.caseCodes.includes(v.caseCode),
            );
            return (
              <div
                key={cluster.clusterId}
                className={`rounded-xl border p-4 space-y-3 ${
                  cluster.isClassActionReady
                    ? 'border-red-500/45 bg-red-950/15'
                    : 'border-amber-500/35 bg-[#0f172a]/70'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertOctagon
                      className={`h-4 w-4 shrink-0 ${
                        cluster.isClassActionReady
                          ? 'text-red-400'
                          : 'text-amber-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="text-sm font-bold text-slate-100">
                      {cluster.wilayaName} — {cluster.communes}
                    </span>
                  </div>
                  <span
                    className={`text-xs font-extrabold tabular-nums ${
                      cluster.isClassActionReady
                        ? 'text-red-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {cluster.isClassActionReady
                      ? `بؤرة تصعيد جماعي (${cluster.violationCount} حالات)`
                      : `مراقبة مبكرة (${cluster.violationCount} حالات)`}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 rounded-lg bg-[#0f172a]/80 p-3 text-xs">
                  <div>
                    <div className="text-slate-400">إجمالي الخسائر</div>
                    <div className="mt-0.5 font-mono-tabular font-bold text-red-400">
                      {formatDzd(cluster.totalLossDzd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">دفع حديث</div>
                    <div className="mt-0.5 font-mono-tabular font-bold text-emerald-400">
                      {cluster.recentPaymentCuts} / {cluster.violationCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">المركز الجغرافي</div>
                    <div className="mt-0.5 flex items-center gap-1 font-mono-tabular text-slate-200">
                      <MapPin className="h-3 w-3 text-amber-400 shrink-0" aria-hidden="true" />
                      <span>
                        {cluster.centerLat.toFixed(3)}, {cluster.centerLng.toFixed(3)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-[11px] font-mono-tabular text-slate-400 truncate">
                  الملفات: {cluster.caseCodes.join(' · ')}
                </div>

                <button
                  type="button"
                  onClick={() => onLaunchClassActionDossier(cluster, matched)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400"
                >
                  <FileStack className="h-4 w-4" aria-hidden="true" />
                  <span>
                    توليد ملف شكوى جماعية (الوالي · وسيط الجمهورية · حماية المستهلك)
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
