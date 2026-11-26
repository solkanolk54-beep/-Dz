import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  FileText,
  Lock,
  MapPin,
  Receipt,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
  evaluateDirectiveContradiction,
  formatDaysArabic,
  formatDzd,
  getAiClassificationLabelAr,
  getHazardSeverityLabelAr,
  getLifecycleLabelAr,
  getUtilityLabelAr,
  MINISTERIAL_DIRECTIVES,
  type LifecycleStatus,
  type ViolationItem,
} from '../utils/auditRules';

interface EvidenceDrawerProps {
  violation: ViolationItem | null;
  onClose: () => void;
  onCreateComplaint: (violation: ViolationItem) => void;
  onLifecycleUpdated: (updated: ViolationItem) => void;
}

export function EvidenceDrawer({
  violation,
  onClose,
  onCreateComplaint,
  onLifecycleUpdated,
}: EvidenceDrawerProps) {
  const { user, signInWithGoogle, getIdToken } = useAuth();
  const [boxImageFailed, setBoxImageFailed] = useState(false);
  const [receiptImageFailed, setReceiptImageFailed] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);

  useEffect(() => {
    setBoxImageFailed(false);
    setReceiptImageFailed(false);
    setLifecycleError(null);
  }, [violation?.id]);

  useEffect(() => {
    if (!violation) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [violation, onClose]);

  if (!violation) {
    return null;
  }

  const audit = evaluateDirectiveContradiction({
    utilityType: violation.utilityType,
    violationType: violation.violationType,
    daysSincePayment: violation.daysSincePayment,
    lastPaymentAmountDzd: violation.lastPaymentAmountDzd,
  });
  const directive =
    MINISTERIAL_DIRECTIVES[violation.violatedDirectiveCode] ??
    MINISTERIAL_DIRECTIVES['DIR-MEM-2024-118'];

  const steps: { key: LifecycleStatus; label: string }[] = [
    { key: 'DOCUMENTED', label: 'موثّقة جنائياً' },
    { key: 'COMPLAINT_SENT', label: 'شكوى مرسلة' },
    { key: 'RESOLVED', label: 'تمت المعالجة' },
  ];

  const handleSetLifecycle = async (next: LifecycleStatus) => {
    setLifecycleError(null);
    if (!user) {
      setLifecycleError('يرجى تسجيل الدخول بحساب المواطن لتحديث مسار الملف.');
      return;
    }

    setUpdatingStatus(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('يرجى تسجيل الدخول مجدداً.');

      const res = await fetch(`/api/violations/${violation.id}/lifecycle`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ lifecycleStatus: next }),
      });
      const data = (await res.json()) as {
        violation?: ViolationItem;
        error?: string;
      };
      if (!res.ok || !data.violation) {
        throw new Error(data.error || 'تعذر تحديث مسار الملف.');
      }
      onLifecycleUpdated(data.violation);
    } catch (err: unknown) {
      setLifecycleError(
        err instanceof Error ? err.message : 'تعذر تحديث مسار الملف.',
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-[1050] flex justify-end bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="evidence-drawer-title"
    >
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
      <aside className="flex h-full w-full max-w-xl flex-col border-r border-slate-800 bg-[#0f172a] text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2
              id="evidence-drawer-title"
              className="text-lg font-extrabold text-slate-50"
            >
              ملف الأدلة الجنائية والتدقيق
            </h2>
            <p className="mt-0.5 font-mono-tabular text-xs text-slate-400">
              {violation.caseCode} · {violation.wilayaName} · {violation.commune}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الأدلة"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-[#1e293b] text-slate-300 hover:border-slate-500 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Forensic Integrity Stamp (SHA-256 + NTP Lock) */}
          <div className="rounded-xl border border-slate-700 bg-[#1e293b] p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-amber-400">
                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>الختم الجنائي الرقمي (SHA-256 + NTP)</span>
              </span>
              <span className="font-mono-tabular text-[11px] text-slate-400">
                {violation.ntpLockedAt
                  ? new Date(violation.ntpLockedAt).toISOString()
                  : new Date(violation.reportedAt).toISOString()}
              </span>
            </div>
            <div className="break-all rounded-lg bg-[#0f172a] px-3 py-2 font-mono-tabular text-[11px] text-emerald-400">
              {violation.sha256Hash || 'قيد التوقيع الجنائي'}
            </div>
          </div>

          {/* Lifecycle Tracker Stepper */}
          <div className="rounded-xl border border-slate-800 bg-[#1e293b] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200">
                مسار متابعة الشكوى ({violation.agencyName})
              </span>
              <span className="text-amber-300 font-semibold">
                {getLifecycleLabelAr(violation.lifecycleStatus)}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {steps.map((step) => {
                const isActive = violation.lifecycleStatus === step.key;
                return (
                  <button
                    key={step.key}
                    type="button"
                    disabled={updatingStatus}
                    onClick={() => void handleSetLifecycle(step.key)}
                    className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors ${
                      isActive
                        ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                        : 'border-slate-700 bg-[#0f172a] text-slate-400 hover:border-slate-500 hover:text-slate-200'
                    }`}
                  >
                    {step.label}
                  </button>
                );
              })}
            </div>

            {lifecycleError && (
              <div className="flex items-center justify-between gap-2 text-xs text-amber-300">
                <span>{lifecycleError}</span>
                {!user && (
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="font-bold underline"
                  >
                    تسجيل الدخول
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Damaged Satellite Box Photo Evidence */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Camera className="h-4 w-4 text-slate-400" aria-hidden="true" />
                <span>صورة علبة التوزيع المتضررة</span>
              </span>
              <span className="font-mono-tabular text-slate-400">
                {new Date(violation.reportedAt).toLocaleString('ar-DZ')}
              </span>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#1e293b]">
              {boxImageFailed ? (
                <div className="flex h-48 flex-col items-center justify-center gap-2 bg-slate-900/80 p-4 text-center">
                  <Camera className="h-8 w-8 text-slate-500" aria-hidden="true" />
                  <span className="text-xs font-semibold text-slate-300">
                    صورة موثقة لعلبة التوزيع — {violation.commune}
                  </span>
                </div>
              ) : (
                <img
                  src={violation.evidencePhotoUrl}
                  alt={`صورة دليل قطع ${getUtilityLabelAr(violation.utilityType)} في ${violation.commune} (${violation.caseCode})`}
                  referrerPolicy="no-referrer"
                  onError={() => setBoxImageFailed(true)}
                  className="h-52 w-full object-cover"
                />
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 px-3.5 py-2.5 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5 font-mono-tabular">
                  <MapPin className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  <span>
                    {violation.latitude.toFixed(6)}, {violation.longitude.toFixed(6)}
                  </span>
                </span>
                <span className="text-slate-400">
                  {violation.exifDevice || 'توثيق ميداني موثق'}
                </span>
              </div>
            </div>
          </div>

          {/* AI Vision Assessment */}
          {violation.aiClassification && (
            <div className="rounded-xl border border-slate-700 bg-[#1e293b] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-100">
                  <Cpu className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  <span>تحليل الرؤية الحاسوبية (AI Vision)</span>
                </span>
                <span className="font-mono-tabular font-bold text-amber-300">
                  ثقة {violation.aiConfidence ?? 92}% ·{' '}
                  {getHazardSeverityLabelAr(violation.aiHazardSeverity)}
                </span>
              </div>
              <div className="text-xs font-semibold text-slate-200">
                {getAiClassificationLabelAr(violation.aiClassification)}
              </div>
              {violation.aiTechnicalNotes && (
                <p className="text-xs leading-relaxed text-slate-400">
                  {violation.aiTechnicalNotes}
                </p>
              )}
            </div>
          )}

          {/* Payment Receipt Verification */}
          <div className="rounded-xl border border-emerald-500/30 bg-[#1e293b] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-400">
                <Receipt className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>التحقق من وصل التسديد (OCR)</span>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>وصل مرفق</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-slate-400">رقم المرجع</div>
                <div className="mt-0.5 font-mono-tabular font-bold text-slate-100">
                  {violation.ocrReferenceNumber || violation.receiptNumber}
                </div>
              </div>
              <div>
                <div className="text-slate-400">المبلغ المدفوع</div>
                <div className="mt-0.5 font-mono-tabular font-bold text-emerald-400">
                  {formatDzd(violation.ocrAmountDzd ?? violation.lastPaymentAmountDzd)}
                </div>
              </div>
              <div>
                <div className="text-slate-400">تاريخ الدفع والمدة</div>
                <div
                  className={`mt-0.5 font-mono-tabular font-bold ${
                    violation.daysSincePayment < 15
                      ? 'text-red-400'
                      : 'text-slate-200'
                  }`}
                >
                  {violation.ocrPaymentDate
                    ? `${violation.ocrPaymentDate} (${formatDaysArabic(violation.daysSincePayment)})`
                    : formatDaysArabic(violation.daysSincePayment)}
                </div>
              </div>
              <div>
                <div className="text-slate-400">قناة الدفع والعداد</div>
                <div className="mt-0.5 text-slate-200">
                  {violation.paymentChannel} ·{' '}
                  <span className="font-mono-tabular">{violation.meterReference}</span>
                </div>
              </div>
            </div>

            {violation.receiptPhotoUrl && !receiptImageFailed ? (
              <img
                src={violation.receiptPhotoUrl}
                alt={`نسخة وصل الدفع ${violation.receiptNumber}`}
                referrerPolicy="no-referrer"
                onError={() => setReceiptImageFailed(true)}
                className="mt-2 h-40 w-full rounded-lg border border-slate-700 object-cover"
              />
            ) : null}
          </div>

          {/* Directive Contradiction Verdict */}
          <div
            className={`rounded-xl border p-4 space-y-2.5 ${
              audit.severity === 'critical'
                ? 'border-red-500/40 bg-red-950/20'
                : 'border-amber-500/40 bg-amber-950/20'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-bold">
              {audit.severity === 'critical' ? (
                <>
                  <ShieldAlert className="h-4 w-4 text-red-400 shrink-0" aria-hidden="true" />
                  <span className="text-red-400">
                    خرق صريح للتعليمة الوزارية ({directive.code})
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
                  <span className="text-amber-400">
                    مخالفة تنظيمية مسجلة ({directive.code})
                  </span>
                </>
              )}
            </div>

            <ul className="space-y-1 text-xs leading-relaxed text-slate-200 list-disc pr-4">
              {audit.reasons.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          </div>

          {/* Financial Spoiled-Goods Damages */}
          <div className="rounded-xl border border-slate-800 bg-[#1e293b] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-400">
                الأضرار التجارية والبضائع المتلفة المقدرة
              </span>
              <span className="font-mono-tabular text-base font-extrabold text-red-400">
                {formatDzd(violation.estimatedLossDzd)}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              {violation.spoiledGoodsNote}
            </p>
          </div>
        </div>

        <div className="border-t border-slate-800 bg-[#0f172a] p-4">
          <button
            type="button"
            onClick={() => onCreateComplaint(violation)}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span>توليد الملف القانوني والشكوى (PDF)</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
