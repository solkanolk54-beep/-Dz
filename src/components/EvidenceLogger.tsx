import exifr from 'exifr';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  FileText,
  HardDriveDownload,
  LocateFixed,
  Lock,
  LogIn,
  Receipt,
  ScanText,
  ShieldAlert,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { useAuth } from '../contexts/AuthContext';
import { enqueueOfflineViolation } from '../lib/offlineQueue';
import {
  ALGERIAN_WILAYAS,
  evaluateDirectiveContradiction,
  formatDzd,
  getAiClassificationLabelAr,
  getHazardSeverityLabelAr,
  isValidAlgeriaCoords,
  type AiClassification,
  type AiHazardSeverity,
  type CitizenCategory,
  type UtilityType,
  type ViolationItem,
  type ViolationType,
} from '../utils/auditRules';
import { computeClientForensicSha256 } from '../utils/forensic';

interface EvidenceLoggerProps {
  isOnline: boolean;
  pendingOfflineCount: number;
  onViolationCreated: (created: ViolationItem) => void;
  onGenerateDraftComplaint: (draftViolation: ViolationItem) => void;
  onOfflineQueued: () => void;
}

interface VisionApiResponse {
  analysis?: {
    classification: AiClassification;
    hazardSeverity: AiHazardSeverity;
    confidence: number;
    technicalNotesAr: string;
  };
  error?: string;
}

interface OcrApiResponse {
  ocr?: {
    referenceNumber: string;
    amountDzd: number;
    paymentDateIso: string;
    paymentChannel: string;
    daysElapsed: number;
    gracePeriodViolated: boolean;
    ocrNotesAr: string;
  };
  error?: string;
}

export function EvidenceLogger({
  isOnline,
  pendingOfflineCount,
  onViolationCreated,
  onGenerateDraftComplaint,
  onOfflineQueued,
}: EvidenceLoggerProps) {
  const { user, signInWithGoogle, getIdToken } = useAuth();

  const [wilayaCode, setWilayaCode] = useState('43');
  const [commune, setCommune] = useState('');
  const [agencyName, setAgencyName] = useState(
    'سونلغاز — وكالة شلغوم العيد',
  );
  const [utilityType, setUtilityType] = useState<UtilityType>('electricity');
  const [violationType, setViolationType] =
    useState<ViolationType>('box_tampering');
  const [citizenCategory, setCitizenCategory] =
    useState<CitizenCategory>('merchant');
  const [latitude, setLatitude] = useState('36.450300');
  const [longitude, setLongitude] = useState('6.264400');

  const [receiptNumber, setReceiptNumber] = useState('');
  const [lastPaymentAmountDzd, setLastPaymentAmountDzd] = useState('14500');
  const [daysSincePayment, setDaysSincePayment] = useState('7');
  const [paymentChannel, setPaymentChannel] = useState(
    'بريد الجزائر / BaridiMob',
  );
  const [meterReference, setMeterReference] = useState('');
  const [estimatedLossDzd, setEstimatedLossDzd] = useState('95000');
  const [spoiledGoodsNote, setSpoiledGoodsNote] = useState('');

  const [boxFile, setBoxFile] = useState<File | null>(null);
  const [boxPreviewUrl, setBoxPreviewUrl] = useState<string>(
    '/src/assets/images/evidence_box_mila_1795293478334.jpg',
  );
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(
    null,
  );

  // Camera API state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Forensic & EXIF state
  const [exifCaptured, setExifCaptured] = useState(false);
  const [exifStatus, setExifStatus] = useState<string>(
    'التقط صورة بالكاميرا أو ارفع ملفاً لاستخراج EXIF/GPS وتوليد الختم الجنائي SHA-256.',
  );
  const [exifDevice, setExifDevice] = useState<string>('');
  const [sha256Preview, setSha256Preview] = useState<string | null>(null);
  const [ntpLockedPreview, setNtpLockedPreview] = useState<string | null>(null);

  // AI Vision & OCR state
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiClassification, setAiClassification] =
    useState<AiClassification | null>(null);
  const [aiHazardSeverity, setAiHazardSeverity] =
    useState<AiHazardSeverity | null>(null);
  const [aiConfidence, setAiConfidence] = useState<number | null>(null);
  const [aiTechnicalNotes, setAiTechnicalNotes] = useState<string | null>(null);

  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrReferenceNumber, setOcrReferenceNumber] = useState<string | null>(
    null,
  );
  const [ocrAmountDzd, setOcrAmountDzd] = useState<number | null>(null);
  const [ocrPaymentDate, setOcrPaymentDate] = useState<string | null>(null);
  const [ocrNotesAr, setOcrNotesAr] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const daysNum = Number(daysSincePayment) || 0;
  const amountNum = Number(lastPaymentAmountDzd) || 0;
  const lossNum = Number(estimatedLossDzd) || 0;

  const liveAudit = evaluateDirectiveContradiction({
    utilityType,
    violationType,
    daysSincePayment: daysNum,
    lastPaymentAmountDzd: amountNum,
  });

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  const handleWilayaChange = (code: string) => {
    setWilayaCode(code);
    const preset = ALGERIAN_WILAYAS.find((w) => w.code === code);
    if (preset) {
      setAgencyName(preset.defaultAgencyName);
      if (!exifCaptured) {
        setLatitude(preset.latitude.toFixed(6));
        setLongitude(preset.longitude.toFixed(6));
      }
    }
  };

  const processBoxImageFile = async (file: File, deviceLabelOverride?: string) => {
    setBoxFile(file);
    const localUrl = URL.createObjectURL(file);
    setBoxPreviewUrl(localUrl);
    setErrorMessage(null);
    setAiError(null);

    try {
      const parsed = await exifr.parse(file, {
        gps: true,
        tiff: true,
        exif: true,
      });

      const deviceParts = [parsed?.Make, parsed?.Model].filter(Boolean);
      const deviceName =
        deviceLabelOverride ||
        (deviceParts.length > 0
          ? `${deviceParts.join(' ')} · EXIF`
          : 'بيانات EXIF رقمية');

      if (
        typeof parsed?.latitude === 'number' &&
        typeof parsed?.longitude === 'number' &&
        isValidAlgeriaCoords(parsed.latitude, parsed.longitude)
      ) {
        setLatitude(parsed.latitude.toFixed(6));
        setLongitude(parsed.longitude.toFixed(6));
        setExifCaptured(true);
        setExifDevice(`${deviceName} GPS`);
        setExifStatus(
          `تم استخراج الإحداثيات تلقائياً من الصورة: ${parsed.latitude.toFixed(5)}, ${parsed.longitude.toFixed(5)}`,
        );
      } else {
        setExifCaptured(Boolean(deviceLabelOverride));
        setExifDevice(deviceName);
        setExifStatus(
          deviceLabelOverride
            ? 'تم التقاط الصورة مباشرة عبر كاميرا الجهاز — يمكنك قفل GPS الحالي.'
            : 'تم إرفاق الصورة، لكنها لا تحتوي على إحداثيات GPS مدمجة. يمكنك استخدام زر التحديد الجغرافي.',
        );
      }
    } catch {
      setExifCaptured(Boolean(deviceLabelOverride));
      setExifDevice(deviceLabelOverride || 'توثيق ميداني');
      setExifStatus('تم إرفاق الصورة بنجاح. يرجى التأكد من الإحداثيات أدناه.');
    }
  };

  const handleBoxPhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processBoxImageFile(file);
  };

  const handleOpenCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'واجهة الكاميرا المباشرة غير مدعومة في هذا المتصفح — استخدم زر التقاط/اختيار صورة.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 60);
    } catch {
      setCameraError(
        'تعذر تشغيل كاميرا الجهاز أو تم رفض الإذن. يمكنك رفع صورة من الجهاز أو الكاميرا النظامية.',
      );
    }
  };

  const handleCloseCamera = () => {
    stopCameraStream();
    setCameraOpen(false);
  };

  const handleCaptureCameraFrame = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.9),
    );
    if (!blob) return;

    const capturedFile = new File(
      [blob],
      `wathiq-camera-${Date.now()}.jpg`,
      { type: 'image/jpeg' },
    );
    await processBoxImageFile(capturedFile, 'كاميرا الجهاز المباشرة (WebRTC)');
    handleCloseCamera();
  };

  const handleReceiptPhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReceiptFile(file);
    setReceiptPreviewUrl(URL.createObjectURL(file));
    setOcrError(null);
  };

  const handleLocateMe = () => {
    setErrorMessage(null);
    if (!navigator.geolocation) {
      setErrorMessage('المتصفح لا يدعم خدمة تحديد الموقع الجغرافي.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (isValidAlgeriaCoords(lat, lng)) {
          setLatitude(lat.toFixed(6));
          setLongitude(lng.toFixed(6));
          setExifCaptured(true);
          setExifDevice('GPS الجهاز المباشر');
          setExifStatus(
            `تم التقاط إحداثيات موقعك الحالي بدقة (${lat.toFixed(5)}, ${lng.toFixed(5)}).`,
          );
        } else {
          setExifStatus(
            'الموقع الملتقط خارج النطاق الجزائري — تم الإبقاء على إحداثيات الولاية المختارة.',
          );
        }
      },
      () => {
        setErrorMessage(
          'تعذر الوصول إلى GPS المتصفح. يمكنك إدخال الإحداثيات أو اختيار الولاية.',
        );
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handleRunAiVision = async () => {
    setAiError(null);
    if (!isOnline) {
      setAiError(
        'يتطلب تحليل الرؤية الحاسوبية اتصالاً بالإنترنت — يمكنك حفظ الملف الآن في قائمة Offline.',
      );
      return;
    }

    setAiAnalyzing(true);
    try {
      let fileToAnalyze = boxFile;
      if (!fileToAnalyze) {
        const assetRes = await fetch(boxPreviewUrl);
        if (!assetRes.ok) {
          throw new Error('يرجى إرفاق صورة علبة التوزيع أولاً.');
        }
        const blob = await assetRes.blob();
        fileToAnalyze = new File([blob], 'evidence-box.jpg', {
          type: blob.type || 'image/jpeg',
        });
      }

      const formData = new FormData();
      formData.append('file', fileToAnalyze);

      const res = await fetch('/api/ai/analyze-evidence', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as VisionApiResponse;
      if (!res.ok || !data.analysis) {
        throw new Error(
          data.error || 'تعذر تحليل الصورة عبر نموذج الرؤية الحاسوبية.',
        );
      }

      setAiClassification(data.analysis.classification);
      setAiHazardSeverity(data.analysis.hazardSeverity);
      setAiConfidence(data.analysis.confidence);
      setAiTechnicalNotes(data.analysis.technicalNotesAr);
    } catch (err: unknown) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'حدث خطأ أثناء تحليل الصورة بالذكاء الاصطناعي.',
      );
    } finally {
      setAiAnalyzing(false);
    }
  };

  const handleRunReceiptOcr = async () => {
    setOcrError(null);
    if (!receiptFile) {
      setOcrError('يرجى إرفاق صورة وصل الدفع أولاً لتشغيل القراءة الآلية (OCR).');
      return;
    }
    if (!isOnline) {
      setOcrError('تتطلب قراءة الوصل بالذكاء الاصطناعي اتصالاً بالإنترنت.');
      return;
    }

    setOcrRunning(true);
    try {
      const formData = new FormData();
      formData.append('file', receiptFile);

      const res = await fetch('/api/ai/ocr-receipt', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as OcrApiResponse;
      if (!res.ok || !data.ocr) {
        throw new Error(
          data.error || 'تعذر استخراج بيانات وصل الدفع عبر OCR.',
        );
      }

      setReceiptNumber(data.ocr.referenceNumber);
      if (data.ocr.amountDzd > 0) {
        setLastPaymentAmountDzd(String(data.ocr.amountDzd));
      }
      setDaysSincePayment(String(data.ocr.daysElapsed));
      if (data.ocr.paymentChannel) {
        setPaymentChannel(data.ocr.paymentChannel);
      }
      setOcrReferenceNumber(data.ocr.referenceNumber);
      setOcrAmountDzd(data.ocr.amountDzd);
      setOcrPaymentDate(data.ocr.paymentDateIso);
      setOcrNotesAr(data.ocr.ocrNotesAr);
    } catch (err: unknown) {
      setOcrError(
        err instanceof Error
          ? err.message
          : 'حدث خطأ أثناء استخراج بيانات الوصل.',
      );
    } finally {
      setOcrRunning(false);
    }
  };

  const lockNtpAndComputeSha256 = async (): Promise<{
    ntpLockedAt: string;
    sha256Hash: string;
  }> => {
    let ntpLockedAt = new Date().toISOString();
    if (isOnline) {
      try {
        const res = await fetch('/api/forensic/time');
        if (res.ok) {
          const data = (await res.json()) as { ntpServerIso?: string };
          if (data.ntpServerIso) {
            ntpLockedAt = data.ntpServerIso;
          }
        }
      } catch {
        // Fallback cleanly to local UTC timestamp when server time unreachable
      }
    }

    const imageBytes = boxFile ? await boxFile.arrayBuffer() : null;
    const sha256Hash = await computeClientForensicSha256(imageBytes, {
      caseSeed: `${wilayaCode}-${meterReference.trim() || 'MTR'}`,
      latitude: Number(latitude),
      longitude: Number(longitude),
      receiptNumber: receiptNumber.trim(),
      ntpTimestampIso: ntpLockedAt,
      imageByteSize: imageBytes ? imageBytes.byteLength : 0,
    });

    setNtpLockedPreview(ntpLockedAt);
    setSha256Preview(sha256Hash);
    return { ntpLockedAt, sha256Hash };
  };

  const validateFields = (): string | null => {
    if (commune.trim().length < 2) {
      return 'يرجى إدخال اسم البلدية أو الحي.';
    }
    if (receiptNumber.trim().length < 3) {
      return 'يرجى إدخال رقم وصل الدفع الأخير.';
    }
    if (meterReference.trim().length < 3) {
      return 'يرجى إدخال مرجع العداد أو نقطة التزويد.';
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      return 'يرجى إدخال مبلغ آخر دفع صحيح بالدينار الجزائري.';
    }
    if (!Number.isFinite(daysNum) || daysNum < 0 || daysNum > 365) {
      return 'يرجى إدخال عدد الأيام المنقضية منذ الدفع (0 إلى 365).';
    }
    const latNum = Number(latitude);
    const lngNum = Number(longitude);
    if (!isValidAlgeriaCoords(latNum, lngNum)) {
      return 'الإحداثيات الجغرافية يجب أن تقع داخل التراب الجزائري.';
    }
    return null;
  };

  const buildLocalDraftViolation = (
    sha256Hash?: string,
    ntpLockedAt?: string,
  ): ViolationItem => {
    const wilayaPreset = ALGERIAN_WILAYAS.find((w) => w.code === wilayaCode);
    const nowIso = ntpLockedAt || new Date().toISOString();
    return {
      id: Date.now(),
      caseCode: `WDZ-${wilayaCode}-2026-DRAFT`,
      wilayaCode,
      wilayaName: wilayaPreset?.nameAr || 'ميلة',
      commune: commune.trim(),
      agencyName: agencyName.trim() || wilayaPreset?.defaultAgencyName || 'سونلغاز',
      utilityType,
      violationType,
      latitude: Number(latitude),
      longitude: Number(longitude),
      lastPaymentAmountDzd: Math.round(amountNum),
      daysSincePayment: Math.round(daysNum),
      receiptNumber: receiptNumber.trim(),
      paymentChannel,
      estimatedLossDzd: Math.round(lossNum),
      spoiledGoodsNote:
        spoiledGoodsNote.trim() ||
        'تلف مخزون تجاري ومبردات نتيجة الانقطاع المفاجئ',
      meterReference: meterReference.trim(),
      citizenCategory,
      directiveContradiction: liveAudit.directiveContradiction,
      violatedDirectiveCode: liveAudit.violatedDirectiveCode,
      evidencePhotoUrl: boxPreviewUrl,
      receiptPhotoUrl: receiptPreviewUrl,
      exifCaptured,
      exifDevice: exifDevice || 'توثيق ميداني',
      sha256Hash: sha256Hash || sha256Preview || null,
      ntpLockedAt: nowIso,
      aiClassification,
      aiHazardSeverity,
      aiConfidence,
      aiTechnicalNotes,
      ocrReferenceNumber,
      ocrAmountDzd,
      ocrPaymentDate,
      status: 'documented',
      lifecycleStatus: 'DOCUMENTED',
      reportedAt: nowIso,
    };
  };

  const handleSaveOfflineQueue = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const validationError = validateFields();
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const { ntpLockedAt, sha256Hash } = await lockNtpAndComputeSha256();
      const wilayaPreset = ALGERIAN_WILAYAS.find((w) => w.code === wilayaCode);

      await enqueueOfflineViolation({
        localId: `offline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        createdAtIso: new Date().toISOString(),
        wilayaCode,
        wilayaName: wilayaPreset?.nameAr || 'ميلة',
        commune: commune.trim(),
        agencyName: agencyName.trim() || wilayaPreset?.defaultAgencyName || 'سونلغاز',
        utilityType,
        violationType,
        citizenCategory,
        latitude: Number(latitude),
        longitude: Number(longitude),
        lastPaymentAmountDzd: Math.round(amountNum),
        daysSincePayment: Math.round(daysNum),
        receiptNumber: receiptNumber.trim(),
        paymentChannel,
        estimatedLossDzd: Math.round(lossNum),
        spoiledGoodsNote:
          spoiledGoodsNote.trim() ||
          'تلف بضائع ومبردات نتيجة القطع دون إشعار مسبق',
        meterReference: meterReference.trim(),
        exifCaptured,
        exifDevice: exifDevice || 'توثيق ميداني Offline',
        sha256Hash,
        ntpLockedAt,
        aiClassification,
        aiHazardSeverity,
        aiConfidence,
        aiTechnicalNotes,
        ocrReferenceNumber,
        ocrAmountDzd,
        ocrPaymentDate,
        boxPhotoBlob: boxFile,
        boxPhotoName: boxFile?.name ?? null,
        boxPhotoType: boxFile?.type ?? null,
        receiptPhotoBlob: receiptFile,
        receiptPhotoName: receiptFile?.name ?? null,
        receiptPhotoType: receiptFile?.type ?? null,
        fallbackEvidenceUrl: boxPreviewUrl,
      });

      onOfflineQueued();
      setSuccessMessage(
        `تم حفظ الملف جنائياً في IndexedDB ببصمة SHA-256 (${sha256Hash.slice(0, 14)}...) وسيرفع تلقائياً فور توفر الاتصال وتوثيق الدخول.`,
      );
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'تعذر حفظ الملف في الذاكرة المحلية.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const uploadFileToBucket = async (
    file: File,
    kind: 'box' | 'receipt',
    token: string,
  ): Promise<string> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('kind', kind);

    const res = await fetch('/api/storage/upload', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });

    const data = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !data.url) {
      throw new Error(data.error || 'فشل رفع الصورة إلى المخزن السحابي.');
    }
    return data.url;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const validationError = validateFields();
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    if (!isOnline) {
      await handleSaveOfflineQueue();
      return;
    }

    if (!user) {
      setErrorMessage(
        'لأرشفة الملف مباشرة في PostGIS يرجى تسجيل الدخول بحساب المواطن، أو حفظه محلياً في IndexedDB (Offline) أو توليد الشكوى الفورية.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const [{ ntpLockedAt, sha256Hash }, token] = await Promise.all([
        lockNtpAndComputeSha256(),
        getIdToken(),
      ]);

      if (!token) {
        throw new Error('تعذر الحصول على رمز التحقق.');
      }

      let evidencePhotoUrl = boxPreviewUrl;
      if (boxFile) {
        evidencePhotoUrl = await uploadFileToBucket(boxFile, 'box', token);
      }

      let receiptPhotoUrl: string | null = null;
      if (receiptFile) {
        receiptPhotoUrl = await uploadFileToBucket(
          receiptFile,
          'receipt',
          token,
        );
      }

      const wilayaPreset = ALGERIAN_WILAYAS.find((w) => w.code === wilayaCode);

      const response = await fetch('/api/violations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          wilayaCode,
          wilayaName: wilayaPreset?.nameAr || 'ميلة',
          commune: commune.trim(),
          agencyName:
            agencyName.trim() ||
            wilayaPreset?.defaultAgencyName ||
            `مديرية التوزيع — ${wilayaPreset?.nameAr || ''}`,
          utilityType,
          violationType,
          citizenCategory,
          latitude: Number(latitude),
          longitude: Number(longitude),
          lastPaymentAmountDzd: Math.round(amountNum),
          daysSincePayment: Math.round(daysNum),
          receiptNumber: receiptNumber.trim(),
          paymentChannel,
          estimatedLossDzd: Math.round(lossNum),
          spoiledGoodsNote:
            spoiledGoodsNote.trim() ||
            'تلف بضائع ومبردات نتيجة القطع دون إشعار مسبق',
          meterReference: meterReference.trim(),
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
        }),
      });

      const payload = (await response.json()) as {
        violation?: ViolationItem;
        error?: string;
      };

      if (!response.ok || !payload.violation) {
        throw new Error(payload.error || 'تعذر حفظ المخالفة.');
      }

      setSuccessMessage(
        `تم توثيق الملف رقم ${payload.violation.caseCode} بختم SHA-256 وإضافته إلى خريطة PostGIS بنجاح.`,
      );
      onViolationCreated(payload.violation);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'حدث خطأ أثناء حفظ المخالفة.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleInstantComplaint = async () => {
    setErrorMessage(null);
    const validationError = validateFields();
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }
    const { ntpLockedAt, sha256Hash } = await lockNtpAndComputeSha256();
    onGenerateDraftComplaint(buildLocalDraftViolation(sha256Hash, ntpLockedAt));
  };

  return (
    <section
      aria-label="نموذج التوثيق الميداني والجنائي السريع"
      className="no-print mx-auto max-w-4xl space-y-6"
    >
      <div className="rounded-xl border border-slate-800 bg-[#1e293b] p-5 sm:p-6">
        <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-extrabold text-slate-50">
              التوثيق الجنائي الميداني السريع (V2)
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              التقاط مباشر بالكاميرا، تدقيق بالذكاء الاصطناعي وOCR، بصمة SHA-256 + NTP، ودعم العمل دون إنترنت (IndexedDB)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {pendingOfflineCount > 0 && (
              <span className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 font-mono-tabular text-xs font-bold text-amber-300">
                في الانتظار للمزامنة: {pendingOfflineCount}
              </span>
            )}
            {!user && (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/20 whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>دخول المواطن للحفظ السحابي</span>
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-6" noValidate>
          {/* Step 1: Location & Utility */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
              <span>الولاية</span>
              <select
                value={wilayaCode}
                onChange={(e) => handleWilayaChange(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2.5 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              >
                {ALGERIAN_WILAYAS.map((w) => (
                  <option key={w.code} value={w.code}>
                    {w.code} — {w.nameAr}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
              <span>البلدية / الحي *</span>
              <input
                type="text"
                value={commune}
                onChange={(e) => setCommune(e.target.value)}
                placeholder="مثال: شلغوم العيد - حي المستقبل"
                required
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
              <span>المرفق العمومي</span>
              <select
                value={utilityType}
                onChange={(e) => setUtilityType(e.target.value as UtilityType)}
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2.5 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              >
                <option value="electricity">الكهرباء</option>
                <option value="gas">الغاز الطبيعي</option>
                <option value="water">المياه الصالحة للشرب</option>
              </select>
            </label>

            <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
              <span>صفة المتضرر</span>
              <select
                value={citizenCategory}
                onChange={(e) =>
                  setCitizenCategory(e.target.value as CitizenCategory)
                }
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2.5 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              >
                <option value="merchant">تاجر / محل تبريد</option>
                <option value="clinic_pharmacy">صيدلية / عيادة</option>
                <option value="household">مسكن عائلي</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
              <span>طبيعة التجاوز الميداني</span>
              <select
                value={violationType}
                onChange={(e) =>
                  setViolationType(e.target.value as ViolationType)
                }
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2.5 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              >
                <option value="box_tampering">
                  قطع كابلات علبة التوزيع (الساتليت)
                </option>
                <option value="arbitrary_cut">
                  قطع تعسفي رغم الدفع الحديث
                </option>
                <option value="unnotified_disconnection">
                  فصل مفاجئ دون إعذار قانوني
                </option>
              </select>
            </label>

            <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
              <span>الوكالة المحلية المعنية</span>
              <input
                type="text"
                value={agencyName}
                onChange={(e) => setAgencyName(e.target.value)}
                placeholder="مثال: سونلغاز — وكالة شلغوم العيد"
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
              <span>مرجع العداد / نقطة التزويد *</span>
              <input
                type="text"
                value={meterReference}
                onChange={(e) => setMeterReference(e.target.value)}
                placeholder="مثال: MTR-43-902114"
                required
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2.5 font-mono-tabular text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </label>
          </div>

          {/* Step 2: Forensic Camera + EXIF/GPS + AI Vision & Receipt OCR */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Box Photo + Camera + AI Vision */}
            <div className="rounded-xl border border-slate-800 bg-[#0f172a]/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <Camera className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  <span>صورة علبة التوزيع المتضررة</span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleOpenCamera()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/20"
                  >
                    <Video className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>كاميرا مباشرة</span>
                  </button>
                  <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-md bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>رفع / كاميرا</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="environment"
                      onChange={handleBoxPhotoChange}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              {cameraOpen ? (
                <div className="space-y-2 rounded-lg border border-amber-500/40 bg-black p-2">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-44 w-full rounded object-cover"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCaptureCameraFrame()}
                      className="flex-1 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                    >
                      التقاط الصورة وتثبيت الختم
                    </button>
                    <button
                      type="button"
                      onClick={handleCloseCamera}
                      aria-label="إغلاق الكاميرا"
                      className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:text-white"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ) : (
                <img
                  src={boxPreviewUrl}
                  alt="معاينة صورة علبة التوزيع"
                  referrerPolicy="no-referrer"
                  className="h-44 w-full rounded-lg border border-slate-800 object-cover"
                />
              )}

              {cameraError && (
                <p className="text-xs text-amber-300">{cameraError}</p>
              )}

              <p className="text-xs leading-relaxed text-slate-400">
                {exifStatus}
              </p>

              <button
                type="button"
                onClick={() => void handleRunAiVision()}
                disabled={aiAnalyzing}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-300 transition-colors hover:bg-amber-500/20 disabled:opacity-60"
              >
                <Cpu className="h-4 w-4" aria-hidden="true" />
                <span>
                  {aiAnalyzing
                    ? 'جاري فحص الصورة بالرؤية الحاسوبية...'
                    : 'تحليل الصورة بالذكاء الاصطناعي (AI Vision)'}
                </span>
              </button>

              {aiError && (
                <div className="rounded-lg border border-red-500/35 bg-red-950/25 px-3 py-2 text-xs text-red-300">
                  {aiError}
                </div>
              )}

              {aiClassification && (
                <div className="rounded-lg border border-slate-700 bg-[#1e293b] p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between font-bold text-amber-300">
                    <span>{getAiClassificationLabelAr(aiClassification)}</span>
                    <span className="font-mono-tabular">
                      {aiConfidence ?? 90}% · {getHazardSeverityLabelAr(aiHazardSeverity)}
                    </span>
                  </div>
                  {aiTechnicalNotes && (
                    <p className="text-slate-300 leading-relaxed">
                      {aiTechnicalNotes}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Receipt Photo + OCR + GPS Coordinates */}
            <div className="rounded-xl border border-slate-800 bg-[#0f172a]/70 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <Receipt className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  <span>وصل التسديد الأخير (OCR ثنائي اللغة)</span>
                </span>
                <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-md bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>إرفاق الوصل</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    onChange={handleReceiptPhotoChange}
                    className="sr-only"
                  />
                </label>
              </div>

              {receiptPreviewUrl ? (
                <img
                  src={receiptPreviewUrl}
                  alt="معاينة وصل الدفع"
                  className="h-28 w-full rounded-lg border border-slate-800 object-cover"
                />
              ) : (
                <div className="flex h-28 items-center justify-center rounded-lg border border-dashed border-slate-700 px-3 text-center text-xs text-slate-500">
                  أرفق صورة وصل BaridiMob أو بريد الجزائر لتفعيل القراءة الآلية (OCR)، أو أدخل البيانات يدوياً أدناه
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleRunReceiptOcr()}
                disabled={ocrRunning}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-300 transition-colors hover:bg-emerald-500/20 disabled:opacity-60"
              >
                <ScanText className="h-4 w-4" aria-hidden="true" />
                <span>
                  {ocrRunning
                    ? 'جاري استخراج الحقول عبر OCR...'
                    : 'قراءة الوصل آلياً (OCR عربي / فرنسي)'}
                </span>
              </button>

              {ocrError && (
                <div className="rounded-lg border border-red-500/35 bg-red-950/25 px-3 py-2 text-xs text-red-300">
                  {ocrError}
                </div>
              )}

              {ocrNotesAr && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-3 py-2 text-xs text-emerald-300">
                  {ocrNotesAr}
                  {ocrPaymentDate ? ` (تاريخ الدفع المستخرج: ${ocrPaymentDate})` : ''}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <label className="block space-y-1 text-xs text-slate-400">
                  <span>خط العرض (Latitude)</span>
                  <input
                    type="text"
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#1e293b] px-2.5 py-1.5 font-mono-tabular text-xs text-slate-100"
                  />
                </label>
                <label className="block space-y-1 text-xs text-slate-400">
                  <span>خط الطول (Longitude)</span>
                  <input
                    type="text"
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#1e293b] px-2.5 py-1.5 font-mono-tabular text-xs text-slate-100"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={handleLocateMe}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                <LocateFixed className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span>التقاط إحداثيات موقعي الحالي (GPS)</span>
              </button>
            </div>
          </div>

          {/* Step 3: Payment Receipt & Spoiled Goods Losses */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
              <span>رقم وصل الدفع الأخير *</span>
              <input
                type="text"
                value={receiptNumber}
                onChange={(e) => setReceiptNumber(e.target.value)}
                placeholder="مثال: CCP-4309-88412"
                required
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2.5 font-mono-tabular text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
              <span>المبلغ المسدد (دج) *</span>
              <input
                type="number"
                min={1}
                value={lastPaymentAmountDzd}
                onChange={(e) => setLastPaymentAmountDzd(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2.5 font-mono-tabular text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
              <span>الأيام المنقضية منذ الدفع *</span>
              <input
                type="number"
                min={0}
                max={365}
                value={daysSincePayment}
                onChange={(e) => setDaysSincePayment(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2.5 font-mono-tabular text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
              <span>الخسائر المقدرة (دج)</span>
              <input
                type="number"
                min={0}
                value={estimatedLossDzd}
                onChange={(e) => setEstimatedLossDzd(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2.5 font-mono-tabular text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
              <span>قناة التسديد</span>
              <select
                value={paymentChannel}
                onChange={(e) => setPaymentChannel(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2.5 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              >
                <option value="بريد الجزائر / BaridiMob">
                  بريد الجزائر / BaridiMob
                </option>
                <option value="وكالة سونلغاز التجارية">
                  وكالة سونلغاز التجارية
                </option>
                <option value="الشباك الموحد / الدفع الإلكتروني CIB">
                  الشباك الموحد / الدفع الإلكتروني CIB
                </option>
              </select>
            </label>

            <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
              <span>وصف البضائع المتلفة أو الضرر المادي</span>
              <input
                type="text"
                value={spoiledGoodsNote}
                onChange={(e) => setSpoiledGoodsNote(e.target.value)}
                placeholder="مثال: تلف ألبان ولحوم مجمدة في المبردات بقيمة 95,000 دج"
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </label>
          </div>

          {/* Forensic Integrity & Live Audit Preview */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div
              className={`rounded-xl border p-4 ${
                liveAudit.severity === 'critical'
                  ? 'border-red-500/40 bg-red-950/20'
                  : liveAudit.severity === 'warning'
                    ? 'border-amber-500/40 bg-amber-950/20'
                    : 'border-emerald-500/40 bg-emerald-950/20'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold">
                  {liveAudit.severity === 'critical' ? (
                    <>
                      <ShieldAlert className="h-4 w-4 text-red-400" aria-hidden="true" />
                      <span className="text-red-400">
                        تقييم فوري: مخالفة للتعليمة {liveAudit.violatedDirectiveCode}
                      </span>
                    </>
                  ) : liveAudit.severity === 'warning' ? (
                    <>
                      <AlertTriangle className="h-4 w-4 text-amber-400" aria-hidden="true" />
                      <span className="text-amber-400">
                        تناقض تنظيمي ({liveAudit.violatedDirectiveCode})
                      </span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                      <span className="text-emerald-400">
                        ملف جاهز للتوثيق الميداني
                      </span>
                    </>
                  )}
                </div>
                <span className="font-mono-tabular text-xs text-slate-300">
                  {formatDzd(lossNum)}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-300">
                {liveAudit.reasons[0] ||
                  'يرجى إرفاق كافة البيانات ليتم فحصها تلقائياً مقابل التعليمات الوزارية.'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-700 bg-[#0f172a]/70 p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-amber-400">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>قفل النزاهة الجنائية (SHA-256 + NTP)</span>
                </span>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {ntpLockedPreview || 'يقفل عند الحفظ'}
                </span>
              </div>
              <p className="break-all font-mono-tabular text-[11px] text-emerald-400">
                {sha256Preview ||
                  'سيتم توليد البصمة الجنائية غير القابلة للتعديل فور الحفظ السحابي أو المحلي'}
              </p>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs font-semibold text-red-300"
            >
              {errorMessage}
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-xs font-semibold text-emerald-300"
            >
              {successMessage}
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleInstantComplaint()}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#0f172a] px-4 py-3 text-xs font-bold text-slate-200 transition-colors hover:border-slate-500 hover:text-white"
              >
                <FileText className="h-4 w-4 text-amber-400" aria-hidden="true" />
                <span>توليد مسودة شكوى فورية</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSaveOfflineQueue()}
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-bold text-emerald-300 transition-colors hover:bg-emerald-500/20 disabled:opacity-60"
              >
                <HardDriveDownload className="h-4 w-4" aria-hidden="true" />
                <span>حفظ محلي Offline (IndexedDB)</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-6 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-60"
            >
              <span>
                {submitting
                  ? 'جاري التوقيع الجنائي والحفظ...'
                  : isOnline
                    ? 'حفظ وتوثيق المخالفة على خريطة PostGIS'
                    : 'حفظ محلياً للمزامنة التلقائية'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
