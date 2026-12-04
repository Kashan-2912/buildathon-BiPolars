"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Compass, MapPin } from "lucide-react";

interface PlotMapProps {
  geomGeojson: { type: "Polygon"; coordinates: [number, number][][] } | null;
  plotCode: string;
  district: string;
  photoPins: Array<{
    evidence_id: string;
    lat: number;
    lng: number;
    distance_m: number | null;
    distance_band: string;
  }>;
}

export function PlotMap({
  geomGeojson,
  plotCode,
  district,
  photoPins,
}: PlotMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const geomKey = JSON.stringify(geomGeojson);
  const pinsKey = JSON.stringify(photoPins);
  const hasPolygon = Boolean(geomGeojson?.coordinates?.[0]?.length);

  useEffect(() => {
    if (!containerRef.current) return;

    if (mapRef.current) {
      try {
        mapRef.current.stop();
        mapRef.current.remove();
      } catch {
        // ignore cleanup race during React unmount
      }
      mapRef.current = null;
    }

    const defaultCenter: [number, number] = [30.073, 71.192];
    const map = L.map(containerRef.current, {
      center: defaultCenter,
      zoom: 14,
      zoomControl: true,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
    });
    mapRef.current = map;

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);

    const bounds = L.latLngBounds([]);

    if (geomGeojson?.coordinates?.[0]) {
      const latLngs: [number, number][] = geomGeojson.coordinates[0].map(
        ([lng, lat]) => [lat, lng]
      );
      const poly = L.polygon(latLngs, {
        color: "#0F766E",
        weight: 2.5,
        fillColor: "#0F766E",
        fillOpacity: 0.22,
      }).addTo(map);
      poly.bindPopup(`<b>Plot ${plotCode}</b><br/>${district}`);
      latLngs.forEach((ll) => bounds.extend(ll));
    }

    for (const pin of photoPins) {
      const color =
        pin.distance_band === "ok"
          ? "#059669"
          : pin.distance_band === "warn"
            ? "#D97706"
            : "#DC2626";

      const marker = L.circleMarker([pin.lat, pin.lng], {
        radius: 6,
        color: "#ffffff",
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      }).addTo(map);

      marker.bindPopup(
        `<b>Photo ${pin.evidence_id.slice(0, 10)}</b><br/>Distance: ${
          pin.distance_m !== null ? `${pin.distance_m} m` : "unknown"
        } (${pin.distance_band})`
      );
      bounds.extend([pin.lat, pin.lng]);
    }

    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 16, animate: false });
    }

    return () => {
      try {
        map.stop();
        map.remove();
      } catch {
        // ignore cleanup race during React unmount
      }
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geomKey, plotCode, district, pinsKey]);

  return (
    <div className="cb-pane overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cb-line)] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]">
            <Compass className="h-4 w-4" strokeWidth={1.85} />
          </span>
          <div>
            <div className="text-sm font-semibold text-[var(--cb-text)] leading-tight">
              Plot boundary &amp; photo GPS
            </div>
            <div className="text-[11px] text-[var(--cb-faint)]">
              Georeferenced parcel polygon and EXIF pins
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--cb-well)] px-2.5 py-1 font-mono-code tabular text-[11px] font-medium text-[var(--cb-text)] shadow-[inset_0_0_0_1px_var(--cb-line)]">
            <MapPin className="h-3 w-3 text-[var(--cb-primary-ink)]" strokeWidth={1.85} />
            {plotCode} · {district}
          </span>
          <span className="inline-flex items-center rounded-full bg-[var(--cb-glass-2)] px-2.5 py-1 font-mono-code tabular text-[11px] font-medium text-[var(--cb-muted)] shadow-[inset_0_0_0_1px_var(--cb-line)]">
            {photoPins.length} {photoPins.length === 1 ? "pin" : "pins"}
          </span>
        </div>
      </div>

      <div className="relative">
        <div ref={containerRef} className="h-60 w-full bg-[var(--cb-well)]" />
        {!hasPolygon && (
          <div className="pointer-events-none absolute top-2.5 right-2.5 z-[400] rounded-full bg-[var(--cb-warn-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--cb-warn)] shadow-xs backdrop-blur-sm">
            No parcel polygon stored
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--cb-line)] bg-[var(--cb-surface-2)] px-4 py-2 text-[11px] text-[var(--cb-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs border border-[#0F766E] bg-[#0F766E]/25" />
            Parcel boundary
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#059669] ring-2 ring-white/80" />
            GPS verified
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#D97706] ring-2 ring-white/80" />
            Boundary warn
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#DC2626] ring-2 ring-white/80" />
            Off-plot flag
          </span>
        </div>
        <span className="font-mono-code text-[10px] text-[var(--cb-faint)]">
          WGS84 · OpenStreetMap
        </span>
      </div>
    </div>
  );
}
