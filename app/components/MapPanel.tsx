"use client";

import { useEffect, useMemo, useState } from "react";
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents, Popup } from "react-leaflet";
import type { LatLng } from "leaflet";

type PointCategory = "start" | "landing" | "photo" | "other";
type PlaceResult = { id: string; label: string; lat: number; lng: number; };
type SavedPoint = { id: string; name: string; lat: number; lng: number; category: PointCategory; createdAt: string };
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
  const [tileFallback, setTileFallback] = useState(true);
  const [tileError, setTileError] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(POINTS_KEY);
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
      let results: PlaceResult[] = [];
      const photonParams = new URLSearchParams({ q: query, limit: "6", lang: "pl", lat: "52.1", lon: "19.4" });
      try {
        const response = await fetch(`https://photon.komoot.io/api/?${photonParams.toString()}`, {
          headers: { Accept: "application/json" },
        });
        if (!response.ok) throw new Error("Photon unavailable");
        const data: unknown = await response.json();
        if (!data || typeof data !== "object" || !("features" in data) || !Array.isArray(data.features)) {
          throw new Error("Invalid Photon response");
        }
        results = data.features.flatMap((feature: unknown, index: number): PlaceResult[] => {
          if (!feature || typeof feature !== "object" || !("geometry" in feature) || !("properties" in feature)) return [];
          const geometry = feature.geometry;
          const properties = feature.properties;
          if (!geometry || typeof geometry !== "object" || !("coordinates" in geometry) || !Array.isArray(geometry.coordinates)) return [];
          const [lng, lat] = geometry.coordinates;
          if (typeof lat !== "number" || typeof lng !== "number" || lat < 48.5 || lat > 56.5 || lng < 13.5 || lng > 25.5) return [];
          const props = properties && typeof properties === "object" ? properties as Record<string, unknown> : {};
          const label = [props.name, props.street, props.housenumber, props.postcode, props.city, props.state]
            .filter((part): part is string => typeof part === "string" && part.length > 0)
            .filter((part, position, all) => all.indexOf(part) === position)
            .join(", ");
          return label ? [{ id: `photon-${index}-${label}`, label, lat, lng }] : [];
        });
      } catch {
        const nominatimParams = new URLSearchParams({
          q: query, format: "jsonv2", limit: "6", country: "Poland",
          viewbox: "13.5,56.5,25.5,48.5", bounded: "1",
        });
        const response = await fetch(`https://nominatim.openstreetmap.org/search?${nominatimParams.toString()}`, {
          headers: { Accept: "application/json" },
        });
        if (!response.ok) throw new Error("Geocoding providers unavailable");
        const data: unknown = await response.json();
        if (!Array.isArray(data)) throw new Error("Invalid fallback response");
        results = data.flatMap((item: unknown, index: number): PlaceResult[] => {
          if (!item || typeof item !== "object") return [];
          const place = item as Record<string, unknown>;
          const lat = Number(place.lat);
          const lng = Number(place.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 48.5 || lat > 56.5 || lng < 13.5 || lng > 25.5) return [];
          const label = typeof place.display_name === "string" ? place.display_name.split(",").slice(0, 4).join(", ") : query;
          return [{ id: `nominatim-${index}-${label}`, label, lat, lng }];
        });
      }
      setSearchResults(results);
      if (!results.length) setMessage("Nie znaleziono miejsc w Polsce. Spróbuj podać pełniejszą nazwę.");
    } catch {
      setMessage("Wyszukiwarka jest chwilowo niedostępna. Spróbuj ponownie za moment.");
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
        <button type="button" className="secondary-button map-locate" onClick={locateMe}>◎ Moja pozycja</button>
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
            key={tileFallback ? "osm-fallback" : "carto-dark"}
            attribution={tileFallback
              ? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'}
            url={tileFallback
              ? "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              : "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png"}
            eventHandlers={{
              tileerror: () => {
                if (!tileFallback) setTileFallback(true);
                else setTileError(true);
              },
              tileload: () => setTileError(false),
            }}
          />
          <MapClickHandler onPick={point => { setPicked([point.lat, point.lng]); setName(""); }} />
          <LocateControl position={focusPosition} />
          {myPosition && <CircleMarker center={myPosition} radius={8} pathOptions={{ color: "#b8e6ff", fillColor: "#299cff", fillOpacity: 0.95, weight: 3 }}><Popup>Twoja aktualna pozycja GPS</Popup></CircleMarker>}
          {visiblePoints.map(point => <CircleMarker key={point.id} center={[point.lat, point.lng]} radius={7} pathOptions={{ color: "#d7eaff", fillColor: categoryColor(point.category), fillOpacity: 0.95, weight: 2 }}><Popup><div className="map-popup"><b>{point.name}</b><span>{categoryLabel(point.category)}</span><span>{point.lat.toFixed(5)}, {point.lng.toFixed(5)}</span><button type="button" onClick={() => removePoint(point.id)}>Usuń punkt</button></div></Popup></CircleMarker>)}
        </MapContainer>
      </div>
      {tileError && <div className="map-message" role="status">Nie udało się pobrać mapy z serwerów kafelków. Sprawdź połączenie internetowe lub spróbuj ponownie.</div>}
      {tileFallback && !tileError && <div className="map-message" role="status">Używam zapasowego podkładu OpenStreetMap.</div>}
      <div className="map-footer"><span><i className="map-dot" /> {points.length} zapisanych punktów</span><span>Podkład: {tileFallback ? "OpenStreetMap" : "CARTO Dark"}</span></div>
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
