import { RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AgencyLeaderboard } from './components/AgencyLeaderboard';
import { ClusterEscalationPanel } from './components/ClusterEscalationPanel';
import { ComplaintGenerator } from './components/ComplaintGenerator';
import { DirectiveBanner } from './components/DirectiveBanner';
import { EvidenceDrawer } from './components/EvidenceDrawer';
import { EvidenceLogger } from './components/EvidenceLogger';
import { KpiStrip } from './components/KpiStrip';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TopBar, type ActiveTab } from './components/TopBar';
import { ViolationMap } from './components/ViolationMap';
import { ViolationsTable } from './components/ViolationsTable';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  listOfflineViolations,
  removeOfflineViolation,
} from './lib/offlineQueue';
import {
  computeDashboardMetrics,
  type AgencyAccountabilityItem,
  type ClassActionCluster,
  type ComplaintRecipientTarget,
  type SpatialCluster,
  type ViolationItem,
} from './utils/auditRules';

function WathiqDashboardApp() {
  const { user, authError, clearAuthError, getIdToken } = useAuth();
  const isOnline = useOnlineStatus();

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [violations, setViolations] = useState<ViolationItem[]>([]);
  const [clusters, setClusters] = useState<SpatialCluster[]>([]);
  const [classActionClusters, setClassActionClusters] = useState<
    ClassActionCluster[]
  >([]);
  const [agencyLeaderboard, setAgencyLeaderboard] = useState<
    AgencyAccountabilityItem[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [selectedWilaya, setSelectedWilaya] = useState('all');
  const [utilityFilter, setUtilityFilter] = useState('all');
  const [onlyContradictions, setOnlyContradictions] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [drawerViolation, setDrawerViolation] = useState<ViolationItem | null>(
    null,
  );
  const [complaintViolation, setComplaintViolation] =
    useState<ViolationItem | null>(null);
  const [classActionDraft, setClassActionDraft] = useState<{
    cluster: ClassActionCluster;
    violations: ViolationItem[];
  } | null>(null);

  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const refreshOfflineCount = useCallback(async () => {
    try {
      const pending = await listOfflineViolations();
      setPendingOfflineCount(pending.length);
    } catch {
      setPendingOfflineCount(0);
    }
  }, []);

  const loadViolations = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const res = await fetch('/api/public/violations');
      const data = (await res.json()) as {
        violations?: ViolationItem[];
        clusters?: SpatialCluster[];
        classActionClusters?: ClassActionCluster[];
        agencyLeaderboard?: AgencyAccountabilityItem[];
        error?: string;
      };
      if (!res.ok || !data.violations) {
        throw new Error(data.error || 'تعذر تحميل البيانات من الخادم.');
      }
      setViolations(data.violations);
      setClusters(data.clusters ?? []);
      setClassActionClusters(data.classActionClusters ?? []);
      setAgencyLeaderboard(data.agencyLeaderboard ?? []);
    } catch (err: unknown) {
      setFetchError(
        err instanceof Error
          ? err.message
          : 'تعذر الاتصال بخادم البيانات المكانية.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadViolations();
    void refreshOfflineCount();
  }, [loadViolations, refreshOfflineCount]);

  const syncOfflineReportsNow = useCallback(async () => {
    if (!isOnline || !user || syncingOffline) return;

    const pending = await listOfflineViolations();
    if (pending.length === 0) return;

    setSyncingOffline(true);
    setSyncNotice(null);
    try {
      const token = await getIdToken();
      if (!token) return;

      let syncedCount = 0;
      for (const item of pending) {
        let evidencePhotoUrl = item.fallbackEvidenceUrl;
        if (item.boxPhotoBlob) {
          const fd = new FormData();
          fd.append(
            'file',
            new File([item.boxPhotoBlob], item.boxPhotoName || 'box.jpg', {
              type: item.boxPhotoType || 'image/jpeg',
            }),
          );
          fd.append('kind', 'box');
          const upRes = await fetch('/api/storage/upload', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: fd,
          });
          if (upRes.ok) {
            const upData = (await upRes.json()) as { url?: string };
            if (upData.url) evidencePhotoUrl = upData.url;
          }
        }

        let receiptPhotoUrl: string | null = null;
        if (item.receiptPhotoBlob) {
          const fd = new FormData();
          fd.append(
            'file',
            new File(
              [item.receiptPhotoBlob],
              item.receiptPhotoName || 'receipt.jpg',
              { type: item.receiptPhotoType || 'image/jpeg' },
            ),
          );
          fd.append('kind', 'receipt');
          const upRes = await fetch('/api/storage/upload', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: fd,
          });
          if (upRes.ok) {
            const upData = (await upRes.json()) as { url?: string };
            if (upData.url) receiptPhotoUrl = upData.url;
          }
        }

        const createRes = await fetch('/api/violations', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            wilayaCode: item.wilayaCode,
            wilayaName: item.wilayaName,
            commune: item.commune,
            agencyName: item.agencyName,
            utilityType: item.utilityType,
            violationType: item.violationType,
            citizenCategory: item.citizenCategory,
            latitude: item.latitude,
            longitude: item.longitude,
            lastPaymentAmountDzd: item.lastPaymentAmountDzd,
            daysSincePayment: item.daysSincePayment,
            receiptNumber: item.receiptNumber,
            paymentChannel: item.paymentChannel,
            estimatedLossDzd: item.estimatedLossDzd,
            spoiledGoodsNote: item.spoiledGoodsNote,
            meterReference: item.meterReference,
            evidencePhotoUrl,
            receiptPhotoUrl,
            exifCaptured: item.exifCaptured,
            exifDevice: item.exifDevice,
            sha256Hash: item.sha256Hash,
            ntpLockedAt: item.ntpLockedAt,
            aiClassification: item.aiClassification,
            aiHazardSeverity: item.aiHazardSeverity,
            aiConfidence: item.aiConfidence,
            aiTechnicalNotes: item.aiTechnicalNotes,
            ocrReferenceNumber: item.ocrReferenceNumber,
            ocrAmountDzd: item.ocrAmountDzd,
            ocrPaymentDate: item.ocrPaymentDate,
          }),
        });

        if (createRes.ok) {
          await removeOfflineViolation(item.localId);
          syncedCount += 1;
        }
      }

      await refreshOfflineCount();
      if (syncedCount > 0) {
        setSyncNotice(
          `تمت مزامنة ${syncedCount} ملفات محلية من IndexedDB إلى قاعدة بيانات PostGIS تلقائياً.`,
        );
        await loadViolations();
      }
    } finally {
      setSyncingOffline(false);
    }
  }, [isOnline, user, syncingOffline, getIdToken, refreshOfflineCount, loadViolations]);

  useEffect(() => {
    if (isOnline && user && pendingOfflineCount > 0) {
      void syncOfflineReportsNow();
    }
  }, [isOnline, user, pendingOfflineCount, syncOfflineReportsNow]);

  const filteredViolations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return violations.filter((item) => {
      if (selectedWilaya !== 'all' && item.wilayaCode !== selectedWilaya) {
        return false;
      }
      if (utilityFilter !== 'all' && item.utilityType !== utilityFilter) {
        return false;
      }
      if (onlyContradictions && !item.directiveContradiction) {
        return false;
      }
      if (q) {
        const haystack = [
          item.caseCode,
          item.wilayaName,
          item.commune,
          item.agencyName,
          item.receiptNumber,
          item.meterReference,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [
    violations,
    selectedWilaya,
    utilityFilter,
    onlyContradictions,
    searchQuery,
  ]);

  const metrics = useMemo(
    () => computeDashboardMetrics(filteredViolations),
    [filteredViolations],
  );

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleOpenComplaintForViolation = (violation: ViolationItem) => {
    setDrawerViolation(null);
    setClassActionDraft(null);
    setComplaintViolation(violation);
    setActiveTab('complaint');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleLaunchClassActionDossier = (
    cluster: ClassActionCluster,
    matchedViolations: ViolationItem[],
  ) => {
    setClassActionDraft({ cluster, violations: matchedViolations });
    setActiveTab('complaint');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleViolationCreated = (created: ViolationItem) => {
    setViolations((prev) => [created, ...prev]);
    setDrawerViolation(created);
    setActiveTab('dashboard');
    void loadViolations();
  };

  const handleLifecycleUpdated = (updated: ViolationItem) => {
    setViolations((prev) =>
      prev.map((v) => (v.id === updated.id ? updated : v)),
    );
    setDrawerViolation(updated);
    void loadViolations();
  };

  const handleComplaintSaved = (
    violationId: number,
    recipientTarget: ComplaintRecipientTarget,
  ) => {
    const nextStatus =
      recipientTarget === 'distribution_director'
        ? 'complaint_filed'
        : 'escalated_mediator';
    setViolations((prev) =>
      prev.map((v) =>
        v.id === violationId
          ? { ...v, status: nextStatus, lifecycleStatus: 'COMPLAINT_SENT' }
          : v,
      ),
    );
    void loadViolations();
  };

  const handleResetFilters = () => {
    setSelectedWilaya('all');
    setUtilityFilter('all');
    setOnlyContradictions(false);
    setSearchQuery('');
  };

  return (
    <div className="min-h-screen bg-[#0f172a] text-slate-100">
      <TopBar activeTab={activeTab} onSelectTab={handleSelectTab} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Offline-First PWA Status & Sync Strip */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#1e293b]/70 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 font-semibold ${
                isOnline ? 'text-emerald-400' : 'text-amber-300'
              }`}
            >
              {isOnline ? (
                <Wifi className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>
                {isOnline
                  ? 'متصل — المزامنة الفورية مع PostGIS مفعّلة'
                  : 'وضع دون اتصال (Offline PWA) — التوثيق محفوظ في IndexedDB'}
              </span>
            </span>

            {pendingOfflineCount > 0 && (
              <span className="font-mono-tabular font-bold text-amber-300">
                · {pendingOfflineCount} تقارير بانتظار المزامنة
              </span>
            )}

            {pendingOfflineCount > 0 && isOnline && user && (
              <button
                type="button"
                onClick={() => void syncOfflineReportsNow()}
                disabled={syncingOffline}
                className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3 w-3 ${syncingOffline ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{syncingOffline ? 'جاري المزامنة...' : 'مزامنة الآن'}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton />
          </div>
        </div>

        {syncNotice && (
          <div
            role="status"
            className="no-print flex items-center justify-between gap-4 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-300"
          >
            <span>{syncNotice}</span>
            <button
              type="button"
              onClick={() => setSyncNotice(null)}
              className="font-bold text-emerald-200 hover:text-white"
            >
              إغلاق
            </button>
          </div>
        )}

        {authError && (
          <div
            role="alert"
            className="no-print flex items-center justify-between gap-4 rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-3 text-xs text-amber-200"
          >
            <span>{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              className="font-bold text-amber-300 hover:text-white"
            >
              إغلاق
            </button>
          </div>
        )}

        {fetchError && (
          <div
            role="alert"
            className="no-print flex items-center justify-between gap-4 rounded-xl border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs text-red-200"
          >
            <span>{fetchError}</span>
            <button
              type="button"
              onClick={() => void loadViolations()}
              className="rounded-md bg-red-500/20 px-3 py-1 font-bold text-red-200 hover:bg-red-500/30"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        <DirectiveBanner />

        {activeTab === 'dashboard' && (
          <>
            <KpiStrip metrics={metrics} loading={loading} />

            <ViolationMap
              violations={filteredViolations}
              clusters={clusters}
              selectedWilaya={selectedWilaya}
              onSelectWilaya={setSelectedWilaya}
              selectedViolationId={drawerViolation?.id ?? null}
              onSelectViolation={setDrawerViolation}
            />

            <ViolationsTable
              violations={filteredViolations}
              loading={loading}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              utilityFilter={utilityFilter}
              onUtilityFilterChange={setUtilityFilter}
              onlyContradictions={onlyContradictions}
              onToggleContradictions={setOnlyContradictions}
              onInspectViolation={setDrawerViolation}
              onGenerateComplaint={handleOpenComplaintForViolation}
              onResetFilters={handleResetFilters}
            />
          </>
        )}

        {activeTab === 'logger' && (
          <EvidenceLogger
            isOnline={isOnline}
            pendingOfflineCount={pendingOfflineCount}
            onViolationCreated={handleViolationCreated}
            onGenerateDraftComplaint={handleOpenComplaintForViolation}
            onOfflineQueued={() => void refreshOfflineCount()}
          />
        )}

        {activeTab === 'accountability' && (
          <div className="space-y-6">
            <ClusterEscalationPanel
              clusters={classActionClusters}
              allViolations={violations}
              onLaunchClassActionDossier={handleLaunchClassActionDossier}
            />

            <AgencyLeaderboard
              agencies={agencyLeaderboard}
              loading={loading}
            />
          </div>
        )}

        {activeTab === 'complaint' && (
          <ComplaintGenerator
            violations={violations}
            selectedViolation={complaintViolation}
            classActionDraft={classActionDraft}
            onClearClassAction={() => setClassActionDraft(null)}
            onSelectViolation={(v) => {
              setClassActionDraft(null);
              setComplaintViolation(v);
            }}
            onComplaintSaved={handleComplaintSaved}
          />
        )}
      </main>

      <footer className="no-print border-t border-slate-800/80 py-6 text-center text-xs text-slate-500">
        وثّق DZ — منصة مدنية مستقلة للتوثيق الجنائي وتدقيق انقطاعات المرافق العمومية في الجزائر وفق التعليمات الوزارية النافذة
      </footer>

      <EvidenceDrawer
        violation={drawerViolation}
        onClose={() => setDrawerViolation(null)}
        onCreateComplaint={handleOpenComplaintForViolation}
        onLifecycleUpdated={handleLifecycleUpdated}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <WathiqDashboardApp />
    </AuthProvider>
  );
}
