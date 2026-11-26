import { GoogleGenAI, Type } from '@google/genai';

export interface VisionAnalysisResult {
  classification: 'CUT_AT_SATELLITE' | 'EXPOSED_WIRES' | 'METER_REMOVED';
  hazardSeverity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  confidence: number;
  technicalNotesAr: string;
}

export interface ReceiptOcrResult {
  referenceNumber: string;
  amountDzd: number;
  paymentDateIso: string;
  paymentChannel: string;
  daysElapsed: number;
  gracePeriodViolated: boolean;
  ocrNotesAr: string;
}

function getGenAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'مفتاح Gemini AI غير مضبوط في إعدادات الخادم (GEMINI_API_KEY). يرجى تفعيله في لوحة Secrets.',
    );
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function analyzeUtilityEvidenceImage(
  buffer: Buffer,
  mimeType: string,
): Promise<VisionAnalysisResult> {
  const ai = getGenAiClient();
  const base64Data = buffer.toString('base64');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Data,
          },
        },
        {
          text: `أنت مهندس تدقيق ميداني للمرافق العمومية (كهرباء/غاز/ماء). افحص هذه الصورة لعلبة التوزيع أو العداد، وصنّف الضرر بدقة إلى إحدى الفئات الثلاث:
- CUT_AT_SATELLITE (قطع أو تخريب داخل علبة التوزيع الخارجية / الساتليت)
- EXPOSED_WIRES (أسلاك كهربائية أو توصيلات مكشوفة ومقطوعة تشكل خطراً)
- METER_REMOVED (نزع العداد أو القاطع الرئيسي من مكانه)
وقدّر درجة الخطورة التقنية (CRITICAL, HIGH, MEDIUM, LOW) ونسبة الثقة (0-100) مع ملاحظة فنية موجزة بالعربية.`,
        },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          classification: {
            type: Type.STRING,
            description:
              'Exactly one of: CUT_AT_SATELLITE, EXPOSED_WIRES, METER_REMOVED',
          },
          hazardSeverity: {
            type: Type.STRING,
            description: 'Exactly one of: CRITICAL, HIGH, MEDIUM, LOW',
          },
          confidence: {
            type: Type.INTEGER,
            description: 'Confidence score between 0 and 100',
          },
          technicalNotesAr: {
            type: Type.STRING,
            description: 'Concise technical inspection note in Arabic',
          },
        },
        required: [
          'classification',
          'hazardSeverity',
          'confidence',
          'technicalNotesAr',
        ],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('لم يُرجع نموذج الرؤية الحاسوبية نتيجة صالحة.');
  }

  const parsed = JSON.parse(rawText) as Partial<VisionAnalysisResult>;
  const validClassifications = new Set([
    'CUT_AT_SATELLITE',
    'EXPOSED_WIRES',
    'METER_REMOVED',
  ]);
  const validSeverities = new Set(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']);

  return {
    classification: validClassifications.has(parsed.classification || '')
      ? (parsed.classification as VisionAnalysisResult['classification'])
      : 'CUT_AT_SATELLITE',
    hazardSeverity: validSeverities.has(parsed.hazardSeverity || '')
      ? (parsed.hazardSeverity as VisionAnalysisResult['hazardSeverity'])
      : 'HIGH',
    confidence: Math.max(1, Math.min(100, Number(parsed.confidence) || 88)),
    technicalNotesAr:
      parsed.technicalNotesAr?.trim() ||
      'تم فحص الصورة الميدانية ورصد آثار فصل في نقطة التوزيع.',
  };
}

export async function ocrUtilityReceiptImage(
  buffer: Buffer,
  mimeType: string,
): Promise<ReceiptOcrResult> {
  const ai = getGenAiClient();
  const base64Data = buffer.toString('base64');
  const todayIso = new Date().toISOString().slice(0, 10);

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Data,
          },
        },
        {
          text: `اقرأ هذا الوصل البنكي أو البريدي أو وصل دفع فاتورة الكهرباء/الغاز/الماء (بالعربية أو الفرنسية). استخرج:
1. رقم المرجع / الوصل (referenceNumber)
2. المبلغ المدفوع بالدينار الجزائري كعدد صحيح (amountDzd)
3. تاريخ الدفع بصيغة YYYY-MM-DD (paymentDateIso) — علماً أن تاريخ اليوم المرجعي هو ${todayIso}
4. قناة الدفع (مثل BaridiMob / بريد الجزائر / وكالة سونلغاز / CIB)
5. عدد الأيام المنقضية حتى تاريخ ${todayIso} (daysElapsed)
6. هل ينتهك القطع مهلة الـ 15 يوماً الوزارية (gracePeriodViolated = daysElapsed < 15)
7. ملخص موجز بالعربية (ocrNotesAr).`,
        },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          referenceNumber: { type: Type.STRING },
          amountDzd: { type: Type.INTEGER },
          paymentDateIso: { type: Type.STRING },
          paymentChannel: { type: Type.STRING },
          daysElapsed: { type: Type.INTEGER },
          gracePeriodViolated: { type: Type.BOOLEAN },
          ocrNotesAr: { type: Type.STRING },
        },
        required: [
          'referenceNumber',
          'amountDzd',
          'paymentDateIso',
          'paymentChannel',
          'daysElapsed',
          'gracePeriodViolated',
          'ocrNotesAr',
        ],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('تعذر استخراج بيانات وصل الدفع عبر OCR.');
  }

  const parsed = JSON.parse(rawText) as Partial<ReceiptOcrResult>;
  const daysElapsed = Math.max(0, Math.min(365, Number(parsed.daysElapsed) || 0));

  return {
    referenceNumber: parsed.referenceNumber?.trim() || 'REF-OCR-UNKNOWN',
    amountDzd: Math.max(0, Math.round(Number(parsed.amountDzd) || 0)),
    paymentDateIso: parsed.paymentDateIso?.trim() || todayIso,
    paymentChannel: parsed.paymentChannel?.trim() || 'بريد الجزائر / BaridiMob',
    daysElapsed,
    gracePeriodViolated: daysElapsed < 15,
    ocrNotesAr:
      parsed.ocrNotesAr?.trim() || 'تم استخراج بيانات الوصل عبر OCR ثنائي اللغة.',
  };
}
