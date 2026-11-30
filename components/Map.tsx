"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

const SAT_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const OSM_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

const pinHtml = (color: string) =>
  `<div style="width:28px;height:28px;transform:translateY(2px)"><svg viewBox="0 0 24 24" width="28" height="28" fill="${color}" stroke="white" stroke-width="1.5"><path d="M12 22s8-6.5 8-12a8 8 0 1 0-16 0c0 5.5 8 12 8 12Z"/><circle cx="12" cy="10" r="2.8" fill="white"/></svg></div>`;

export function MapPicker({
  latitude,
  longitude,
  radius,
  onChange,
  height = 340,
}: {
  latitude: number;
  longitude: number;
  radius: number;
  onChange?: (lat: number, lng: number) => void;
  height?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const markerRef = useRef<import("leaflet").Marker | null>(null);
  const circleRef = useRef<import("leaflet").Circle | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current) return;

      const map = L.map(containerRef.current, {
        center: [latitude, longitude],
        zoom: 16,
        scrollWheelZoom: true,
      });
      const sat = L.tileLayer(SAT_URL, {
        maxZoom: 19,
        attribution: "&copy; Esri World Imagery",
      });
      const osm = L.tileLayer(OSM_URL, {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap",
      });
      sat.addTo(map);
      L.control.layers({ "Satelit (Esri)": sat, "Jalan (OSM)": osm }).addTo(map);

      const marker = L.marker([latitude, longitude], {
        draggable: true,
        icon: L.divIcon({ className: "", html: pinHtml("#047857"), iconSize: [28, 28], iconAnchor: [14, 26] }),
      }).addTo(map);

      const circle = L.circle([latitude, longitude], {
        radius,
        color: "#2563eb",
        weight: 2,
        dashArray: "7 6",
        fillColor: "#3b82f6",
        fillOpacity: 0.12,
      }).addTo(map);

      const move = (lat: number, lng: number) => {
        marker.setLatLng([lat, lng]);
        circle.setLatLng([lat, lng]);
        onChangeRef.current?.(lat, lng);
      };
      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        move(pos.lat, pos.lng);
      });
      map.on("click", (e: import("leaflet").LeafletMouseEvent) => {
        move(e.latlng.lat, e.latlng.lng);
      });

      mapRef.current = map;
      markerRef.current = marker;
      circleRef.current = circle;
      setTimeout(() => map.invalidateSize(), 150);
      cleanup = () => map.remove();
    })();

    return () => {
      cancelled = true;
      cleanup?.();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    mapRef.current?.setView([latitude, longitude]);
    markerRef.current?.setLatLng([latitude, longitude]);
    circleRef.current?.setLatLng([latitude, longitude]);
  }, [latitude, longitude]);

  useEffect(() => {
    circleRef.current?.setRadius(radius);
  }, [radius]);

  return (
    <div
      ref={containerRef}
      style={{ height }}
      className="z-0 w-full overflow-hidden rounded-xl border border-slate-200"
    />
  );
}

export function MiniMap({
  latitude,
  longitude,
  radius = 80,
  office,
  height = 200,
}: {
  latitude: number;
  longitude: number;
  radius?: number;
  office?: { lat: number; lng: number } | null;
  height?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current) return;
      const map = L.map(containerRef.current, {
        center: [latitude, longitude],
        zoom: 17,
        scrollWheelZoom: false,
        attributionControl: false,
      });
      L.tileLayer(SAT_URL, { maxZoom: 19 }).addTo(map);
      L.marker([latitude, longitude], {
        icon: L.divIcon({ className: "", html: pinHtml("#e11d48"), iconSize: [28, 28], iconAnchor: [14, 26] }),
      }).addTo(map);
      if (office) {
        L.marker([office.lat, office.lng], {
          icon: L.divIcon({ className: "", html: pinHtml("#047857"), iconSize: [28, 28], iconAnchor: [14, 26] }),
        }).addTo(map);
        L.polyline(
          [
            [latitude, longitude],
            [office.lat, office.lng],
          ],
          { color: "#e11d48", dashArray: "4 5", weight: 2 },
        ).addTo(map);
        L.circle([office.lat, office.lng], {
          radius,
          color: "#2563eb",
          weight: 1.5,
          dashArray: "5 5",
          fillColor: "#3b82f6",
          fillOpacity: 0.12,
        }).addTo(map);
      }
      setTimeout(() => map.invalidateSize(), 120);
      cleanup = () => map.remove();
    })();
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [latitude, longitude, radius, office]);

  return (
    <div
      ref={containerRef}
      style={{ height }}
      className="z-0 w-full overflow-hidden rounded-xl border border-slate-200"
    />
  );
}
