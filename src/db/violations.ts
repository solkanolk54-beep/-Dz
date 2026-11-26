import crypto from 'node:crypto';
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import {
  computeAgencyComplianceScore,
  evaluateDirectiveContradiction,
  isValidAlgeriaCoords,
  type AgencyAccountabilityItem,
  type ClassActionCluster,
  type LifecycleStatus,
  type SpatialCluster,
  type ViolationItem,
} from '../utils/auditRules.ts';
import { db, pool } from './index.ts';
import { complaints, violations, type ViolationRecord } from './schema.ts';

function serializeViolation(row: ViolationRecord): ViolationItem {
  return {
    ...row,
    reportedAt: row.reportedAt.toISOString(),
    ntpLockedAt: row.ntpLockedAt ? row.ntpLockedAt.toISOString() : null,
    complaintSentAt: row.complaintSentAt
      ? row.complaintSentAt.toISOString()
      : null,
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
  };
}

export interface ListViolationsFilter {
  wilayaCode?: string;
  utilityType?: string;
  onlyContradictions?: boolean;
  search?: string;
}

export async function listPublicViolations(
  filter: ListViolationsFilter = {},
): Promise<ViolationItem[]> {
  try {
    const conditions = [];

    if (filter.wilayaCode && filter.wilayaCode !== 'all') {
      conditions.push(eq(violations.wilayaCode, filter.wilayaCode));
    }
    if (filter.utilityType && filter.utilityType !== 'all') {
      conditions.push(eq(violations.utilityType, filter.utilityType));
    }
    if (filter.onlyContradictions) {
      conditions.push(eq(violations.directiveContradiction, true));
    }
    if (filter.search && filter.search.trim().length > 0) {
      const pattern = `%${filter.search.trim()}%`;
      conditions.push(
        or(
          ilike(violations.caseCode, pattern),
          ilike(violations.commune, pattern),
          ilike(violations.wilayaName, pattern),
          ilike(violations.receiptNumber, pattern),
          ilike(violations.agencyName, pattern),
        ),
      );
    }

    const rows =
      conditions.length > 0
        ? await db
            .select()
            .from(violations)
            .where(and(...conditions))
            .orderBy(desc(violations.reportedAt))
            .limit(200)
        : await db
            .select()
            .from(violations)
            .orderBy(desc(violations.reportedAt))
            .limit(200);

    return rows.map(serializeViolation);
  } catch (error) {
    console.error('Database query failed in listPublicViolations:', error);
    throw new Error('تعذر تحميل سجل الانتهاكات من قاعدة البيانات.', {
      cause: error,
    });
  }
}

export async function getPostGisViolationClusters(
  epsMeters = 45000,
): Promise<SpatialCluster[]> {
  try {
    const safeEps = Math.max(500, Math.min(200000, Math.round(epsMeters)));
    const result = await pool.query<{
      cluster_id: number;
      violation_count: number;
      total_loss_dzd: string;
      recent_payment_cuts: number;
      center_lat: number;
      center_lng: number;
      wilayas: string;
    }>(
      `
      SELECT
        COALESCE(cid, -1) AS cluster_id,
        COUNT(*)::int AS violation_count,
        COALESCE(SUM(estimated_loss_dzd), 0)::bigint AS total_loss_dzd,
        SUM(CASE WHEN days_since_payment < 15 THEN 1 ELSE 0 END)::int AS recent_payment_cuts,
        AVG(latitude) AS center_lat,
        AVG(longitude) AS center_lng,
        STRING_AGG(DISTINCT wilaya_name, ' · ') AS wilayas
      FROM (
        SELECT
          *,
          ST_ClusterDBSCAN(
            ST_Transform(ST_SetSRID(ST_MakePoint(longitude, latitude), 4326), 3857),
            eps := $1,
            minpoints := 1
          ) OVER () AS cid
        FROM violations
      ) clustered
      GROUP BY cid
      ORDER BY violation_count DESC
      `,
      [safeEps],
    );

    return result.rows.map((r) => ({
      clusterId: Number(r.cluster_id),
      violationCount: Number(r.violation_count),
      totalLossDzd: Number(r.total_loss_dzd),
      recentPaymentCuts: Number(r.recent_payment_cuts),
      centerLat: Number(r.center_lat),
      centerLng: Number(r.center_lng),
      wilayas: r.wilayas,
    }));
  } catch (error) {
    console.error('PostGIS clustering query failed:', error);
    throw new Error('تعذر حساب التجمعات المكانية عبر PostGIS.', {
      cause: error,
    });
  }
}

export async function getPostGisClassActionClusters(): Promise<
  ClassActionCluster[]
> {
  try {
    const result = await pool.query<{
      cluster_id: number;
      violation_count: number;
      total_loss_dzd: string;
      recent_payment_cuts: number;
      center_lat: number;
      center_lng: number;
      wilaya_name: string;
      communes: string;
      case_codes: string[];
    }>(
      `
      SELECT
        cid AS cluster_id,
        COUNT(*)::int AS violation_count,
        COALESCE(SUM(estimated_loss_dzd), 0)::bigint AS total_loss_dzd,
        SUM(CASE WHEN days_since_payment < 15 THEN 1 ELSE 0 END)::int AS recent_payment_cuts,
        AVG(latitude) AS center_lat,
        AVG(longitude) AS center_lng,
        MAX(wilaya_name) AS wilaya_name,
        STRING_AGG(DISTINCT commune, ' · ') AS communes,
        ARRAY_AGG(case_code ORDER BY reported_at DESC) AS case_codes
      FROM (
        SELECT
          *,
          ST_ClusterDBSCAN(
            ST_Transform(ST_SetSRID(ST_MakePoint(longitude, latitude), 4326), 3857),
            eps := 1000,
            minpoints := 3
          ) OVER () AS cid
        FROM violations
        WHERE reported_at >= NOW() - INTERVAL '72 hours'
      ) clustered
      WHERE cid IS NOT NULL
      GROUP BY cid
      ORDER BY violation_count DESC
      `,
    );

    return result.rows.map((r) => {
      const count = Number(r.violation_count);
      return {
        clusterId: Number(r.cluster_id),
        violationCount: count,
        totalLossDzd: Number(r.total_loss_dzd),
        recentPaymentCuts: Number(r.recent_payment_cuts),
        centerLat: Number(r.center_lat),
        centerLng: Number(r.center_lng),
        wilayaName: r.wilaya_name,
        communes: r.communes,
        caseCodes: Array.isArray(r.case_codes) ? r.case_codes : [],
        isClassActionReady: count >= 5,
      };
    });
  } catch (error) {
    console.error('PostGIS 1km/72h class-action query failed:', error);
    throw new Error('تعذر تحليل البؤر الجماعية عبر PostGIS.', {
      cause: error,
    });
  }
}

export async function getAgencyAccountabilityLeaderboard(): Promise<
  AgencyAccountabilityItem[]
> {
  try {
    const result = await pool.query<{
      agency_name: string;
      wilaya_name: string;
      total_cases: number;
      documented_count: number;
      complaint_sent_count: number;
      resolved_count: number;
      contradiction_count: number;
      avg_resolution_hours: number | null;
    }>(
      `
      SELECT
        agency_name,
        MAX(wilaya_name) AS wilaya_name,
        COUNT(*)::int AS total_cases,
        SUM(CASE WHEN lifecycle_status = 'DOCUMENTED' THEN 1 ELSE 0 END)::int AS documented_count,
        SUM(CASE WHEN lifecycle_status = 'COMPLAINT_SENT' THEN 1 ELSE 0 END)::int AS complaint_sent_count,
        SUM(CASE WHEN lifecycle_status = 'RESOLVED' THEN 1 ELSE 0 END)::int AS resolved_count,
        SUM(CASE WHEN directive_contradiction = true THEN 1 ELSE 0 END)::int AS contradiction_count,
        AVG(
          CASE
            WHEN resolved_at IS NOT NULL
            THEN GREATEST(1, EXTRACT(EPOCH FROM (resolved_at - reported_at)) / 3600.0)
            ELSE NULL
          END
        ) AS avg_resolution_hours
      FROM violations
      GROUP BY agency_name
      ORDER BY total_cases DESC, agency_name ASC
      `,
    );

    return result.rows.map((r) => {
      const totalCases = Number(r.total_cases);
      const resolvedCount = Number(r.resolved_count);
      const contradictionCount = Number(r.contradiction_count);
      const avgResolutionHours =
        r.avg_resolution_hours !== null
          ? Math.round(Number(r.avg_resolution_hours) * 10) / 10
          : null;

      return {
        agencyName: r.agency_name,
        wilayaName: r.wilaya_name,
        totalCases,
        documentedCount: Number(r.documented_count),
        complaintSentCount: Number(r.complaint_sent_count),
        resolvedCount,
        contradictionCount,
        avgResolutionHours,
        complianceScore: computeAgencyComplianceScore({
          totalCases,
          resolvedCount,
          contradictionCount,
          avgResolutionHours,
        }),
      };
    });
  } catch (error) {
    console.error('Agency leaderboard query failed:', error);
    throw new Error('تعذر حساب ترتيب المساءلة للوكالات.', { cause: error });
  }
}

export interface CreateViolationPayload {
  userId: number;
  wilayaCode: string;
  wilayaName: string;
  commune: string;
  agencyName: string;
  utilityType: string;
  violationType: string;
  latitude: number;
  longitude: number;
  lastPaymentAmountDzd: number;
  daysSincePayment: number;
  receiptNumber: string;
  paymentChannel: string;
  estimatedLossDzd: number;
  spoiledGoodsNote: string;
  meterReference: string;
  citizenCategory: string;
  evidencePhotoUrl: string;
  receiptPhotoUrl?: string | null;
  exifCaptured: boolean;
  exifDevice?: string | null;
  sha256Hash?: string | null;
  ntpLockedAt?: string | null;
  aiClassification?: string | null;
  aiHazardSeverity?: string | null;
  aiConfidence?: number | null;
  aiTechnicalNotes?: string | null;
  ocrReferenceNumber?: string | null;
  ocrAmountDzd?: number | null;
  ocrPaymentDate?: string | null;
}

export async function createViolationRecord(
  payload: CreateViolationPayload,
): Promise<ViolationItem> {
  if (!isValidAlgeriaCoords(payload.latitude, payload.longitude)) {
    throw new Error('الإحداثيات الجغرافية خارج النطاق الجغرافي للجزائر.');
  }

  const audit = evaluateDirectiveContradiction({
    utilityType: payload.utilityType,
    violationType: payload.violationType,
    daysSincePayment: payload.daysSincePayment,
    lastPaymentAmountDzd: payload.lastPaymentAmountDzd,
  });

  const randomSuffix = String(Math.floor(100 + Math.random() * 900));
  const countRes = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(violations);
  const nextSeq = String((countRes[0]?.count ?? 0) + 1).padStart(3, '0');
  const caseCode = `WDZ-${payload.wilayaCode}-2026-${nextSeq}-${randomSuffix}`;

  const ntpDate = payload.ntpLockedAt
    ? new Date(payload.ntpLockedAt)
    : new Date();
  const safeNtpDate = Number.isNaN(ntpDate.getTime()) ? new Date() : ntpDate;

  const computedHash =
    payload.sha256Hash && /^[a-f0-9]{64}$/i.test(payload.sha256Hash)
      ? payload.sha256Hash.toLowerCase()
      : crypto
          .createHash('sha256')
          .update(
            `${caseCode}|${payload.latitude.toFixed(6)}|${payload.longitude.toFixed(6)}|${payload.receiptNumber}|${safeNtpDate.toISOString()}`,
          )
          .digest('hex');

  try {
    const inserted = await db
      .insert(violations)
      .values({
        caseCode,
        userId: payload.userId,
        wilayaCode: payload.wilayaCode,
        wilayaName: payload.wilayaName,
        commune: payload.commune,
        agencyName: payload.agencyName,
        utilityType: payload.utilityType,
        violationType: payload.violationType,
        latitude: payload.latitude,
        longitude: payload.longitude,
        lastPaymentAmountDzd: payload.lastPaymentAmountDzd,
        daysSincePayment: payload.daysSincePayment,
        receiptNumber: payload.receiptNumber,
        paymentChannel: payload.paymentChannel,
        estimatedLossDzd: payload.estimatedLossDzd,
        spoiledGoodsNote: payload.spoiledGoodsNote,
        meterReference: payload.meterReference,
        citizenCategory: payload.citizenCategory,
        directiveContradiction: audit.directiveContradiction,
        violatedDirectiveCode: audit.violatedDirectiveCode,
        evidencePhotoUrl: payload.evidencePhotoUrl,
        receiptPhotoUrl: payload.receiptPhotoUrl ?? null,
        exifCaptured: payload.exifCaptured,
        exifDevice: payload.exifDevice ?? null,
        sha256Hash: computedHash,
        ntpLockedAt: safeNtpDate,
        aiClassification: payload.aiClassification ?? null,
        aiHazardSeverity: payload.aiHazardSeverity ?? null,
        aiConfidence: payload.aiConfidence ?? null,
        aiTechnicalNotes: payload.aiTechnicalNotes ?? null,
        ocrReferenceNumber: payload.ocrReferenceNumber ?? null,
        ocrAmountDzd: payload.ocrAmountDzd ?? null,
        ocrPaymentDate: payload.ocrPaymentDate ?? null,
        status: 'documented',
        lifecycleStatus: 'DOCUMENTED',
      })
      .returning();

    return serializeViolation(inserted[0]);
  } catch (error) {
    console.error('Database insert failed in createViolationRecord:', error);
    throw new Error('تعذر حفظ ملف المخالفة في قاعدة البيانات.', {
      cause: error,
    });
  }
}

export async function listUserViolations(
  userId: number,
): Promise<ViolationItem[]> {
  try {
    const rows = await db
      .select()
      .from(violations)
      .where(eq(violations.userId, userId))
      .orderBy(desc(violations.reportedAt));

    return rows.map(serializeViolation);
  } catch (error) {
    console.error('Failed to query user violations:', error);
    throw new Error('تعذر جلب تقارير المستخدم.', { cause: error });
  }
}

export async function updateViolationLifecycle(
  violationId: number,
  nextLifecycle: LifecycleStatus,
): Promise<ViolationItem | null> {
  try {
    const now = new Date();
    const statusText =
      nextLifecycle === 'RESOLVED'
        ? 'escalated_mediator'
        : nextLifecycle === 'COMPLAINT_SENT'
          ? 'complaint_filed'
          : 'documented';

    const [updated] = await db
      .update(violations)
      .set({
        lifecycleStatus: nextLifecycle,
        status: statusText,
        ...(nextLifecycle === 'COMPLAINT_SENT' ? { complaintSentAt: now } : {}),
        ...(nextLifecycle === 'RESOLVED' ? { resolvedAt: now } : {}),
      })
      .where(eq(violations.id, violationId))
      .returning();

    return updated ? serializeViolation(updated) : null;
  } catch (error) {
    console.error('Failed to update violation lifecycle:', error);
    throw new Error('تعذر تحديث مسار معالجة الملف.', { cause: error });
  }
}

export async function saveComplaintRecord(params: {
  violationId: number;
  userId: number;
  complainantName: string;
  recipientTarget: 'both' | 'distribution_director' | 'mediator';
  letterText: string;
}) {
  try {
    const [inserted] = await db
      .insert(complaints)
      .values({
        violationId: params.violationId,
        userId: params.userId,
        complainantName: params.complainantName,
        recipientTarget: params.recipientTarget,
        letterText: params.letterText,
      })
      .returning();

    const nextStatus =
      params.recipientTarget === 'mediator' || params.recipientTarget === 'both'
        ? 'escalated_mediator'
        : 'complaint_filed';

    await db
      .update(violations)
      .set({
        status: nextStatus,
        lifecycleStatus: 'COMPLAINT_SENT',
        complaintSentAt: new Date(),
      })
      .where(eq(violations.id, params.violationId));

    return inserted;
  } catch (error) {
    console.error('Failed to save administrative complaint:', error);
    throw new Error('تعذر أرشفة الشكوى الإدارية.', { cause: error });
  }
}
