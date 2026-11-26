import {
  ArrowRight,
  Check,
  Copy,
  FileCheck2,
  FileDown,
  Lock,
  Printer,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
  formatDaysArabic,
  formatDzd,
  generateAdministrativeComplaint,
  generateClassActionPetition,
  getAiClassificationLabelAr,
  getHazardSeverityLabelAr,
  getUtilityLabelAr,
  MINISTERIAL_DIRECTIVES,
  type ClassActionCluster,
  type ComplaintRecipientTarget,
  type ViolationItem,
} from '../utils/auditRules';

interface ComplaintGeneratorProps {
  violations: ViolationItem[];
  selectedViolation: ViolationItem | null;
  classActionDraft: {
    cluster: ClassActionCluster;
    violations: ViolationItem[];
  } | null;
  onClearClassAction: () => void;
  onSelectViolation: (violation: ViolationItem) => void;
  onComplaintSaved: (
    violationId: number,
    recipientTarget: ComplaintRecipientTarget,
  ) => void;
}

export function ComplaintGenerator({
  violations,
  selectedViolation,
  classActionDraft,
  onClearClassAction,
  onSelectViolation,
  onComplaintSaved,
}: ComplaintGeneratorProps) {
  const { user, getIdToken } = useAuth();
  const activeViolation = selectedViolation ?? violations[0] ?? null;
  const isClassActionMode = Boolean(classActionDraft);

  const [complainantName, setComplainantName] = useState(
    'مؤسسة التغذية العامة والتبريد',
  );
  const [recipientTarget, setRecipientTarget] =
    useState<ComplaintRecipientTarget>('both');
  const [copied, setCopied] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [archiveNotice, setArchiveNotice] = useState<string | null>(null);
  const [dossierPhotoFailed, setDossierPhotoFailed] = useState(false);

  useEffect(() => {
    setDossierPhotoFailed(false);
  }, [activeViolation?.id]);

  useEffect(() => {
    if (user?.displayName) {
      setComplainantName((prev) =>
        prev === 'مؤسسة التغذية العامة والتبريد' ? user.displayName || prev : prev,
      );
    }
  }, [user?.displayName]);

  const complaintText = useMemo(() => {
    if (classActionDraft) {
      return generateClassActionPetition(
        classActionDraft.cluster,
        classActionDraft.violations,
        { representativeName: complainantName },
      );
    }
    if (!activeViolation) return '';
    return generateAdministrativeComplaint(activeViolation, {
      complainantName,
      recipientTarget,
    });
  }, [activeViolation, classActionDraft, complainantName, recipientTarget]);

  const handleCopy = async () => {
    if (!complaintText) return;
    try {
      await navigator.clipboard.writeText(complaintText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setArchiveNotice('تعذر النسخ التلقائي — يمكنك تحديد النص ونسخه يدوياً.');
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handleDownloadHtmlDossier = () => {
    if (!complaintText) return;
    const title = classActionDraft
      ? `ملف_الشكوى_الجماعية_${classActionDraft.cluster.wilayaName}`
      : `ملف_الشكوى_${activeViolation?.caseCode || 'WDZ'}`;

    const shaStamp = classActionDraft
      ? `CLUSTER-${classActionDraft.cluster.clusterId}-POSTGIS`
      : activeViolation?.sha256Hash || 'PENDING-SHA256';

    const escaped = complaintText
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');

    const htmlDoc = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<title>${title} — وثّق DZ</title>
<style>
  body { font-family: 'Cairo', Tahoma, Arial, sans-serif; color: #0f172a; margin: 32px; line-height: 1.9; }
  .stamp { border: 1px solid #cbd5e1; background: #f8fafc; padding: 12px 16px; border-radius: 8px; font-family: monospace; font-size: 12px; margin-bottom: 20px; }
  pre { white-space: pre-wrap; font-family: inherit; font-size: 14px; }
</style>
</head>
<body>
  <div class="stamp">
    <strong>وثّق DZ — ختم النزاهة الجنائية:</strong> ${shaStamp}
  </div>
  <pre>${escaped}</pre>
</body>
</html>`;

    const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title}.html`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleArchiveComplaint = async () => {
    if (!activeViolation || !user || isClassActionMode) return;
    setArchiving(true);
    setArchiveNotice(null);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('يرجى تسجيل الدخول لحفظ سجل الشكوى.');

      const res = await fetch('/api/complaints', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          violationId: activeViolation.id,
          complainantName,
          recipientTarget,
          letterText: complaintText,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'تعذر أرشفة الشكوى.');
      }

      setArchiveNotice('تم تسجيل الشكوى الرسمية في قاعدة البيانات وتحديث مسار الملف.');
      onComplaintSaved(activeViolation.id, recipientTarget);
    } catch (err: unknown) {
      setArchiveNotice(
        err instanceof Error ? err.message : 'تعذر أرشفة الشكوى.',
      );
    } finally {
      setArchiving(false);
    }
  };

  if (!activeViolation && !classActionDraft) {
    return (
      <section className="rounded-xl border border-slate-800 bg-[#1e293b] p-8 text-center">
        <p className="text-sm font-semibold text-slate-200">
          لا توجد ملفات موثقة حالياً لتوليد الملف القانوني.
        </p>
      </section>
    );
  }

  const activeDirective = activeViolation
    ? MINISTERIAL_DIRECTIVES[activeViolation.violatedDirectiveCode] ??
      MINISTERIAL_DIRECTIVES['DIR-MEM-2024-118']
    : MINISTERIAL_DIRECTIVES['DIR-MEM-2024-118'];

  return (
    <section
      aria-label="مولد الملفات القانونية والشكاوى الإدارية"
      className="mx-auto max-w-5xl space-y-5"
    >
      {/* Controls Bar (hidden when printing PDF) */}
      <div className="no-print rounded-xl border border-slate-800 bg-[#1e293b] p-5 space-y-4">
        <div className="flex flex-col gap-2 border-b border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-extrabold text-slate-50">
              {isClassActionMode
                ? 'ملف الشكوى الجماعية الموحد (PostGIS 1 كم / 72 ساعة)'
                : 'مصدّر الملف القانوني والشكوى الإدارية (PDF)'}
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              {isClassActionMode
                ? 'ملف مرفق بالبصمات الجنائية موجه إلى السيد الوالي، وسيط الجمهورية، وجمعيات حماية المستهلك'
                : 'ملف إثبات جاهز للطباعة يتضمن البصمة الجنائية SHA-256، الطابع الزمني NTP، صورة المعاينة، ونتائج OCR'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {isClassActionMode && (
              <button
                type="button"
                onClick={onClearClassAction}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-500"
              >
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                <span>العودة للملفات الفردية</span>
              </button>
            )}
            <div className="font-mono-tabular text-xs font-bold text-amber-400">
              {classActionDraft
                ? `${classActionDraft.cluster.violationCount} حالات · ${formatDzd(classActionDraft.cluster.totalLossDzd)}`
                : activeViolation
                  ? `${activeViolation.caseCode} · ${formatDzd(activeViolation.estimatedLossDzd)}`
                  : ''}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {isClassActionMode && classActionDraft ? (
            <div className="rounded-lg border border-red-500/35 bg-red-950/20 px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-red-400">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>بؤرة {classActionDraft.cluster.wilayaName}</span>
              </div>
              <div className="mt-1 text-slate-300">
                {classActionDraft.cluster.communes} ({classActionDraft.cluster.violationCount} ملفات مترابطة)
              </div>
            </div>
          ) : activeViolation ? (
            <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
              <span>اختيار الملف الموثق</span>
              <select
                value={activeViolation.caseCode}
                onChange={(e) => {
                  const match = violations.find(
                    (v) => v.caseCode === e.target.value,
                  );
                  if (match) onSelectViolation(match);
                }}
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2.5 text-xs font-semibold text-slate-100 focus:border-amber-400 focus:outline-none"
              >
                {violations.map((v) => (
                  <option key={v.caseCode} value={v.caseCode}>
                    {v.caseCode} — {v.wilayaName} ({v.commune})
                  </option>
                ))}
                {!violations.some(
                  (v) => v.caseCode === activeViolation.caseCode,
                ) && (
                  <option value={activeViolation.caseCode}>
                    {activeViolation.caseCode} — {activeViolation.wilayaName} ({activeViolation.commune})
                  </option>
                )}
              </select>
            </label>
          ) : null}

          <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
            <span>
              {isClassActionMode
                ? 'اسم ممثل المتضررين / الجمعية'
                : 'اسم المشتكي / المؤسسة التجارية'}
            </span>
            <input
              type="text"
              value={complainantName}
              onChange={(e) => setComplainantName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
            />
          </label>

          {isClassActionMode ? (
            <div className="rounded-lg border border-slate-700 bg-[#0f172a] px-3.5 py-2.5 text-xs">
              <div className="text-slate-400">الجهات المستلمة للتصعيد الجماعي</div>
              <div className="mt-1 font-semibold text-slate-200">
                الوالي · وسيط الجمهورية · حماية المستهلك (APOCE)
              </div>
            </div>
          ) : (
            <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
              <span>الجهة المرسل إليها</span>
              <select
                value={recipientTarget}
                onChange={(e) =>
                  setRecipientTarget(e.target.value as ComplaintRecipientTarget)
                }
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2.5 text-xs font-semibold text-slate-100 focus:border-amber-400 focus:outline-none"
              >
                <option value="both">
                  المدير الجهوي للتوزيع + وسيط الجمهورية
                </option>
                <option value="distribution_director">
                  المدير الجهوي لتوزيع الكهرباء والغاز فقط
                </option>
                <option value="mediator">وسيط الجمهورية (المندوبية الولائية)</option>
              </select>
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>تم نسخ العريضة</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>نسخ النص الرسمي</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0f172a] px-4 py-2.5 text-xs font-bold text-slate-100 transition-colors hover:border-slate-500 whitespace-nowrap shrink-0"
            >
              <Printer className="h-4 w-4 text-slate-300" aria-hidden="true" />
              <span>طباعة / تصدير PDF</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadHtmlDossier}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0f172a] px-4 py-2.5 text-xs font-bold text-slate-100 transition-colors hover:border-slate-500 whitespace-nowrap shrink-0"
            >
              <FileDown className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <span>تنزيل ملف HTML موثّق</span>
            </button>

            {user &&
              !isClassActionMode &&
              activeViolation &&
              !activeViolation.caseCode.endsWith('DRAFT') && (
                <button
                  type="button"
                  onClick={() => void handleArchiveComplaint()}
                  disabled={archiving}
                  className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-300 transition-colors hover:bg-emerald-500/25 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {archiving ? 'جاري الأرشفة...' : 'أرشفة رسمية في الملف'}
                  </span>
                </button>
              )}
          </div>

          {archiveNotice && (
            <span className="text-xs font-semibold text-emerald-400">
              {archiveNotice}
            </span>
          )}
        </div>
      </div>

      {/* Court-Ready Printable Official Legal Dossier */}
      <article
        aria-label="الملف القانوني الرسمي الجاهز للطباعة"
        className="print-only-sheet rounded-xl border border-slate-300 bg-white p-6 text-slate-900 shadow-lg sm:p-10 space-y-6"
      >
        {/* Official Forensic Stamp Header */}
        <div className="border-b-2 border-slate-900 pb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-xs font-bold text-slate-600">
              الجمهورية الجزائرية الديمقراطية الشعبية · منصة التوثيق الجنائي «وثّق DZ»
            </div>
            <h2 className="mt-1 text-lg font-extrabold text-slate-900">
              {isClassActionMode && classActionDraft
                ? `ملف تصعيد جماعي موثّق — ولاية ${classActionDraft.cluster.wilayaName}`
                : `ملف إثبات ومنازعة إدارية — ${activeViolation?.caseCode}`}
            </h2>
          </div>
          <div className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-[11px] font-mono-tabular text-slate-800">
            <div className="flex items-center gap-1.5 font-bold">
              <Lock className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
              <span>ختم النزاهة SHA-256</span>
            </div>
            <div className="mt-0.5 break-all">
              {isClassActionMode && classActionDraft
                ? `POSTGIS-CLUSTER-${classActionDraft.cluster.clusterId} · ${classActionDraft.cluster.violationCount} FILES`
                : activeViolation?.sha256Hash || 'SIGNATURE-PENDING'}
            </div>
          </div>
        </div>

        {/* Visual Forensic Evidence & Audit Summary inside PDF */}
        {isClassActionMode && classActionDraft ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-lg border border-slate-300 bg-slate-50 p-4 text-xs">
              <div>
                <div className="text-slate-500">عدد الملفات المتزامنة</div>
                <div className="mt-0.5 font-mono-tabular font-bold text-slate-900">
                  {classActionDraft.cluster.violationCount} حالات (&lt; 72 ساعة)
                </div>
              </div>
              <div>
                <div className="text-slate-500">مجموع الخسائر المصرح بها</div>
                <div className="mt-0.5 font-mono-tabular font-bold text-red-700">
                  {formatDzd(classActionDraft.cluster.totalLossDzd)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">دفع حديث (&lt; 15 يوماً)</div>
                <div className="mt-0.5 font-mono-tabular font-bold text-emerald-700">
                  {classActionDraft.cluster.recentPaymentCuts} /{' '}
                  {classActionDraft.cluster.violationCount}
                </div>
              </div>
              <div>
                <div className="text-slate-500">المركز المكاني (1 كم)</div>
                <div className="mt-0.5 font-mono-tabular font-bold text-slate-900">
                  {classActionDraft.cluster.centerLat.toFixed(4)},{' '}
                  {classActionDraft.cluster.centerLng.toFixed(4)}
                </div>
              </div>
            </div>

            {classActionDraft.violations.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-slate-300">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="px-3 py-2 font-bold">رقم الملف</th>
                      <th className="px-3 py-2 font-bold">الحي / البلدية</th>
                      <th className="px-3 py-2 font-bold">وصل الدفع</th>
                      <th className="px-3 py-2 font-bold">الضرر المالي</th>
                      <th className="px-3 py-2 font-bold">البصمة SHA-256</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {classActionDraft.violations.map((v) => (
                      <tr key={v.caseCode}>
                        <td className="px-3 py-2 font-mono-tabular font-bold">
                          {v.caseCode}
                        </td>
                        <td className="px-3 py-2">{v.commune}</td>
                        <td className="px-3 py-2 font-mono-tabular">
                          {v.receiptNumber} ({formatDaysArabic(v.daysSincePayment)})
                        </td>
                        <td className="px-3 py-2 font-mono-tabular font-bold text-red-700">
                          {formatDzd(v.estimatedLossDzd)}
                        </td>
                        <td className="px-3 py-2 font-mono-tabular text-[11px]">
                          {(v.sha256Hash || 'موثّق').slice(0, 16)}...
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : activeViolation ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 rounded-lg border border-slate-300 bg-slate-50 p-4">
            <div className="md:col-span-1">
              {!dossierPhotoFailed ? (
                <img
                  src={activeViolation.evidencePhotoUrl}
                  alt={`دليل قطع ${getUtilityLabelAr(activeViolation.utilityType)} (${activeViolation.caseCode})`}
                  referrerPolicy="no-referrer"
                  onError={() => setDossierPhotoFailed(true)}
                  className="h-44 w-full rounded-lg border border-slate-300 object-cover"
                />
              ) : (
                <div className="flex h-44 items-center justify-center rounded-lg border border-slate-300 bg-slate-100 text-xs text-slate-600">
                  صورة مرفقة في الأرشيف الجنائي
                </div>
              )}
              <div className="mt-1.5 font-mono-tabular text-[11px] text-slate-600">
                GPS: {activeViolation.latitude.toFixed(5)},{' '}
                {activeViolation.longitude.toFixed(5)}
              </div>
            </div>

            <div className="md:col-span-2 grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-slate-500">الوكالة والبلدية</div>
                <div className="mt-0.5 font-bold text-slate-900">
                  {activeViolation.agencyName} — {activeViolation.commune}
                </div>
              </div>
              <div>
                <div className="text-slate-500">الطابع الزمني NTP/UTC</div>
                <div className="mt-0.5 font-mono-tabular font-bold text-slate-900">
                  {activeViolation.ntpLockedAt
                    ? new Date(activeViolation.ntpLockedAt).toISOString()
                    : new Date(activeViolation.reportedAt).toISOString()}
                </div>
              </div>
              <div>
                <div className="text-slate-500">تصنيف AI Vision والخطورة</div>
                <div className="mt-0.5 font-bold text-slate-900">
                  {getAiClassificationLabelAr(activeViolation.aiClassification)} ·{' '}
                  {getHazardSeverityLabelAr(activeViolation.aiHazardSeverity)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">بيانات وصل الدفع (OCR)</div>
                <div className="mt-0.5 font-mono-tabular font-bold text-emerald-800">
                  {activeViolation.ocrReferenceNumber || activeViolation.receiptNumber} ·{' '}
                  {formatDzd(
                    activeViolation.ocrAmountDzd ??
                      activeViolation.lastPaymentAmountDzd,
                  )}{' '}
                  ({formatDaysArabic(activeViolation.daysSincePayment)})
                </div>
              </div>
              <div>
                <div className="text-slate-500">الأضرار والخسائر المادية</div>
                <div className="mt-0.5 font-mono-tabular font-bold text-red-700">
                  {formatDzd(activeViolation.estimatedLossDzd)} —{' '}
                  {activeViolation.spoiledGoodsNote}
                </div>
              </div>
              <div>
                <div className="text-slate-500">المرجع الوزاري المنتهك</div>
                <div className="mt-0.5 font-bold text-amber-800">
                  {activeDirective.code} — {activeDirective.authority}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {/* Formal Arabic Petition Text */}
        <pre className="whitespace-pre-wrap font-['Cairo',sans-serif] text-sm leading-8 text-slate-900">
          {complaintText}
        </pre>
      </article>
    </section>
  );
}
