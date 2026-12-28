"use client";

import { useEffect, useState } from "react";
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents, Popup } from "react-leaflet";
import type { LatLng } from "leaflet";

type SavedPoint = { id: string; name: string; lat: number; lng: number; createdAt: string };
const POINTS_KEY = "skylog-ai-map-points-v1";
const POLAND_CENTER: [number, number] = [52.1, 19.4];

function MapClickHandler({ onPick }: { onPick: (point: LatLng) => void }) {
  useMapEvents({ click(event) { onPick(event.latlng); } });
  return null;
}

function LocateControl({ position }: { position: [number, number] | null }) {
  const map = useMap();
  useEffect(() => { if (position) map.flyTo(position, 13, { duration: 1.2 }); }, [map, position]);
  return null;
}

export default function MapPanel() {
  const [points, setPoints] = useState<SavedPoint[]>([]);
  const [ready, setReady] = useState(false);
  const [picked, setPicked] = useState<[number, number] | null>(null);
  const [name, setName] = useState("");
  const [myPosition, setMyPosition] = useState<[number, number] | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(POINTS_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) setPoints(parsed as SavedPoint[]);
      }
    } catch { setMessage("Nie udało się odczytać zapisanych punktów."); }
    finally { setReady(true); }
  }, []);

  useEffect(() => {
    if (ready) window.localStorage.setItem(POINTS_KEY, JSON.stringify(points));
  }, [points, ready]);

  function locateMe() {
    if (!navigator.geolocation) { setMessage("Ta przeglądarka nie udostępnia lokalizacji."); return; }
    setMessage("Pobieranie lokalizacji…");
    navigator.geolocation.getCurrentPosition(
      result => { setMyPosition([result.coords.latitude, result.coords.longitude]); setMessage("Pokazano Twoją pozycję. Sprawdź dokładność GPS."); },
      () => setMessage("Nie udało się pobrać lokalizacji. Sprawdź uprawnienia GPS."),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }
    );
  }

  function savePoint() {
    const clean = name.trim();
    if (!picked || !clean) return;
    setPoints(current => [{ id: crypto.randomUUID(), name: clean, lat: picked[0], lng: picked[1], createdAt: new Date().toISOString() }, ...current]);
    setPicked(null);
    setName("");
    setMessage("Punkt zapisany lokalnie na tym urządzeniu.");
  }

  function removePoint(id: string) {
    setPoints(current => current.filter(point => point.id !== id));
    setMessage("Punkt usunięty.");
  }

  return (
    <section className="map-workspace">
      <div className="map-toolbar">
        <div><b>Mapa Polski</b><small>Wybierz miejsce na mapie, aby dodać punkt operacyjny.</small></div>
        <button type="button" className="secondary-button map-locate" onClick={locateMe}>◎ Moja pozycja</button>
      </div>
      {picked && <form className="map-add-form" onSubmit={event => { event.preventDefault(); savePoint(); }}>
        <div><b>Nowy punkt</b><small>{picked[0].toFixed(5)}, {picked[1].toFixed(5)}</small></div>
        <input aria-label="Nazwa punktu" value={name} onChange={event => setName(event.target.value)} placeholder="np. Miejsce startu" maxLength={80} required />
        <button className="primary-button compact" type="submit">Zapisz punkt</button>
        <button className="secondary-button compact" type="button" onClick={() => setPicked(null)}>Anuluj</button>
      </form>}
      {message && <div className="map-message" role="status">{message}</div>}
      <div className="live-map">
        <MapContainer center={POLAND_CENTER} zoom={6} minZoom={5} maxZoom={18} maxBounds={[[48.5, 13.5], [56.5, 25.5]]} maxBoundsViscosity={0.75} scrollWheelZoom>
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>' url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" />
          <MapClickHandler onPick={point => { setPicked([point.lat, point.lng]); setName(""); }} />
          <LocateControl position={myPosition} />
          {myPosition && <CircleMarker center={myPosition} radius={8} pathOptions={{ color: "#b8e6ff", fillColor: "#299cff", fillOpacity: 0.95, weight: 3 }}><Popup>Twoja aktualna pozycja GPS</Popup></CircleMarker>}
          {points.map(point => <CircleMarker key={point.id} center={[point.lat, point.lng]} radius={7} pathOptions={{ color: "#a9eaff", fillColor: "#238ff0", fillOpacity: 0.95, weight: 2 }}><Popup><div className="map-popup"><b>{point.name}</b><span>{point.lat.toFixed(5)}, {point.lng.toFixed(5)}</span><button type="button" onClick={() => removePoint(point.id)}>Usuń punkt</button></div></Popup></CircleMarker>)}
        </MapContainer>
      </div>
      <div className="map-footer"><span><i className="map-dot" /> {points.length} zapisanych punktów</span><span>Podkład: CARTO Dark / OpenStreetMap</span></div>
      <div className="map-points-list">
        <div className="map-list-heading"><b>Zapisane punkty</b><small>Widoczne tylko na tym urządzeniu</small></div>
        {points.length ? points.map(point => <div className="map-point-row" key={point.id}><span className="map-point-symbol">⌖</span><div><b>{point.name}</b><small>{point.lat.toFixed(5)}, {point.lng.toFixed(5)}</small></div><button type="button" className="row-action danger" onClick={() => removePoint(point.id)}>Usuń</button></div>) : <div className="empty-state">Brak punktów. Kliknij wybrane miejsce na mapie, aby dodać pierwszy punkt.</div>}
      </div>
      <p className="map-disclaimer">Mapa służy do planowania i zapisywania miejsc. Nie przedstawia aktualnych stref geograficznych ani zezwoleń na lot. Przed każdym lotem sprawdź obowiązujące ograniczenia w oficjalnych źródłach PAŻP.</p>
    </section>
  );
}
