import type {
  AiClassification,
  AiHazardSeverity,
  CitizenCategory,
  UtilityType,
  ViolationType,
} from '../utils/auditRules';

export interface OfflinePendingReport {
  localId: string;
  createdAtIso: string;
  wilayaCode: string;
  wilayaName: string;
  commune: string;
  agencyName: string;
  utilityType: UtilityType;
  violationType: ViolationType;
  citizenCategory: CitizenCategory;
  latitude: number;
  longitude: number;
  lastPaymentAmountDzd: number;
  daysSincePayment: number;
  receiptNumber: string;
  paymentChannel: string;
  estimatedLossDzd: number;
  spoiledGoodsNote: string;
  meterReference: string;
  exifCaptured: boolean;
  exifDevice: string;
  sha256Hash: string;
  ntpLockedAt: string;
  aiClassification?: AiClassification | null;
  aiHazardSeverity?: AiHazardSeverity | null;
  aiConfidence?: number | null;
  aiTechnicalNotes?: string | null;
  ocrReferenceNumber?: string | null;
  ocrAmountDzd?: number | null;
  ocrPaymentDate?: string | null;
  boxPhotoBlob?: Blob | null;
  boxPhotoName?: string | null;
  boxPhotoType?: string | null;
  receiptPhotoBlob?: Blob | null;
  receiptPhotoName?: string | null;
  receiptPhotoType?: string | null;
  fallbackEvidenceUrl: string;
}

const DB_NAME = 'wathiq-dz-offline-v2';
const DB_VERSION = 1;
const STORE_NAME = 'pending_reports';

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'localId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function enqueueOfflineViolation(
  report: OfflinePendingReport,
): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(report);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listOfflineViolations(): Promise<OfflinePendingReport[]> {
  if (typeof indexedDB === 'undefined') return [];
  const db = await openOfflineDb();
  const items = await new Promise<OfflinePendingReport[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as OfflinePendingReport[]) || []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return items.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
}

export async function removeOfflineViolation(localId: string): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(localId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
