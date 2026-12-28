"use client";

import { useEffect, useState } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";

type SavedPoint = { id: string; name: string; lat: number; lng: number; category?: string };
type FlightPin = { id: number; place: string; lat?: number; lng?: number; date: string; duration: number };
const POINTS_KEY = "skylog-ai-map-points-v1";
const FLIGHTS_KEY = "skylog-ai-flights-v1";
const CENTER: [number, number] = [52.1, 19.4];

function ResizeMap() {
  const map = useMap();
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => map.invalidateSize({ pan: false }));
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(map.getContainer().parentElement ?? map.getContainer());
    return () => { window.cancelAnimationFrame(frame); observer.disconnect(); };
  }, [map]);
  return null;
}

export default function DashboardMap({ onOpen }: { onOpen: () => void }) {
  const [points, setPoints] = useState<SavedPoint[]>([]);
  const [flights, setFlights] = useState<FlightPin[]>([]);
  const [layer, setLayer] = useState<"street" | "satellite">("street");

  useEffect(() => {
    const readPoints = () => {
      try {
        const raw = window.localStorage.getItem(POINTS_KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) setPoints(parsed.filter((item): item is SavedPoint =>
          !!item && typeof item === "object" &&
          typeof item.id === "string" && typeof item.name === "string" &&
          typeof item.lat === "number" && Number.isFinite(item.lat) &&
          typeof item.lng === "number" && Number.isFinite(item.lng)
        ));
        const flightRaw = window.localStorage.getItem(FLIGHTS_KEY);
        const flightData: unknown = flightRaw ? JSON.parse(flightRaw) : [];
        if (Array.isArray(flightData)) setFlights(flightData.filter((item): item is FlightPin =>
          !!item && typeof item === "object" && typeof item.id === "number" &&
          typeof item.place === "string" && typeof item.date === "string" &&
          Number.isFinite(item.duration) && Number.isFinite(item.lat) && Number.isFinite(item.lng)
        ));
      } catch { setPoints([]); }
    };
    readPoints();
    window.addEventListener("focus", readPoints);
    window.addEventListener("storage", readPoints);
    return () => { window.removeEventListener("focus", readPoints); window.removeEventListener("storage", readPoints); };
  }, []);

  const colors: Record<string, string> = {
    start: "#238ff0", landing: "#35c99a", photo: "#b28cff", other: "#f0a64b"
  };

  return (
    <div className="dashboard-map-wrap">
      <div className="dashboard-map-controls">
        <span>{points.length} punktów · {flights.length} lotów GPS</span>
        <div className="map-layer-switch" role="group" aria-label="Rodzaj mapy na pulpicie">
          <button type="button" className={layer === "street" ? "active" : ""} aria-pressed={layer === "street"} onClick={() => setLayer("street")}>Mapa</button>
          <button type="button" className={layer === "satellite" ? "active" : ""} aria-pressed={layer === "satellite"} onClick={() => setLayer("satellite")}>Satelita</button>
        </div>
      </div>
      <div className="dashboard-live-map">
        <MapContainer center={CENTER} zoom={6} minZoom={5} maxZoom={18}
          maxBounds={[[48.5, 13.5], [56.5, 25.5]]} maxBoundsViscosity={0.75}
          scrollWheelZoom={false} dragging={true} zoomControl={true}
          style={{ height: "100%", width: "100%" }}>
          <ResizeMap />
          <TileLayer key={layer}
            attribution={layer === "satellite" ? 'Tiles &copy; Esri, Maxar, Earthstar Geographics' : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}
            url={layer === "satellite"
              ? "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"} />
          {points.map(point => <CircleMarker key={point.id} center={[point.lat, point.lng]}
            radius={7} pathOptions={{ color: "#d9efff", weight: 2, fillColor: colors[point.category ?? "other"] ?? colors.other, fillOpacity: 0.95 }}>
            <Popup><b>{point.name}</b><br />{point.lat.toFixed(5)}, {point.lng.toFixed(5)}</Popup>
          </CircleMarker>)}
          {flights.map(flight => <CircleMarker key={"flight-" + flight.id} center={[flight.lat as number, flight.lng as number]}
            radius={8} pathOptions={{ color: "#e7f8ff", weight: 2, fillColor: "#20c7e8", fillOpacity: 0.95 }}>
            <Popup><b>Lot: {flight.place}</b><br />{flight.date} · {flight.duration} min</Popup>
          </CircleMarker>)}
        </MapContainer>
      </div>
      <div className="dashboard-map-footer">
        <span>{points.length || flights.length ? "Zapisane lokalizacje i loty GPS" : "Brak punktów i lotów z GPS."}</span>
        <button type="button" className="text-button" onClick={onOpen}>Otwórz pełną mapę ↗</button>
      </div>
    </div>
  );
}
