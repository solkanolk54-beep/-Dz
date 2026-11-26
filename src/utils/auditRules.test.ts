import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAgencyComplianceScore,
  computeDashboardMetrics,
  evaluateDirectiveContradiction,
  formatDaysArabic,
  formatDzd,
  generateAdministrativeComplaint,
  generateClassActionPetition,
  getAiClassificationLabelAr,
  getLifecycleLabelAr,
  isValidAlgeriaCoords,
  type ClassActionCluster,
  type ViolationItem,
} from './auditRules';

test('evaluateDirectiveContradiction flags cuts under 15 days after payment as critical contradiction', () => {
  const result = evaluateDirectiveContradiction({
    utilityType: 'electricity',
    violationType: 'arbitrary_cut',
    daysSincePayment: 6,
    lastPaymentAmountDzd: 18400,
  });

  assert.equal(result.directiveContradiction, true);
  assert.equal(result.recentPaymentViolation, true);
  assert.equal(result.violatedDirectiveCode, 'DIR-MEM-2024-118');
  assert.equal(result.severity, 'critical');
  assert.ok(result.reasons.some((r) => r.includes('6 يوماً')));
});

test('computeDashboardMetrics aggregates losses, recent payment %, and resolved count', () => {
  const metrics = computeDashboardMetrics([
    { estimatedLossDzd: 100000, daysSincePayment: 5, directiveContradiction: true, lifecycleStatus: 'DOCUMENTED' },
    { estimatedLossDzd: 50000, daysSincePayment: 12, directiveContradiction: true, lifecycleStatus: 'COMPLAINT_SENT' },
    { estimatedLossDzd: 25000, daysSincePayment: 22, directiveContradiction: false, lifecycleStatus: 'RESOLVED' },
    { estimatedLossDzd: 25000, daysSincePayment: 20, directiveContradiction: true, lifecycleStatus: 'RESOLVED' },
  ]);

  assert.equal(metrics.totalViolations, 4);
  assert.equal(metrics.totalLossDzd, 200000);
  assert.equal(metrics.recentPaymentCount, 2);
  assert.equal(metrics.recentPaymentPercentage, 50);
  assert.equal(metrics.contradictionCount, 3);
  assert.equal(metrics.resolvedCount, 2);
});

test('computeAgencyComplianceScore rewards resolution speed and penalizes unresolved contradictions', () => {
  const poorAgency = computeAgencyComplianceScore({
    totalCases: 5,
    resolvedCount: 0,
    contradictionCount: 5,
    avgResolutionHours: null,
  });
  const responsiveAgency = computeAgencyComplianceScore({
    totalCases: 4,
    resolvedCount: 4,
    contradictionCount: 1,
    avgResolutionHours: 18,
  });

  assert.ok(responsiveAgency > poorAgency);
  assert.ok(poorAgency < 30);
  assert.ok(responsiveAgency >= 85);
});

test('formatDaysArabic uses proper Arabic pluralization rules', () => {
  assert.equal(formatDaysArabic(1), 'يوم واحد');
  assert.equal(formatDaysArabic(2), 'يومان');
  assert.equal(formatDaysArabic(6), '6 أيام');
  assert.equal(formatDaysArabic(14), '14 يوماً');
});

test('isValidAlgeriaCoords accepts Algerian cities and rejects out-of-bounds points', () => {
  assert.equal(isValidAlgeriaCoords(36.4503, 6.2644), true);
  assert.equal(isValidAlgeriaCoords(35.6971, -0.6308), true);
  assert.equal(isValidAlgeriaCoords(48.8566, 2.3522), false);
});

test('generateAdministrativeComplaint embeds SHA-256 hash, NTP timestamp, and AI classification', () => {
  const sample: ViolationItem = {
    id: 1,
    caseCode: 'WDZ-43-2026-001',
    wilayaCode: '43',
    wilayaName: 'ميلة',
    commune: 'شلغوم العيد',
    agencyName: 'سونلغاز — وكالة شلغوم العيد',
    utilityType: 'electricity',
    violationType: 'arbitrary_cut',
    latitude: 36.4182,
    longitude: 6.0821,
    lastPaymentAmountDzd: 18400,
    daysSincePayment: 6,
    receiptNumber: 'CCP-4309-88412',
    paymentChannel: 'بريد الجزائر / BaridiMob',
    estimatedLossDzd: 142000,
    spoiledGoodsNote: 'تلف منتجات الألبان والمبردات',
    meterReference: 'MTR-43-774120',
    citizenCategory: 'merchant',
    directiveContradiction: true,
    violatedDirectiveCode: 'DIR-MEM-2024-118',
    evidencePhotoUrl: '/src/assets/images/evidence_box_mila.jpg',
    exifCaptured: true,
    sha256Hash: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
    ntpLockedAt: '2026-11-21T10:00:00.000Z',
    aiClassification: 'CUT_AT_SATELLITE',
    aiHazardSeverity: 'CRITICAL',
    status: 'documented',
    lifecycleStatus: 'DOCUMENTED',
    reportedAt: '2026-11-21T10:00:00.000Z',
  };

  const letter = generateAdministrativeComplaint(sample, {
    complainantName: 'مؤسسة البركة للتغذية',
    recipientTarget: 'both',
    dateFormatted: '21 نوفمبر 2026',
  });

  assert.ok(letter.includes('WDZ-43-2026-001'));
  assert.ok(letter.includes('9f86d081884c7d65'));
  assert.ok(letter.includes('2026-11-21T10:00:00.000Z'));
  assert.ok(letter.includes('CUT_AT_SATELLITE'));
  assert.ok(letter.includes(formatDzd(142000)));
  assert.ok(letter.includes('وسيط الجمهورية'));
  assert.equal(getAiClassificationLabelAr('CUT_AT_SATELLITE').includes('الساتليت'), true);
  assert.equal(getLifecycleLabelAr('RESOLVED'), 'تمت المعالجة وإعادة الربط');
});

test('generateClassActionPetition addresses Wali, Mediator of the Republic, and Consumer Protection Associations', () => {
  const cluster: ClassActionCluster = {
    clusterId: 0,
    violationCount: 5,
    totalLossDzd: 628000,
    recentPaymentCuts: 5,
    centerLat: 36.41862,
    centerLng: 6.08242,
    wilayaName: 'ميلة',
    communes: 'شلغوم العيد · حي النصر',
    caseCodes: ['WDZ-43-2026-001', 'WDZ-43-2026-011'],
    isClassActionReady: true,
  };

  const petition = generateClassActionPetition(cluster, [], {
    representativeName: 'تنسيقية تجار شلغوم العيد',
    dateFormatted: '21 نوفمبر 2026',
  });

  assert.ok(petition.includes('والي ولاية ميلة'));
  assert.ok(petition.includes('وسيط الجمهورية'));
  assert.ok(petition.includes('حماية وإرشاد المستهلك'));
  assert.ok(petition.includes('628,000 دج'));
  assert.ok(petition.includes('DIR-MEM-2024-118'));
});
