import L from 'leaflet';
import { Layers, MapPin } from 'lucide-react';
import { useEffect, useRef } from 'react';
import {
  ALGERIAN_WILAYAS,
  formatDzd,
  getUtilityLabelAr,
  type SpatialCluster,
  type ViolationItem,
} from '../utils/auditRules';

interface ViolationMapProps {
  violations: ViolationItem[];
  clusters: SpatialCluster[];
  selectedWilaya: string;
  onSelectWilaya: (wilayaCode: string) => void;
  selectedViolationId: number | null;
  onSelectViolation: (violation: ViolationItem) => void;
}

const FEATURED_WILAYA_CODES = ['43', '25', '19', '16', '31'];

export function ViolationMap({
  violations,
  clusters,
  selectedWilaya,
  onSelectWilaya,
  selectedViolationId,
  onSelectViolation,
}: ViolationMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectViolationRef = useRef(onSelectViolation);
  onSelectViolationRef.current = onSelectViolation;

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) {
      return;
    }

    const map = L.map(mapContainerRef.current, {
      center: [36.15, 4.35],
      zoom: 6,
      minZoom: 5,
      maxZoom: 16,
      zoomControl: true,
    });

    // OpenStreetMap tiles rendered with dark cartographic CSS filter (no API key required)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    // Subtle Algeria geographic reference bounding polygon so map stays informative offline
    const algeriaNorthernOutline: [number, number][] = [
      [35.1, -2.2],
      [36.8, 1.2],
      [36.9, 8.6],
      [34.6, 8.2],
      [33.4, 5.8],
      [32.1, 2.5],
      [32.9, -1.6],
    ];
    L.polygon(algeriaNorthernOutline, {
      color: '#334155',
      weight: 1,
      dashArray: '4 4',
      fillColor: '#1e293b',
      fillOpacity: 0.28,
      interactive: false,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Fly to selected Wilaya when filter changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (selectedWilaya === 'all') {
      map.setView([36.15, 4.35], 6, { animate: true });
      return;
    }

    const preset = ALGERIAN_WILAYAS.find((w) => w.code === selectedWilaya);
    if (preset) {
      map.setView([preset.latitude, preset.longitude], 10, { animate: true });
    }
  }, [selectedWilaya]);

  // Render PostGIS ST_ClusterDBSCAN heatmap circles and individual violation markers
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;

    group.clearLayers();

    // 1. PostGIS spatial hotspot heat circles
    for (const cluster of clusters) {
      const heatColor =
        cluster.recentPaymentCuts > 0 ? '#ef4444' : '#f59e0b';
      const radiusMeters = Math.min(48000, 14000 + cluster.violationCount * 6500);

      L.circle([cluster.centerLat, cluster.centerLng], {
        radius: radiusMeters,
        color: heatColor,
        weight: 1,
        opacity: 0.45,
        fillColor: heatColor,
        fillOpacity: 0.16,
        interactive: false,
      }).addTo(group);

      L.circle([cluster.centerLat, cluster.centerLng], {
        radius: radiusMeters * 0.48,
        color: heatColor,
        weight: 0,
        fillColor: heatColor,
        fillOpacity: 0.24,
        interactive: false,
      }).addTo(group);
    }

    // 2. Individual violation markers
    for (const item of violations) {
      const isRecentCut = item.daysSincePayment < 15;
      const isSelected = item.id === selectedViolationId;
      const markerColor = isRecentCut
        ? '#ef4444'
        : item.directiveContradiction
          ? '#f59e0b'
          : '#10b981';

      const marker = L.circleMarker([item.latitude, item.longitude], {
        radius: isSelected ? 10 : 7,
        color: isSelected ? '#ffffff' : '#0f172a',
        weight: isSelected ? 2.5 : 1.5,
        fillColor: markerColor,
        fillOpacity: 0.95,
      });

      marker.bindTooltip(
        `<div dir="rtl" style="font-family:Cairo,sans-serif;font-size:12px;">
          <strong>${item.wilayaName} — ${item.commune}</strong><br/>
          ${getUtilityLabelAr(item.utilityType)} · ${formatDzd(item.estimatedLossDzd)}<br/>
          الدفع قبل ${item.daysSincePayment} يوماً
        </div>`,
        { direction: 'top', offset: [0, -8] },
      );

      marker.on('click', () => {
        onSelectViolationRef.current(item);
      });

      marker.addTo(group);
    }
  }, [violations, clusters, selectedViolationId]);

  const featuredWilayas = ALGERIAN_WILAYAS.filter((w) =>
    FEATURED_WILAYA_CODES.includes(w.code),
  );

  return (
    <section
      aria-label="الخريطة الحرارية المكانية للانتهاكات"
      className="no-print overflow-hidden rounded-xl border border-slate-800 bg-[#1e293b]"
    >
      <div className="flex flex-col gap-3 border-b border-slate-800 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-2.5">
          <Layers className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-100">
            خريطة البؤر الحرارية المكانية (PostGIS)
          </h2>
        </div>

        <div
          role="group"
          aria-label="تصفية سريعة حسب الولاية"
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            onClick={() => onSelectWilaya('all')}
            className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              selectedWilaya === 'all'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            كل الولايات
          </button>
          {featuredWilayas.map((w) => (
            <button
              key={w.code}
              type="button"
              onClick={() => onSelectWilaya(w.code)}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedWilaya === w.code
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {w.nameAr}
            </button>
          ))}
        </div>
      </div>

      <div className="relative isolate z-0">
        <div
          ref={mapContainerRef}
          data-testid="gis-violation-map"
          className="h-[360px] w-full sm:h-[420px]"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 px-4 py-3 text-xs text-slate-300 sm:px-5">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#ef4444]" aria-hidden="true" />
            <span>قطع تعسفي رغم دفع حديث (أقل من 15 يوماً)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#f59e0b]" aria-hidden="true" />
            <span>تناقض مع التعليمة الوزارية</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#10b981]" aria-hidden="true" />
            <span>وصل دفع موثق</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-slate-400">
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="tabular-nums">
            {clusters.length} تجمعات مكانية نشطة · انقر على أي نقطة لمعاينة الأدلة
          </span>
        </div>
      </div>
    </section>
  );
}
