"use client";

import { useEffect, useMemo, useState } from "react";
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents, Popup } from "react-leaflet";
import type { LatLng } from "leaflet";

type PointCategory = "start" | "landing" | "photo" | "other";
type PlaceResult = { id: string; label: string; lat: number; lng: number; };
type SavedPoint = { id: string; name: string; lat: number; lng: number; category: PointCategory; createdAt: string };
type FlightReference = { id: number; place: string; date: string; duration: number; status: string; lat?: number; lng?: number };
const FLIGHTS_KEY = "skylog-ai-flights-v1";
const MAP_FOCUS_KEY = "skylog-ai-map-focus-v1";
function normalizePlace(value: string) { return value.trim().toLocaleLowerCase("pl-PL").replace(/[.,]/g, "").replace(/\s+/g, " "); }
const POINTS_KEY = "skylog-ai-map-points-v1";
const POLAND_CENTER: [number, number] = [52.1, 19.4];
const CATEGORIES: { id: PointCategory; label: string; color: string }[] = [
  { id: "start", label: "Miejsce startu", color: "#238ff0" },
  { id: "landing", label: "Miejsce lądowania", color: "#35c99a" },
  { id: "photo", label: "Lokalizacja fotograficzna", color: "#b28cff" },
  { id: "other", label: "Inne miejsce", color: "#f0a64b" },
];

function isSavedPoint(value: unknown): value is SavedPoint {
  if (!value || typeof value !== "object") return false;
  const point = value as Record<string, unknown>;
  return typeof point.id === "string" && typeof point.name === "string" &&
    typeof point.lat === "number" && Number.isFinite(point.lat) &&
    typeof point.lng === "number" && Number.isFinite(point.lng);
}

function MapClickHandler({ onPick }: { onPick: (point: LatLng) => void }) {
  useMapEvents({ click(event) { onPick(event.latlng); } });
  return null;
}

function MapSizeFix() {
  const map = useMap();
  useEffect(() => {
    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      map.invalidateSize({ pan: false });
      secondFrame = window.requestAnimationFrame(() => map.invalidateSize({ pan: false }));
    });
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    const container = map.getContainer();
    if (container.parentElement) observer.observe(container.parentElement);
    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
      observer.disconnect();
    };
  }, [map]);
  return null;
}

function LocateControl({ position }: { position: [number, number] | null }) {
  const map = useMap();
  useEffect(() => { if (position) map.flyTo(position, 13, { duration: 1.2 }); }, [map, position]);
  return null;
}

export default function MapPanel() {
  const [points, setPoints] = useState<SavedPoint[]>([]);
  const [flights, setFlights] = useState<FlightReference[]>([]);
  const [ready, setReady] = useState(false);
  const [picked, setPicked] = useState<[number, number] | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<PointCategory>("start");
  const [filter, setFilter] = useState<PointCategory | "all">("all");
  const [myPosition, setMyPosition] = useState<[number, number] | null>(null);
  const [focusPosition, setFocusPosition] = useState<[number, number] | null>(null);
  const [message, setMessage] = useState("");
  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState<PlaceResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [mapLayer, setMapLayer] = useState<"street" | "satellite">("street");
  const [tileError, setTileError] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(POINTS_KEY);
      const savedFlights = window.localStorage.getItem(FLIGHTS_KEY);
      if (savedFlights) {
        const parsedFlights: unknown = JSON.parse(savedFlights);
        if (Array.isArray(parsedFlights)) setFlights(parsedFlights.filter((item): item is FlightReference => !!item && typeof item === "object" && typeof item.place === "string" && typeof item.date === "string" && Number.isFinite(item.duration)).map(item => ({ ...item, ...(Number.isFinite(item.lat) && Number.isFinite(item.lng) ? { lat: item.lat, lng: item.lng } : {}) })));
      }
      const pendingFocus = window.localStorage.getItem(MAP_FOCUS_KEY);
      if (pendingFocus) {
        const parsedFocus: unknown = JSON.parse(pendingFocus);
        if (parsedFocus && typeof parsedFocus === "object" && "lat" in parsedFocus && "lng" in parsedFocus && typeof parsedFocus.lat === "number" && typeof parsedFocus.lng === "number") setFocusPosition([parsedFocus.lat, parsedFocus.lng]);
        window.localStorage.removeItem(MAP_FOCUS_KEY);
      }
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setPoints(parsed.filter(isSavedPoint).map(point => ({
            ...point,
            category: CATEGORIES.some(item => item.id === (point as SavedPoint).category)
              ? (point as SavedPoint).category : "other",
            createdAt: typeof point.createdAt === "string" ? point.createdAt : new Date().toISOString(),
          })));
        }
      }
    } catch { setMessage("Nie udało się odczytać zapisanych punktów."); }
    finally { setReady(true); }
  }, []);

  useEffect(() => {
    if (!ready) return;
    try { window.localStorage.setItem(POINTS_KEY, JSON.stringify(points)); }
    catch { setMessage("Brak miejsca na zapis punktów w pamięci przeglądarki."); }
  }, [points, ready]);

  const visiblePoints = useMemo(() => filter === "all" ? points : points.filter(point => point.category === filter), [filter, points]);

  async function searchPlaces(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = searchText.trim();
    if (query.length < 2) {
      setMessage("Wpisz co najmniej 2 znaki nazwy miejscowości lub adresu.");
      return;
    }
    setSearching(true);
    setSearchResults([]);
    setMessage("");
    try {
      const response = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`, { cache: "no-store" });
      const data: unknown = await response.json();
      if (!response.ok || !data || typeof data !== "object" || !("results" in data) || !Array.isArray(data.results)) {
        const errorMessage = data && typeof data === "object" && "error" in data && typeof data.error === "string"
          ? data.error : "Wyszukiwarka jest chwilowo niedostępna.";
        throw new Error(errorMessage);
      }
      const results = data.results as PlaceResult[];
      setSearchResults(results);
      if (!results.length) setMessage("Nie znaleziono miejsc w Polsce. Spróbuj podać pełniejszą nazwę.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Wyszukiwarka jest chwilowo niedostępna.");
    } finally {
      setSearching(false);
    }
  }

  function chooseSearchResult(result: PlaceResult) {
    setFocusPosition([result.lat, result.lng]);
    setSearchResults([]);
    setSearchText(result.label);
    setMessage(`Wybrano: ${result.label}. Możesz teraz dodać punkt na mapie.`);
  }

  function locateMe() {
    if (!navigator.geolocation) { setMessage("Ta przeglądarka nie udostępnia lokalizacji."); return; }
    setMessage("Pobieranie lokalizacji…");
    navigator.geolocation.getCurrentPosition(
      result => { setMyPosition([result.coords.latitude, result.coords.longitude]); setFocusPosition([result.coords.latitude, result.coords.longitude]); setMessage("Pokazano Twoją pozycję. Sprawdź dokładność GPS."); },
      () => setMessage("Nie udało się pobrać lokalizacji. Sprawdź uprawnienia GPS."),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }
    );
  }

  function savePoint() {
    const clean = name.trim();
    if (!picked || !clean) return;
    setPoints(current => [{ id: crypto.randomUUID(), name: clean, lat: picked[0], lng: picked[1], category, createdAt: new Date().toISOString() }, ...current]);
    setPicked(null);
    setName("");
    setCategory("start");
    setMessage("Punkt zapisany lokalnie na tym urządzeniu.");
  }

  function removePoint(id: string) {
    setPoints(current => current.filter(point => point.id !== id));
    setMessage("Punkt usunięty.");
  }

  function categoryLabel(id: PointCategory) {
    return CATEGORIES.find(item => item.id === id)?.label ?? "Inne miejsce";
  }

  function categoryColor(id: PointCategory) {
    return CATEGORIES.find(item => item.id === id)?.color ?? "#f0a64b";
  }

  return (
    <section className="map-workspace">
      <form className="map-search" onSubmit={searchPlaces}>
        <label htmlFor="place-search">Wyszukaj miejscowość lub adres</label>
        <div className="map-search-controls">
          <input id="place-search" value={searchText} onChange={event => setSearchText(event.target.value)} placeholder="np. Siedlce, Ciechanów, ulica…" maxLength={120} />
          <button type="submit" className="primary-button compact" disabled={searching}>{searching ? "Szukam…" : "Szukaj"}</button>
        </div>
        {searchResults.length > 0 && <div className="map-search-results" role="listbox" aria-label="Wyniki wyszukiwania">
          {searchResults.map(result => <button type="button" key={result.id} role="option" aria-selected={false} onClick={() => chooseSearchResult(result)}><b>{result.label}</b><small>{result.lat.toFixed(5)}, {result.lng.toFixed(5)}</small></button>)}
        </div>}
        <small className="map-search-attribution">Wyniki wyszukiwania: Photon / OpenStreetMap.</small>
      </form>
      <div className="map-toolbar">
        <div><b>Mapa Polski</b><small>Wybierz miejsce na mapie, aby dodać punkt operacyjny.</small></div>
        <div className="map-toolbar-actions">
          <div className="map-layer-switch" role="group" aria-label="Rodzaj mapy">
            <button type="button" className={mapLayer === "street" ? "active" : ""} aria-pressed={mapLayer === "street"} onClick={() => { setMapLayer("street"); setTileError(false); }}>Mapa</button>
            <button type="button" className={mapLayer === "satellite" ? "active" : ""} aria-pressed={mapLayer === "satellite"} onClick={() => { setMapLayer("satellite"); setTileError(false); }}>Satelita</button>
          </div>
          <button type="button" className="secondary-button map-locate" onClick={locateMe}>◎ Moja pozycja</button>
        </div>
      </div>
      {picked && <form className="map-add-form" onSubmit={event => { event.preventDefault(); savePoint(); }}>
        <div><b>Nowy punkt</b><small>{picked[0].toFixed(5)}, {picked[1].toFixed(5)}</small></div>
        <input aria-label="Nazwa punktu" value={name} onChange={event => setName(event.target.value)} placeholder="np. Miejsce startu" maxLength={80} required />
        <select aria-label="Kategoria punktu" value={category} onChange={event => setCategory(event.target.value as PointCategory)}>
          {CATEGORIES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <button className="primary-button compact" type="submit">Zapisz punkt</button>
        <button className="secondary-button compact" type="button" onClick={() => setPicked(null)}>Anuluj</button>
      </form>}
      {message && <div className="map-message" role="status">{message}</div>}
      <div className="live-map">
        <MapContainer
          center={POLAND_CENTER}
          zoom={6}
          minZoom={5}
          maxZoom={18}
          maxBounds={[[48.5, 13.5], [56.5, 25.5]]}
          maxBoundsViscosity={0.75}
          scrollWheelZoom
          style={{ height: "100%", width: "100%", minHeight: "350px" }}
        >
          <MapSizeFix />
          <TileLayer
            key={mapLayer}
            attribution={mapLayer === "satellite"
              ? 'Tiles &copy; Esri, Maxar, Earthstar Geographics'
              : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}
            url={mapLayer === "satellite"
              ? "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"}
            eventHandlers={{
              tileerror: () => setTileError(true),
              tileload: () => setTileError(false),
            }}
          />
          <MapClickHandler onPick={point => { setPicked([point.lat, point.lng]); setName(""); }} />
          <LocateControl position={focusPosition} />
          {myPosition && <CircleMarker center={myPosition} radius={8} pathOptions={{ color: "#b8e6ff", fillColor: "#299cff", fillOpacity: 0.95, weight: 3 }}><Popup>Twoja aktualna pozycja GPS</Popup></CircleMarker>}
          {flights.filter(flight => Number.isFinite(flight.lat) && Number.isFinite(flight.lng)).map(flight => <CircleMarker key={"flight-" + flight.id} center={[flight.lat as number, flight.lng as number]} radius={9} pathOptions={{ color: "#e7f8ff", fillColor: "#20c7e8", fillOpacity: 0.95, weight: 2 }}><Popup><div className="map-popup"><b>Lot: {flight.place}</b><span>{flight.date} · {flight.duration} min</span><span>{(flight.lat as number).toFixed(5)}, {(flight.lng as number).toFixed(5)}</span><span>Pozycja GPS zapisana z rejestracją lotu</span></div></Popup></CircleMarker>)}
          {visiblePoints.map(point => {
            const relatedFlights = flights.filter(flight => normalizePlace(flight.place) === normalizePlace(point.name));
            return <CircleMarker key={point.id} center={[point.lat, point.lng]} radius={7} pathOptions={{ color: "#d7eaff", fillColor: categoryColor(point.category), fillOpacity: 0.95, weight: 2 }}><Popup><div className="map-popup"><b>{point.name}</b><span>{categoryLabel(point.category)}</span><span>{point.lat.toFixed(5)}, {point.lng.toFixed(5)}</span>{relatedFlights.length > 0 && <div className="map-related-flights"><b>Powiązane loty ({relatedFlights.length})</b>{relatedFlights.map(flight => <span key={flight.id}>{flight.date} · {flight.duration} min · {flight.status}</span>)}</div>}<button type="button" onClick={() => removePoint(point.id)}>Usuń punkt</button></div></Popup></CircleMarker>;
          })}
        </MapContainer>
      </div>
      {tileError && <div className="map-message" role="status">Nie udało się pobrać mapy z serwerów kafelków. Sprawdź połączenie internetowe lub spróbuj ponownie.</div>}
      <div className="map-footer"><span><i className="map-dot" /> {points.length} zapisanych punktów · {flights.filter(flight => Number.isFinite(flight.lat) && Number.isFinite(flight.lng)).length} lotów z GPS</span><span>Podkład: {mapLayer === "satellite" ? "Satelitarny Esri" : "OpenStreetMap"}</span></div>
      <div className="map-points-list">
        <div className="map-list-heading"><div><b>Zapisane punkty</b><small>Widoczne tylko na tym urządzeniu</small></div>
          <select aria-label="Filtr kategorii punktów" value={filter} onChange={event => setFilter(event.target.value as PointCategory | "all")}><option value="all">Wszystkie kategorie</option>{CATEGORIES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
        </div>
        {visiblePoints.length ? visiblePoints.map(point => <div className="map-point-row" key={point.id}><span className="map-point-symbol" style={{ color: categoryColor(point.category) }}>⌖</span><div><b>{point.name}</b><small>{categoryLabel(point.category)} · {point.lat.toFixed(5)}, {point.lng.toFixed(5)}</small></div><button type="button" className="row-action danger" onClick={() => removePoint(point.id)}>Usuń</button></div>) : <div className="empty-state">{points.length ? "Brak punktów w wybranej kategorii." : "Brak punktów. Kliknij wybrane miejsce na mapie, aby dodać pierwszy punkt."}</div>}
      </div>
      <p className="map-disclaimer">Mapa służy do planowania i zapisywania miejsc. Nie przedstawia aktualnych stref geograficznych ani zezwoleń na lot. Przed każdym lotem sprawdź obowiązujące ograniczenia w oficjalnych źródłach PAŻP.</p>
    </section>
  );
}
