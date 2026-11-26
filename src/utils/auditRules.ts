export type UtilityType = 'electricity' | 'gas' | 'water';
export type ViolationType =
  | 'arbitrary_cut'
  | 'box_tampering'
  | 'unnotified_disconnection';
export type CitizenCategory = 'merchant' | 'household' | 'clinic_pharmacy';
export type ViolationStatus =
  | 'documented'
  | 'complaint_filed'
  | 'escalated_mediator';
export type LifecycleStatus = 'DOCUMENTED' | 'COMPLAINT_SENT' | 'RESOLVED';
export type AiClassification =
  | 'CUT_AT_SATELLITE'
  | 'EXPOSED_WIRES'
  | 'METER_REMOVED'
  | 'UNCLASSIFIED';
export type AiHazardSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type ComplaintRecipientTarget =
  | 'both'
  | 'distribution_director'
  | 'mediator';

export interface ViolationItem {
  id: number;
  caseCode: string;
  wilayaCode: string;
  wilayaName: string;
  commune: string;
  agencyName: string;
  utilityType: UtilityType | string;
  violationType: ViolationType | string;
  latitude: number;
  longitude: number;
  lastPaymentAmountDzd: number;
  daysSincePayment: number;
  receiptNumber: string;
  paymentChannel: string;
  estimatedLossDzd: number;
  spoiledGoodsNote: string;
  meterReference: string;
  citizenCategory: CitizenCategory | string;
  directiveContradiction: boolean;
  violatedDirectiveCode: string;
  evidencePhotoUrl: string;
  receiptPhotoUrl?: string | null;
  exifCaptured: boolean;
  exifDevice?: string | null;
  sha256Hash?: string | null;
  ntpLockedAt?: string | Date | null;
  aiClassification?: AiClassification | string | null;
  aiHazardSeverity?: AiHazardSeverity | string | null;
  aiConfidence?: number | null;
  aiTechnicalNotes?: string | null;
  ocrReferenceNumber?: string | null;
  ocrAmountDzd?: number | null;
  ocrPaymentDate?: string | null;
  status: ViolationStatus | string;
  lifecycleStatus: LifecycleStatus | string;
  complaintSentAt?: string | Date | null;
  resolvedAt?: string | Date | null;
  reportedAt: string | Date;
}

export interface SpatialCluster {
  clusterId: number;
  violationCount: number;
  totalLossDzd: number;
  recentPaymentCuts: number;
  centerLat: number;
  centerLng: number;
  wilayas: string;
}

export interface ClassActionCluster {
  clusterId: number;
  violationCount: number;
  totalLossDzd: number;
  recentPaymentCuts: number;
  centerLat: number;
  centerLng: number;
  wilayaName: string;
  communes: string;
  caseCodes: string[];
  isClassActionReady: boolean;
}

export interface AgencyAccountabilityItem {
  agencyName: string;
  wilayaName: string;
  totalCases: number;
  documentedCount: number;
  complaintSentCount: number;
  resolvedCount: number;
  contradictionCount: number;
  avgResolutionHours: number | null;
  complianceScore: number;
}

export interface WilayaPreset {
  code: string;
  nameAr: string;
  latitude: number;
  longitude: number;
  directorateTitle: string;
  defaultAgencyName: string;
}

export const ALGERIAN_WILAYAS: WilayaPreset[] = [
  {
    code: '43',
    nameAr: 'ميلة',
    latitude: 36.4503,
    longitude: 6.2644,
    directorateTitle: 'مديرية التوزيع للكهرباء والغاز لولاية ميلة',
    defaultAgencyName: 'سونلغاز — وكالة شلغوم العيد',
  },
  {
    code: '25',
    nameAr: 'قسنطينة',
    latitude: 36.365,
    longitude: 6.6147,
    directorateTitle: 'مديرية التوزيع للكهرباء والغاز لولاية قسنطينة',
    defaultAgencyName: 'سونلغاز — وكالة قسنطينة سيدي مبروك',
  },
  {
    code: '19',
    nameAr: 'سطيف',
    latitude: 36.1911,
    longitude: 5.4137,
    directorateTitle: 'مديرية التوزيع للكهرباء والغاز لولاية سطيف',
    defaultAgencyName: 'سونلغاز — وكالة سطيف العلمة',
  },
  {
    code: '16',
    nameAr: 'الجزائر العاصمة',
    latitude: 36.7538,
    longitude: 3.0588,
    directorateTitle: 'المديرية الجهوية لتوزيع الكهرباء والغاز بالجزائر العاصمة',
    defaultAgencyName: 'سونلغاز — وكالة باب الزوار',
  },
  {
    code: '31',
    nameAr: 'وهران',
    latitude: 35.6971,
    longitude: -0.6308,
    directorateTitle: 'مديرية التوزيع للكهرباء والغاز لولاية وهران',
    defaultAgencyName: 'سونلغاز — وكالة وهران الصديقية',
  },
  {
    code: '06',
    nameAr: 'بجاية',
    latitude: 36.7515,
    longitude: 5.0556,
    directorateTitle: 'مديرية التوزيع للكهرباء والغاز لولاية بجاية',
    defaultAgencyName: 'سونلغاز — وكالة بجاية المركز',
  },
  {
    code: '23',
    nameAr: 'عنابة',
    latitude: 36.9,
    longitude: 7.7667,
    directorateTitle: 'مديرية التوزيع للكهرباء والغاز لولاية عنابة',
    defaultAgencyName: 'سونلغاز — وكالة عنابة',
  },
  {
    code: '09',
    nameAr: 'البليدة',
    latitude: 36.4703,
    longitude: 2.8277,
    directorateTitle: 'مديرية التوزيع للكهرباء والغاز لولاية البليدة',
    defaultAgencyName: 'سونلغاز — وكالة البليدة',
  },
];

export interface MinisterialDirective {
  code: string;
  authority: string;
  title: string;
  summaryQuote: string;
}

export const MINISTERIAL_DIRECTIVES: Record<string, MinisterialDirective> = {
  'DIR-MEM-2024-118': {
    code: 'DIR-MEM-2024-118',
    authority: 'وزارة الطاقة والمناجم — المديرية العامة للكهرباء والغاز',
    title: 'التعليمة الوزارية رقم 118/و.ط.م/2024 المتعلقة بمنع القطع التعسفي للمشتركين',
    summaryQuote:
      'يُمنع منعاً باتاً قطع التزويد بالكهرباء أو الغاز بسبب تأخر فاتورة واحدة فقط أو عند إثبات دفع جزئي حديث خلال أجل يقل عن 15 يوماً، كما يُشترط توجيه إعذار كتابي قانوني قبل أي تدخل على علب التوزيع.',
  },
  'DIR-MRE-2024-042': {
    code: 'DIR-MRE-2024-042',
    authority: 'وزارة الري — الوكالة الوطنية للتسيير المدمج للموارد المائية',
    title: 'المذكرة التنظيمية رقم 042/و.ر/2024 لحماية التزويد المستمر بالمياه',
    summaryQuote:
      'يُحظر تعليق التزويد بالمياه الصالحة للشرب للمحلات التجارية والمرافق الحيوية عند وجود وصل دفع حديث أو تسوية جارية دون إشعار مسبق بمدة لا تقل عن 15 يوماً.',
  },
};

export interface AuditEvaluationInput {
  utilityType: UtilityType | string;
  violationType: ViolationType | string;
  daysSincePayment: number;
  lastPaymentAmountDzd: number;
}

export interface AuditEvaluationResult {
  directiveContradiction: boolean;
  violatedDirectiveCode: string;
  recentPaymentViolation: boolean;
  reasons: string[];
  severity: 'critical' | 'warning' | 'verified';
}

export function evaluateDirectiveContradiction(
  input: AuditEvaluationInput,
): AuditEvaluationResult {
  const recentPaymentViolation =
    Number.isFinite(input.daysSincePayment) &&
    input.daysSincePayment >= 0 &&
    input.daysSincePayment < 15 &&
    input.lastPaymentAmountDzd > 0;

  const reasons: string[] = [];

  if (recentPaymentViolation) {
    reasons.push(
      `قطع تم بعد ${input.daysSincePayment} يوماً فقط من تسديد مبلغ ${formatDzd(input.lastPaymentAmountDzd)} (أقل من سقف الـ 15 يوماً المحمي وزارياً).`,
    );
  }

  if (input.violationType === 'box_tampering') {
    reasons.push(
      'تخريب أو فتح علبة التوزيع الخارجية (الساتليت) وسحب القاطع دون محضر معاينة قانوني.',
    );
  } else if (input.violationType === 'unnotified_disconnection') {
    reasons.push('فصل الخدمة دون توجيه إعذار كتابي مسبق وفق الآجال التنظيمية.');
  } else if (input.violationType === 'arbitrary_cut') {
    reasons.push('قطع تعسفي للتموين رغم انتظام التسديد أو وجود نزاع حول فاتورة واحدة.');
  }

  const violatedDirectiveCode =
    input.utilityType === 'water' ? 'DIR-MRE-2024-042' : 'DIR-MEM-2024-118';

  const directiveContradiction =
    recentPaymentViolation ||
    input.violationType === 'box_tampering' ||
    input.violationType === 'unnotified_disconnection';

  const severity: AuditEvaluationResult['severity'] = recentPaymentViolation
    ? 'critical'
    : directiveContradiction
      ? 'warning'
      : 'verified';

  return {
    directiveContradiction,
    violatedDirectiveCode,
    recentPaymentViolation,
    reasons,
    severity,
  };
}

export interface DashboardMetrics {
  totalViolations: number;
  totalLossDzd: number;
  recentPaymentPercentage: number;
  recentPaymentCount: number;
  contradictionCount: number;
  resolvedCount: number;
}

export function computeDashboardMetrics(
  items: Pick<
    ViolationItem,
    'estimatedLossDzd' | 'daysSincePayment' | 'directiveContradiction' | 'lifecycleStatus'
  >[],
): DashboardMetrics {
  const totalViolations = items.length;
  if (totalViolations === 0) {
    return {
      totalViolations: 0,
      totalLossDzd: 0,
      recentPaymentPercentage: 0,
      recentPaymentCount: 0,
      contradictionCount: 0,
      resolvedCount: 0,
    };
  }

  let totalLossDzd = 0;
  let recentPaymentCount = 0;
  let contradictionCount = 0;
  let resolvedCount = 0;

  for (const item of items) {
    totalLossDzd += Number(item.estimatedLossDzd) || 0;
    if (item.daysSincePayment < 15) {
      recentPaymentCount += 1;
    }
    if (item.directiveContradiction) {
      contradictionCount += 1;
    }
    if (item.lifecycleStatus === 'RESOLVED') {
      resolvedCount += 1;
    }
  }

  const recentPaymentPercentage = Math.round(
    (recentPaymentCount / totalViolations) * 100,
  );

  return {
    totalViolations,
    totalLossDzd,
    recentPaymentPercentage,
    recentPaymentCount,
    contradictionCount,
    resolvedCount,
  };
}

export function computeAgencyComplianceScore(params: {
  totalCases: number;
  resolvedCount: number;
  contradictionCount: number;
  avgResolutionHours: number | null;
}): number {
  if (params.totalCases <= 0) return 100;
  const resolutionRate = params.resolvedCount / params.totalCases;
  const contradictionRate = params.contradictionCount / params.totalCases;
  const speedBonus =
    params.avgResolutionHours !== null && params.avgResolutionHours <= 24
      ? 12
      : params.avgResolutionHours !== null && params.avgResolutionHours <= 48
        ? 6
        : 0;

  const raw =
    55 +
    resolutionRate * 35 -
    contradictionRate * 38 +
    speedBonus;

  return Math.max(5, Math.min(100, Math.round(raw)));
}

export function formatDzd(amount: number): string {
  const safe = Math.round(Number(amount) || 0);
  return `${safe.toLocaleString('en-US')} دج`;
}

export function formatDaysArabic(days: number): string {
  const d = Math.max(0, Math.round(Number(days) || 0));
  if (d === 0) return 'اليوم';
  if (d === 1) return 'يوم واحد';
  if (d === 2) return 'يومان';
  if (d >= 3 && d <= 10) return `${d} أيام`;
  return `${d} يوماً`;
}

export function getUtilityLabelAr(utilityType: string): string {
  switch (utilityType) {
    case 'electricity':
      return 'الكهرباء';
    case 'gas':
      return 'الغاز الطبيعي';
    case 'water':
      return 'المياه الصالحة للشرب';
    default:
      return 'مرفق عمومي';
  }
}

export function getViolationTypeLabelAr(violationType: string): string {
  switch (violationType) {
    case 'arbitrary_cut':
      return 'قطع تعسفي رغم التسديد';
    case 'box_tampering':
      return 'قطع كابلات علبة التوزيع (الساتليت)';
    case 'unnotified_disconnection':
      return 'فصل مفاجئ دون إعذار مسبق';
    default:
      return 'تجاوز إداري';
  }
}

export function getAiClassificationLabelAr(code?: string | null): string {
  switch (code) {
    case 'CUT_AT_SATELLITE':
      return 'قطع كابل علبة الساتليت (CUT_AT_SATELLITE)';
    case 'EXPOSED_WIRES':
      return 'أسلاك مكشوفة وخطر تماس (EXPOSED_WIRES)';
    case 'METER_REMOVED':
      return 'نزع العداد أو القاطع الرئيسي (METER_REMOVED)';
    default:
      return 'تصنيف ميداني قيد التدقيق';
  }
}

export function getHazardSeverityLabelAr(severity?: string | null): string {
  switch (severity) {
    case 'CRITICAL':
      return 'خطورة حرجة (CRITICAL)';
    case 'HIGH':
      return 'خطورة مرتفعة (HIGH)';
    case 'MEDIUM':
      return 'خطورة متوسطة (MEDIUM)';
    case 'LOW':
      return 'خطورة منخفضة (LOW)';
    default:
      return 'غير محددة';
  }
}

export function getLifecycleLabelAr(lifecycleStatus?: string | null): string {
  switch (lifecycleStatus) {
    case 'RESOLVED':
      return 'تمت المعالجة وإعادة الربط';
    case 'COMPLAINT_SENT':
      return 'تم إرسال الشكوى الرسمية';
    case 'DOCUMENTED':
    default:
      return 'موثّقة جنائياً ورقمياً';
  }
}

export function getStatusLabelAr(status: string): string {
  switch (status) {
    case 'complaint_filed':
      return 'تم تحرير شكوى رسمية';
    case 'escalated_mediator':
      return 'مرفوعة لوسيط الجمهورية';
    case 'documented':
    default:
      return 'موثّقة جغرافياً';
  }
}

export function isValidAlgeriaCoords(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= 18.5 &&
    lat <= 37.6 &&
    lng >= -9.0 &&
    lng <= 12.5
  );
}

export interface ComplaintGenerationOptions {
  complainantName: string;
  recipientTarget: ComplaintRecipientTarget;
  dateFormatted?: string;
}

export function generateAdministrativeComplaint(
  violation: ViolationItem,
  options: ComplaintGenerationOptions,
): string {
  const directive =
    MINISTERIAL_DIRECTIVES[violation.violatedDirectiveCode] ??
    MINISTERIAL_DIRECTIVES['DIR-MEM-2024-118'];

  const wilayaPreset = ALGERIAN_WILAYAS.find(
    (w) => w.code === violation.wilayaCode || w.nameAr === violation.wilayaName,
  );
  const directorateName =
    wilayaPreset?.directorateTitle ??
    `مديرية التوزيع للكهرباء والغاز لولاية ${violation.wilayaName}`;

  const dateText =
    options.dateFormatted ??
    new Date().toLocaleDateString('ar-DZ', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

  const complainant = options.complainantName.trim() || 'المواطن / التاجر المتضرر';
  const utilityAr = getUtilityLabelAr(violation.utilityType);
  const violationAr = getViolationTypeLabelAr(violation.violationType);

  const shaStamp = violation.sha256Hash || 'قيد التوقيع الرقمي';
  const ntpText = violation.ntpLockedAt
    ? new Date(violation.ntpLockedAt).toISOString()
    : new Date(violation.reportedAt).toISOString();

  let recipientsBlock = '';
  if (options.recipientTarget === 'both') {
    recipientsBlock = `إلى السيد: المدير الجهوي لتوزيع الكهرباء والغاز (${directorateName})
نسخة موجهة إلى السيد: وسيط الجمهورية — المندوبية الولائية لولاية ${violation.wilayaName}`;
  } else if (options.recipientTarget === 'distribution_director') {
    recipientsBlock = `إلى السيد: المدير الجهوي لتوزيع الكهرباء والغاز (${directorateName})`;
  } else {
    recipientsBlock = `إلى السيد: وسيط الجمهورية — المندوبية الولائية لولاية ${violation.wilayaName}`;
  }

  return `الجمهورية الجزائرية الديمقراطية الشعبية
حرر بـ ${violation.commune}، ولاية ${violation.wilayaName} في: ${dateText}

رقم الملف التوثيقي: ${violation.caseCode}
الوكالة المحلية المعنية: ${violation.agencyName || directorateName}
مرجع العداد / نقطة التزويد: ${violation.meterReference}
البصمة الجنائية الرقمية (SHA-256): ${shaStamp}
الطابع الزمني الموثّق (NTP/UTC): ${ntpText}

${recipientsBlock}

الموضوع: عريضة تظلّم إداري وطلب إعادة الربط الفوري بسبب القطع التعسفي لمرفق ${utilityAr} في خرق صريح للتعليمة الوزارية (${directive.code}).

تحية طيبة وبعد،

أتقدم إلى سيادتكم بهذه الشكوى الرسمية الموثّقة بالأدلة الميدانية والإحداثيات الجغرافية، بصفتي (${complainant})، بشأن واقعة ${violationAr} المسجلة بتاريخ ${new Date(violation.reportedAt).toLocaleDateString('ar-DZ')} على مستوى بلدية ${violation.commune}، ولاية ${violation.wilayaName}، عند الإحداثيات الجغرافية الدقيقة:
- خط العرض (Latitude): ${violation.latitude.toFixed(6)}
- خط الطول (Longitude): ${violation.longitude.toFixed(6)}
- التوصيف الفني بالذكاء الاصطناعي: ${getAiClassificationLabelAr(violation.aiClassification)} — ${getHazardSeverityLabelAr(violation.aiHazardSeverity)}

أولاً — إثبات الوفاء المالي (تدقيق OCR وشرط الـ 15 يوماً):
تُثبت الوثائق المرفقة قيامي بتسديد آخر مستحقات الفاتورة بمبلغ قدره ${formatDzd(violation.lastPaymentAmountDzd)} بموجب وصل الدفع رقم (${violation.ocrReferenceNumber || violation.receiptNumber}) عبر (${violation.paymentChannel})، وذلك قبل (${formatDaysArabic(violation.daysSincePayment)}) فقط من تنفيذ عملية القطع دون أي إشعار أو إعذار قانوني مسبق.

ثانياً — التناقض مع التوجيهات الوزارية النافذة:
يشكل هذا التدخل الميداني مخالفة مباشرة لأحكام ${directive.title} الصادرة عن (${directive.authority})، والتي تنص حرفياً على:
«${directive.summaryQuote}»

ثالثاً — جرد الأضرار المادية والتجارية المترتبة:
تسبب هذا الانقطاع التعسفي في خسائر مادية جسيمة تُقدر مبدئياً بـ ${formatDzd(violation.estimatedLossDzd)}، والمتمثلة أساساً في: ${violation.spoiledGoodsNote}.

رابعاً — المطالب الإدارية والقانونية:
1. إصدار أمر استعجالي بإعادة ربط التزويد بمرفق ${utilityAr} وإصلاح علبة التوزيع فوراً دون تحميل المشترك أعباء إعادة التوصيل.
2. فتح تحقيق إداري لتحديد المسؤولية عن تنفيذ القطع رغم حداثة وصل الدفع (${formatDaysArabic(violation.daysSincePayment)}) وبالمخالفة الصريحة للتعليمة (${directive.code}).
3. اعتماد البصمة الرقمية (${shaStamp.slice(0, 16)}...) وصور المعاينة الجغرافية كقرينة إثبات غير قابلة للتعديل لحفظ حق المطالبة بالتعويض.

وتقبلوا منا، سيدي المحترم، فائق عبارات التقدير والاحترام.

إمضاء مقدم الشكوى: ${complainant}`;
}

export function generateClassActionPetition(
  cluster: ClassActionCluster,
  clusterViolations: ViolationItem[],
  options: { representativeName: string; dateFormatted?: string },
): string {
  const dateText =
    options.dateFormatted ??
    new Date().toLocaleDateString('ar-DZ', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

  const rep =
    options.representativeName.trim() || 'ممثل التجار والمواطنين المتضررين';
  const directive = MINISTERIAL_DIRECTIVES['DIR-MEM-2024-118'];

  const caseLines = clusterViolations
    .map(
      (v, idx) =>
        `${idx + 1}. ملف (${v.caseCode}) — ${v.commune} | الوصل: ${v.receiptNumber} (قبل ${formatDaysArabic(v.daysSincePayment)}) | الخسارة: ${formatDzd(v.estimatedLossDzd)} | SHA-256: ${(v.sha256Hash || 'موثّق').slice(0, 16)}...`,
    )
    .join('\n');

  return `الجمهورية الجزائرية الديمقراطية الشعبية
ملف تصعيد جماعي موحّد (رصد PostGIS — نطاق 1 كم / 72 ساعة)
حرر بولاية ${cluster.wilayaName} في: ${dateText}

إلى السيد: والي ولاية ${cluster.wilayaName}
إلى السيد: وسيط الجمهورية — المندوبية الولائية لولاية ${cluster.wilayaName}
إلى السادة: الجمعية الوطنية لحماية وإرشاد المستهلك ومحيطه (APOCE)

الموضوع: عريضة جماعية مستعجلة حول موجة قطع تعسفي متزامنة في نطاق جغرافي واحد (${cluster.communes}) في خرق جماعي للتعليمة الوزارية (${directive.code}).

تحية طيبة وبعد،

سجل نظام الرصد المكاني (PostGIS) بؤرة انتهاكات حادة تضم (${cluster.violationCount}) حالات قطع تعسفي متقاربة مكانياً ضمن دائرة نصف قطرها 1 كيلومتر خلال أقل من 72 ساعة، حول المركز الجغرافي:
- خط العرض المركزي: ${cluster.centerLat.toFixed(6)}
- خط الطول المركزي: ${cluster.centerLng.toFixed(6)}
- المناطق المتضررة: ${cluster.communes}
- إجمالي الخسائر التجارية والغذائية المصرح بها: ${formatDzd(cluster.totalLossDzd)}
- عدد حالات القطع رغم التسديد الحديث (< 15 يوماً): ${cluster.recentPaymentCuts} من أصل ${cluster.violationCount} حالات.

أولاً — جدول الملفات الموثقة جنائياً ضمن هذا التجمع المكاني:
${caseLines || cluster.caseCodes.join(' · ')}

ثانياً — التكييف القانوني والتنظيمي:
إن تزامن عمليات القطع في حي واحد وبأسلوب متكرر رغم حيازة المشتركين لوصول دفع حديثة يشكل إخلالاً جسيماً بالخدمة العمومية ومخالفة صريحة للتعليمة الوزارية (${directive.code}):
«${directive.summaryQuote}»

ثالثاً — المطالب الجماعية المستعجلة:
1. تدخل السيد الوالي لإلزام الوكالة المحلية المعنية بإعادة التزويد الفوري لجميع المتضررين المدرجين في هذا الملف.
2. إيفاد لجنة تفتيش ولائية مشتركة مع مصالح وسيط الجمهورية للتحقيق في ممارسات القطع دون إعذار قانوني.
3. إشراك جمعيات حماية المستهلك في جرد الأضرار التموينية وحماية السلسلة التجارية والمبردات.

عن المتضررين: ${rep}`;
}
