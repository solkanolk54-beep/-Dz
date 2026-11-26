import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { getOrCreateUser } from './src/db/users.ts';
import {
  createViolationRecord,
  getAgencyAccountabilityLeaderboard,
  getPostGisClassActionClusters,
  getPostGisViolationClusters,
  listPublicViolations,
  listUserViolations,
  saveComplaintRecord,
  updateViolationLifecycle,
} from './src/db/violations.ts';
import {
  analyzeUtilityEvidenceImage,
  ocrUtilityReceiptImage,
  type ReceiptOcrResult,
  type VisionAnalysisResult,
} from './src/lib/geminiVision.ts';
import { readEvidenceObject, storeEvidenceObject } from './src/lib/storage.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  ALGERIAN_WILAYAS,
  computeDashboardMetrics,
  isValidAlgeriaCoords,
  type LifecycleStatus,
} from './src/utils/auditRules.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const VALID_UTILITIES = new Set(['electricity', 'gas', 'water']);
const VALID_VIOLATIONS = new Set([
  'arbitrary_cut',
  'box_tampering',
  'unnotified_disconnection',
]);
const VALID_CATEGORIES = new Set(['merchant', 'household', 'clinic_pharmacy']);
const VALID_RECIPIENTS = new Set(['both', 'distribution_director', 'mediator']);
const VALID_LIFECYCLES = new Set<LifecycleStatus>([
  'DOCUMENTED',
  'COMPLAINT_SENT',
  'RESOLVED',
]);

interface AsyncAiJob {
  jobId: string;
  kind: 'vision' | 'ocr';
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  createdAtIso: string;
  result?: VisionAnalysisResult | ReceiptOcrResult;
  error?: string;
}

const aiJobStore = new Map<string, AsyncAiJob>();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIME.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('يرجى رفع صورة صالحة بصيغة JPG أو PNG أو WebP فقط.'));
    }
  },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'wathiq-dz-v2' });
  });

  // Authoritative Server NTP/UTC timestamp lock for Forensic Evidence Engine
  app.get('/api/forensic/time', (_req, res) => {
    const now = new Date();
    res.json({
      ntpServerIso: now.toISOString(),
      epochMs: now.getTime(),
      source: 'NTP-UTC-SERVER-LOCK',
    });
  });

  app.get('/api/public/violations', async (req, res) => {
    try {
      const wilayaCode =
        typeof req.query.wilayaCode === 'string' ? req.query.wilayaCode : 'all';
      const utilityType =
        typeof req.query.utilityType === 'string' ? req.query.utilityType : 'all';
      const onlyContradictions = req.query.onlyContradictions === 'true';
      const search =
        typeof req.query.search === 'string' ? req.query.search : '';

      const [items, clusters, classActionClusters, agencyLeaderboard] =
        await Promise.all([
          listPublicViolations({
            wilayaCode,
            utilityType,
            onlyContradictions,
            search,
          }),
          getPostGisViolationClusters(45000),
          getPostGisClassActionClusters(),
          getAgencyAccountabilityLeaderboard(),
        ]);

      const metrics = computeDashboardMetrics(items);
      res.json({
        violations: items,
        clusters,
        classActionClusters,
        agencyLeaderboard,
        metrics,
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'تعذر جلب البيانات المكانية حالياً.';
      res.status(500).json({ error: message });
    }
  });

  // AI Vision Endpoint (Classifies CUT_AT_SATELLITE / EXPOSED_WIRES / METER_REMOVED + Hazard Severity)
  app.post(
    '/api/ai/analyze-evidence',
    upload.single('file'),
    async (req, res) => {
      try {
        if (!req.file) {
          return res.status(400).json({ error: 'يرجى إرفاق صورة علبة التوزيع للتحليل.' });
        }

        const analysis = await analyzeUtilityEvidenceImage(
          req.file.buffer,
          req.file.mimetype,
        );
        res.json({ analysis });
      } catch (error: unknown) {
        const message =
          error instanceof Error
            ? error.message
            : 'تعذر تحليل الصورة عبر نموذج الرؤية الحاسوبية.';
        res.status(502).json({ error: message });
      }
    },
  );

  // Bilingual Arabic/French OCR Endpoint (Parses رقم المرجع، المبلغ، تاريخ الدفع + 15-day rule)
  app.post('/api/ai/ocr-receipt', upload.single('file'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'يرجى إرفاق صورة وصل الدفع للقراءة الآلية.' });
      }

      const ocr = await ocrUtilityReceiptImage(
        req.file.buffer,
        req.file.mimetype,
      );
      res.json({ ocr });
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'تعذر استخراج بيانات وصل الدفع عبر OCR.';
      res.status(502).json({ error: message });
    }
  });

  // Async Background AI/OCR Worker Queue (non-blocking job dispatch + polling)
  app.post('/api/ai/jobs', upload.single('file'), (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'لم يتم إرفاق ملف صورة للمعالجة.' });
    }

    const kind = req.body?.kind === 'ocr' ? 'ocr' : 'vision';
    const jobId = `job_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const job: AsyncAiJob = {
      jobId,
      kind,
      status: 'PENDING',
      createdAtIso: new Date().toISOString(),
    };
    aiJobStore.set(jobId, job);

    const fileBuffer = req.file.buffer;
    const mimeType = req.file.mimetype;

    setImmediate(async () => {
      job.status = 'PROCESSING';
      try {
        job.result =
          kind === 'ocr'
            ? await ocrUtilityReceiptImage(fileBuffer, mimeType)
            : await analyzeUtilityEvidenceImage(fileBuffer, mimeType);
        job.status = 'COMPLETED';
      } catch (err: unknown) {
        job.status = 'FAILED';
        job.error =
          err instanceof Error ? err.message : 'فشلت مهمة المعالجة الخلفية.';
      }
    });

    res.status(202).json({ jobId, status: job.status });
  });

  app.get('/api/ai/jobs/:jobId', (req, res) => {
    const job = aiJobStore.get(req.params.jobId);
    if (!job) {
      return res.status(404).json({ error: 'المهمة غير موجودة.' });
    }
    res.json(job);
  });

  app.get('/api/storage/objects/:key', async (req, res) => {
    const key = req.params.key;
    const obj = await readEvidenceObject(key);
    if (!obj) {
      return res.status(404).json({ error: 'الملف غير موجود.' });
    }
    res.setHeader('Content-Type', obj.contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(obj.buffer);
  });

  app.post(
    '/api/storage/upload',
    requireAuth,
    upload.single('file'),
    async (req: AuthRequest, res) => {
      try {
        if (!req.file) {
          return res.status(400).json({ error: 'لم يتم إرفاق أي ملف صورة.' });
        }

        const kind = req.body?.kind === 'receipt' ? 'receipt' : 'box';
        const stored = await storeEvidenceObject({
          buffer: req.file.buffer,
          mimeType: req.file.mimetype,
          prefix: kind,
        });

        res.status(201).json(stored);
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'فشل رفع الصورة إلى المخزن.';
        res.status(400).json({ error: message });
      }
    },
  );

  app.post('/api/violations', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      const email = req.user?.email || 'citizen@wathiq.dz';
      if (!uid) {
        return res.status(401).json({ error: 'هوية المستخدم غير موثقة.' });
      }

      const body = req.body ?? {};
      const wilayaCode = String(body.wilayaCode ?? '').trim();
      const wilayaPreset = ALGERIAN_WILAYAS.find((w) => w.code === wilayaCode);
      const wilayaName =
        typeof body.wilayaName === 'string' && body.wilayaName.trim()
          ? body.wilayaName.trim()
          : wilayaPreset?.nameAr || '';

      const commune = String(body.commune ?? '').trim();
      const agencyName =
        typeof body.agencyName === 'string' && body.agencyName.trim()
          ? body.agencyName.trim().slice(0, 120)
          : wilayaPreset?.defaultAgencyName || `مديرية التوزيع — ${wilayaName}`;
      const utilityType = String(body.utilityType ?? '').trim();
      const violationType = String(body.violationType ?? '').trim();
      const citizenCategory = String(body.citizenCategory ?? 'merchant').trim();
      const latitude = Number(body.latitude);
      const longitude = Number(body.longitude);
      const lastPaymentAmountDzd = Number(body.lastPaymentAmountDzd);
      const daysSincePayment = Number(body.daysSincePayment);
      const estimatedLossDzd = Number(body.estimatedLossDzd);
      const receiptNumber = String(body.receiptNumber ?? '').trim();
      const paymentChannel = String(body.paymentChannel ?? '').trim();
      const spoiledGoodsNote = String(body.spoiledGoodsNote ?? '').trim();
      const meterReference = String(body.meterReference ?? '').trim();
      const evidencePhotoUrl = String(body.evidencePhotoUrl ?? '').trim();
      const receiptPhotoUrl =
        typeof body.receiptPhotoUrl === 'string' && body.receiptPhotoUrl.trim()
          ? body.receiptPhotoUrl.trim()
          : null;
      const exifCaptured = Boolean(body.exifCaptured);
      const exifDevice =
        typeof body.exifDevice === 'string' && body.exifDevice.trim()
          ? body.exifDevice.trim().slice(0, 120)
          : null;
      const sha256Hash =
        typeof body.sha256Hash === 'string' && body.sha256Hash.trim()
          ? body.sha256Hash.trim()
          : null;
      const ntpLockedAt =
        typeof body.ntpLockedAt === 'string' && body.ntpLockedAt.trim()
          ? body.ntpLockedAt.trim()
          : null;
      const aiClassification =
        typeof body.aiClassification === 'string' && body.aiClassification.trim()
          ? body.aiClassification.trim().slice(0, 40)
          : null;
      const aiHazardSeverity =
        typeof body.aiHazardSeverity === 'string' && body.aiHazardSeverity.trim()
          ? body.aiHazardSeverity.trim().slice(0, 20)
          : null;
      const aiConfidence =
        body.aiConfidence !== undefined && body.aiConfidence !== null
          ? Math.max(0, Math.min(100, Math.round(Number(body.aiConfidence))))
          : null;
      const aiTechnicalNotes =
        typeof body.aiTechnicalNotes === 'string' && body.aiTechnicalNotes.trim()
          ? body.aiTechnicalNotes.trim().slice(0, 320)
          : null;
      const ocrReferenceNumber =
        typeof body.ocrReferenceNumber === 'string' &&
        body.ocrReferenceNumber.trim()
          ? body.ocrReferenceNumber.trim().slice(0, 64)
          : null;
      const ocrAmountDzd =
        body.ocrAmountDzd !== undefined && body.ocrAmountDzd !== null
          ? Math.round(Number(body.ocrAmountDzd))
          : null;
      const ocrPaymentDate =
        typeof body.ocrPaymentDate === 'string' && body.ocrPaymentDate.trim()
          ? body.ocrPaymentDate.trim().slice(0, 32)
          : null;

      if (!wilayaCode || !wilayaName || commune.length < 2) {
        return res.status(400).json({ error: 'يرجى تحديد الولاية والبلدية بدقة.' });
      }
      if (!VALID_UTILITIES.has(utilityType)) {
        return res.status(400).json({ error: 'نوع المرفق غير صالح.' });
      }
      if (!VALID_VIOLATIONS.has(violationType)) {
        return res.status(400).json({ error: 'تصنيف المخالفة غير صالح.' });
      }
      if (!VALID_CATEGORIES.has(citizenCategory)) {
        return res.status(400).json({ error: 'صفة المشتكي غير صالحة.' });
      }
      if (!isValidAlgeriaCoords(latitude, longitude)) {
        return res
          .status(400)
          .json({ error: 'الإحداثيات الجغرافية يجب أن تقع داخل التراب الجزائري.' });
      }
      if (
        !Number.isFinite(lastPaymentAmountDzd) ||
        lastPaymentAmountDzd <= 0 ||
        !Number.isFinite(daysSincePayment) ||
        daysSincePayment < 0 ||
        daysSincePayment > 365 ||
        !Number.isFinite(estimatedLossDzd) ||
        estimatedLossDzd < 0
      ) {
        return res
          .status(400)
          .json({ error: 'يرجى التحقق من قيم الوصل والأيام والخسائر المالية.' });
      }
      if (receiptNumber.length < 3 || meterReference.length < 3) {
        return res
          .status(400)
          .json({ error: 'رقم وصل الدفع ومرجع العداد مطلوبان.' });
      }
      if (
        !evidencePhotoUrl.startsWith('/api/storage/objects/') &&
        !evidencePhotoUrl.startsWith('/src/assets/images/')
      ) {
        return res
          .status(400)
          .json({ error: 'يرجى إرفاق صورة صالحة لعلبة التوزيع المتضررة.' });
      }

      const dbUser = await getOrCreateUser(
        uid,
        email,
        typeof req.user?.name === 'string' ? req.user.name : undefined,
      );

      const created = await createViolationRecord({
        userId: dbUser.id,
        wilayaCode,
        wilayaName,
        commune: commune.slice(0, 100),
        agencyName,
        utilityType,
        violationType,
        latitude,
        longitude,
        lastPaymentAmountDzd: Math.round(lastPaymentAmountDzd),
        daysSincePayment: Math.round(daysSincePayment),
        receiptNumber: receiptNumber.slice(0, 64),
        paymentChannel: paymentChannel.slice(0, 80) || 'بريد الجزائر / BaridiMob',
        estimatedLossDzd: Math.round(estimatedLossDzd),
        spoiledGoodsNote:
          spoiledGoodsNote.slice(0, 320) || 'أضرار مادية وتجارية ناتجة عن الانقطاع',
        meterReference: meterReference.slice(0, 64),
        citizenCategory,
        evidencePhotoUrl,
        receiptPhotoUrl,
        exifCaptured,
        exifDevice,
        sha256Hash,
        ntpLockedAt,
        aiClassification,
        aiHazardSeverity,
        aiConfidence,
        aiTechnicalNotes,
        ocrReferenceNumber,
        ocrAmountDzd,
        ocrPaymentDate,
      });

      res.status(201).json({ violation: created });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'تعذر تسجيل المخالفة.';
      res.status(500).json({ error: message });
    }
  });

  app.patch(
    '/api/violations/:id/lifecycle',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const id = Number(req.params.id);
        const nextLifecycle = String(
          req.body?.lifecycleStatus ?? '',
        ) as LifecycleStatus;

        if (!Number.isInteger(id) || id <= 0) {
          return res.status(400).json({ error: 'معرف الملف غير صالح.' });
        }
        if (!VALID_LIFECYCLES.has(nextLifecycle)) {
          return res.status(400).json({ error: 'حالة المسار غير صالحة.' });
        }

        const updated = await updateViolationLifecycle(id, nextLifecycle);
        if (!updated) {
          return res.status(404).json({ error: 'الملف غير موجود.' });
        }
        res.json({ violation: updated });
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'تعذر تحديث مسار الملف.';
        res.status(500).json({ error: message });
      }
    },
  );

  app.get('/api/my/violations', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      const email = req.user?.email || 'citizen@wathiq.dz';
      if (!uid) {
        return res.status(401).json({ error: 'هوية المستخدم غير موثقة.' });
      }

      const dbUser = await getOrCreateUser(uid, email);
      const items = await listUserViolations(dbUser.id);
      res.json({ violations: items });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'تعذر جلب تقاريرك.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/complaints', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      const email = req.user?.email || 'citizen@wathiq.dz';
      if (!uid) {
        return res.status(401).json({ error: 'هوية المستخدم غير موثقة.' });
      }

      const violationId = Number(req.body?.violationId);
      const complainantName = String(req.body?.complainantName ?? '').trim();
      const recipientTarget = String(req.body?.recipientTarget ?? 'both');
      const letterText = String(req.body?.letterText ?? '').trim();

      if (
        !Number.isInteger(violationId) ||
        violationId <= 0 ||
        complainantName.length < 2 ||
        !VALID_RECIPIENTS.has(recipientTarget) ||
        letterText.length < 40
      ) {
        return res.status(400).json({ error: 'بيانات الشكوى غير مكتملة.' });
      }

      const dbUser = await getOrCreateUser(uid, email);
      const saved = await saveComplaintRecord({
        violationId,
        userId: dbUser.id,
        complainantName: complainantName.slice(0, 120),
        recipientTarget: recipientTarget as
          | 'both'
          | 'distribution_director'
          | 'mediator',
        letterText: letterText.slice(0, 10000),
      });

      res.status(201).json({ complaint: saved });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'تعذر حفظ الشكوى.';
      res.status(500).json({ error: message });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*splat', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Wathiq DZ V2 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
