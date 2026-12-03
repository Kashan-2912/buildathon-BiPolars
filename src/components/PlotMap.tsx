"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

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

  useEffect(() => {
    if (!containerRef.current) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const defaultCenter: [number, number] = [30.073, 71.192];
    const map = L.map(containerRef.current, {
      center: defaultCenter,
      zoom: 14,
      zoomControl: true,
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
        color: "#0F5C7A",
        weight: 2.5,
        fillColor: "#0F5C7A",
        fillOpacity: 0.22,
      }).addTo(map);
      poly.bindPopup(`<b>Plot ${plotCode}</b><br/>${district}`);
      latLngs.forEach((ll) => bounds.extend(ll));
    }

    for (const pin of photoPins) {
      const color =
        pin.distance_band === "ok"
          ? "#166534"
          : pin.distance_band === "warn"
            ? "#9A5B13"
            : "#B42318";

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
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 16 });
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [geomGeojson, plotCode, district, photoPins]);

  return (
    <div className="overflow-hidden rounded-xl border border-[#1A1D1F]/10 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="flex items-center justify-between border-b border-[#1A1D1F]/8 px-4 py-3">
        <span className="text-sm font-medium text-[#1A1D1F]">
          Plot boundary and photo GPS
        </span>
        <span className="font-mono-code tabular text-xs text-[#717780]">
          {plotCode} · {district}
        </span>
      </div>
      <div ref={containerRef} className="h-56 w-full bg-[#F0EDE6]" />
    </div>
  );
}
