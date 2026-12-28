"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Place = { id: string; label: string; lat: number; lng: number };
type Mission = { id: string; title: string; location: string; date: string; start: string };
type Limits = { wind: number; gust: number; visibility: number; precipitation: number };
const LIMITS_KEY = "skylog-ai-weather-limits-v1";
const DEFAULT_LIMITS: Limits = { wind: 8, gust: 10, visibility: 500, precipitation: 30 };
type WeatherData = {
  timezone?: string;
  current: Record<string, number | string | null>;
  hourly: Record<string, Array<number | string | null>>;
  daily: Record<string, Array<number | string | null>>;
};

function numberAt(values: Array<number | string | null> | undefined, index: number) {
  const value = values?.[index];
  return typeof value === "number" ? value : null;
}
function currentNumber(values: Record<string, number | string | null>, key: string) {
  const value = values[key];
  return typeof value === "number" ? value : null;
}
function weatherLabel(code: number | null) {
  if (code === null) return "Brak opisu";
  if (code === 0) return "Bezchmurnie";
  if ([1, 2].includes(code)) return "Małe lub umiarkowane zachmurzenie";
  if (code === 3) return "Pochmurno";
  if ([45, 48].includes(code)) return "Mgła";
  if ([51, 53, 55, 56, 57].includes(code)) return "Mżawka";
  if ([61, 63, 65, 66, 67].includes(code)) return "Deszcz";
  if ([71, 73, 75, 77].includes(code)) return "Śnieg";
  if ([80, 81, 82].includes(code)) return "Przelotne opady";
  if ([85, 86].includes(code)) return "Przelotny śnieg";
  if ([95, 96, 99].includes(code)) return "Burza";
  return "Zmienna pogoda";
}
function windDirection(degrees: number | null) {
  if (degrees === null) return "—";
  return ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(degrees / 45) % 8];
}
function formatHour(value: number | string | null) {
  if (typeof value !== "string") return "—";
  return value.slice(11, 16);
}
function formatDay(value: number | string | null) {
  if (typeof value !== "string") return "—";
  return new Intl.DateTimeFormat("pl-PL", { weekday: "short", day: "numeric", month: "short" }).format(new Date(value + "T12:00:00"));
}

export default function WeatherPanel() {
  const [place, setPlace] = useState("");
  const [selected, setSelected] = useState<Place | null>(null);
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [missionId, setMissionId] = useState("");
  const [limits, setLimits] = useState<Limits>(DEFAULT_LIMITS);
  const [showLimits, setShowLimits] = useState(false);
  const [aircraftName, setAircraftName] = useState("Profil drona nieuzupełniony");
  const [updatedAt, setUpdatedAt] = useState("");
  const lastFetchRef = useRef(0);

  useEffect(() => {
    try {
      const savedMissions: unknown = JSON.parse(localStorage.getItem("skylog-ai-missions-v1") ?? "[]");
      if (Array.isArray(savedMissions)) setMissions(savedMissions.filter((item): item is Mission => !!item && typeof item.id === "string" && typeof item.title === "string" && typeof item.date === "string" && typeof item.start === "string"));
      const savedLimits: unknown = JSON.parse(localStorage.getItem(LIMITS_KEY) ?? "null");
      if (savedLimits && typeof savedLimits === "object") setLimits({ ...DEFAULT_LIMITS, ...(savedLimits as Partial<Limits>) });
      const aircraft: unknown = JSON.parse(localStorage.getItem("skylog-ai-aircraft-v1") ?? "null");
      if (aircraft && typeof aircraft === "object" && typeof (aircraft as { model?: unknown }).model === "string") setAircraftName((aircraft as { model: string }).model);
    } catch { /* safe defaults */ }
  }, []);

  function updateLimit(key: keyof Limits, value: string) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return;
    const next = { ...limits, [key]: parsed };
    setLimits(next);
    try { localStorage.setItem(LIMITS_KEY, JSON.stringify(next)); } catch { /* keep in memory */ }
  }

  const loadWeather = useCallback(async (point: Place) => {
    setLoading(true);
    setError("");
    setSelected(point);
    setPlace(point.label);
    try {
      const response = await fetch("/api/weather?lat=" + encodeURIComponent(String(point.lat)) + "&lon=" + encodeURIComponent(String(point.lng)), { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Błąd pobierania prognozy.");
      setWeather(data as WeatherData);
      lastFetchRef.current = Date.now();
      setUpdatedAt(new Date().toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Nie udało się pobrać pogody.");
      setWeather(null);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const value = query.trim();
    if (value.length < 2) { setSuggestions([]); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const response = await fetch("/api/geocode?q=" + encodeURIComponent(value), { signal: controller.signal });
        const data = await response.json();
        setSuggestions(Array.isArray(data.results) ? data.results as Place[] : []);
      } catch { if (!controller.signal.aborted) setSuggestions([]); }
      finally { if (!controller.signal.aborted) setSearching(false); }
    }, 350);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query]);

  useEffect(() => {
    if (!selected) return;
    const refreshIfDue = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastFetchRef.current >= 10 * 60 * 1000) {
        void loadWeather(selected);
      }
    };
    const interval = window.setInterval(refreshIfDue, 60 * 1000);
    document.addEventListener("visibilitychange", refreshIfDue);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshIfDue);
    };
  }, [selected, loadWeather]);

  const useGps = () => {
    if (!navigator.geolocation) { setError("Ta przeglądarka nie obsługuje lokalizacji GPS."); return; }
    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition(async position => {
      const { latitude: lat, longitude: lng } = position.coords;
      try {
        const response = await fetch("/api/geocode?lat=" + encodeURIComponent(String(lat)) + "&lon=" + encodeURIComponent(String(lng)));
        const data = await response.json();
        const label = typeof data.label === "string" ? data.label : lat.toFixed(5) + ", " + lng.toFixed(5);
        await loadWeather({ id: "gps", label, lat, lng });
      } catch {
        await loadWeather({ id: "gps", label: lat.toFixed(5) + ", " + lng.toFixed(5), lat, lng });
      } finally { setLocating(false); }
    }, reason => {
      setLocating(false);
      setError(reason.code === reason.PERMISSION_DENIED ? "Brak zgody na GPS. Włącz dostęp do lokalizacji lub wyszukaj miejscowość." : "Nie udało się pobrać GPS. Spróbuj ponownie lub wyszukaj miejscowość.");
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  };

  const current = weather?.current;
  const wind = current ? currentNumber(current, "wind_speed_10m") : null;
  const gust = current ? currentNumber(current, "wind_gusts_10m") : null;
  const rain = current ? currentNumber(current, "precipitation") : null;
  const code = current ? currentNumber(current, "weather_code") : null;
  const visibility = numberAt(weather?.hourly.visibility, 0);
  const selectedMission = missions.find(item => item.id === missionId) ?? null;

  useEffect(() => {
    if (!selectedMission) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch("/api/geocode?q=" + encodeURIComponent(selectedMission.location));
        const data = await response.json();
        const match = Array.isArray(data.results) ? data.results[0] : null;
        if (!cancelled && match && typeof match.lat === "number" && typeof match.lng === "number") {
          await loadWeather({ id: String(match.id ?? selectedMission.id), label: String(match.label ?? selectedMission.location), lat: match.lat, lng: match.lng });
        } else if (!cancelled) {
          setError("Nie udało się rozpoznać lokalizacji wybranej misji. Wyszukaj ją ręcznie.");
        }
      } catch {
        if (!cancelled) setError("Nie udało się pobrać pogody dla lokalizacji misji.");
      }
    })();
    return () => { cancelled = true; };
  }, [selectedMission, loadWeather]);
  const missionIndex = useMemo(() => {
    if (!selectedMission || !weather?.hourly.time?.length) return 0;
    const target = new Date(selectedMission.date + "T" + selectedMission.start + ":00").getTime();
    let best = 0, delta = Number.POSITIVE_INFINITY;
    weather.hourly.time.forEach((value, index) => {
      if (typeof value !== "string") return;
      const difference = Math.abs(new Date(value).getTime() - target);
      if (difference < delta) { delta = difference; best = index; }
    });
    return best;
  }, [selectedMission, weather]);
  const assessment = useMemo(() => {
    if (!weather) return null;
    const h = weather.hourly;
    const code = selectedMission ? numberAt(h.weather_code, missionIndex) : currentNumber(weather.current, "weather_code");
    const windValue = selectedMission ? numberAt(h.wind_speed_10m, missionIndex) : currentNumber(weather.current, "wind_speed_10m");
    const gustValue = selectedMission ? numberAt(h.wind_gusts_10m, missionIndex) : currentNumber(weather.current, "wind_gusts_10m");
    const visibilityValue = numberAt(h.visibility, selectedMission ? missionIndex : 0);
    const rainChance = numberAt(h.precipitation_probability, selectedMission ? missionIndex : 0);
    const critical: string[] = [], warnings: string[] = [];
    if (code !== null && [45, 48].includes(code)) critical.push("Prognozowana mgła lub ograniczona widzialność.");
    if (code !== null && [95, 96, 99].includes(code)) critical.push("Prognozowana burza.");
    if (code !== null && [65, 67, 75, 82, 86].includes(code)) critical.push("Prognozowane intensywne opady lub śnieg.");
    if (windValue !== null && windValue > limits.wind) warnings.push("Wiatr " + windValue.toFixed(1) + " m/s przekracza Twój próg " + limits.wind.toFixed(1) + " m/s.");
    if (gustValue !== null && gustValue > limits.gust) warnings.push("Porywy " + gustValue.toFixed(1) + " m/s przekraczają Twój próg " + limits.gust.toFixed(1) + " m/s.");
    if (visibilityValue !== null && visibilityValue < limits.visibility) warnings.push("Widzialność jest niższa od ustawionego minimum.");
    if (rainChance !== null && rainChance >= limits.precipitation) warnings.push("Prawdopodobieństwo opadu wynosi " + rainChance + "%.");
    const level = critical.length || (windValue !== null && windValue > limits.wind * 1.35) || (gustValue !== null && gustValue > limits.gust * 1.25) ? "high" : warnings.length ? "medium" : "good";
    return { level, wind: windValue, gust: gustValue, visibility: visibilityValue, rainChance, critical, warnings };
  }, [weather, selectedMission, missionIndex, limits]);
  const advisory = useMemo(() => {
    if (!assessment) return null;
    if (assessment.level === "high") return { level: "high", title: "Wysokie ryzyko pogodowe", detail: "Prognoza zawiera istotne sygnały ostrzegawcze. Nie traktuj tego wyniku jako zgody na lot." };
    if (assessment.level === "medium") return { level: "medium", title: "Warunki wymagają dodatkowej oceny", detail: "Co najmniej jeden parametr przekracza ustawiony próg operatora. Sprawdź warunki bezpośrednio na miejscu." };
    return { level: "good", title: "Brak wykrytych przekroczeń progów", detail: "To wstępna analiza prognozy. Nie oznacza, że lot jest bezpieczny lub dozwolony." };
  }, [assessment]);

  return <div className="weather-module">
    <div className="weather-search-row">
      <div className="weather-search">
        <label htmlFor="weather-place">Lokalizacja prognozy</label>
        <input id="weather-place" value={query} onChange={event => setQuery(event.target.value)} placeholder="Wpisz miejscowość, np. Ciechanów" autoComplete="off" />
        {suggestions.length > 0 && <div className="weather-suggestions">{suggestions.map(item => <button key={item.id} type="button" onClick={() => { setQuery(""); setSuggestions([]); void loadWeather(item); }}>{item.label}</button>)}</div>}
        {searching && <small>Wyszukiwanie lokalizacji…</small>}
      </div>
      <button className="secondary-button weather-gps" type="button" onClick={useGps} disabled={locating || loading}>{locating ? "Pobieranie GPS…" : "◎ Użyj GPS"}</button>
      {selected && <button className="secondary-button weather-refresh" type="button" onClick={() => void loadWeather(selected)} disabled={loading}>Odśwież teraz</button>}
    </div>
    {error && <div className="weather-error" role="alert">{error}</div>}
    {!weather && !loading && <div className="empty-state">Wyszukaj miejscowość albo użyj GPS, aby pobrać aktualne warunki i prognozę dla miejsca planowanego lotu.</div>}
    {loading && <div className="weather-loading">Pobieranie aktualnej prognozy…</div>}
    {weather && current && <>
      <div className="weather-current-heading"><div><span className="eyebrow">WARUNKI AKTUALNE</span><h2>{place}</h2><p>{weatherLabel(code)} · Aktualizacja {updatedAt} · auto co 10 min</p></div><div className="weather-temperature">{Math.round(currentNumber(current, "temperature_2m") ?? 0)}°</div></div>
      {advisory && <div className={"weather-advisory " + advisory.level}><div><b>{advisory.title}</b><p>{advisory.detail}</p></div><span>{advisory.level === "good" ? "OK" : advisory.level === "medium" ? "UWAGA" : "STOP"}</span></div>}
      <section className="flight-assessment">
        <div className="flight-assessment-head"><div><span className="eyebrow">SKYLOG FLIGHT CHECK</span><h3>Ocena warunków dla misji</h3><p>Profil sprzętu: {aircraftName}</p></div><button type="button" className="secondary-button" onClick={() => setShowLimits(value => !value)}>{showLimits ? "Ukryj progi" : "Ustaw progi"}</button></div>
        <label className="assessment-mission">Analizowana misja
          <select value={missionId} onChange={event => setMissionId(event.target.value)}><option value="">Warunki aktualne</option>{missions.map(item => <option key={item.id} value={item.id}>{item.title} · {item.date} {item.start}</option>)}</select>
        </label>
        {selectedMission && <p className="assessment-context">Lokalizacja planu: {selectedMission.location}. Termin: {selectedMission.date}, godz. {selectedMission.start}. Analiza wykorzystuje najbliższą dostępną godzinę prognozy.</p>}
        {showLimits && <div className="assessment-limits">
          <label>Maks. wiatr (m/s)<input type="number" min="1" max="30" step="0.5" value={limits.wind} onChange={event => updateLimit("wind", event.target.value)}/></label>
          <label>Maks. porywy (m/s)<input type="number" min="1" max="35" step="0.5" value={limits.gust} onChange={event => updateLimit("gust", event.target.value)}/></label>
          <label>Min. widzialność (m)<input type="number" min="100" max="10000" step="100" value={limits.visibility} onChange={event => updateLimit("visibility", event.target.value)}/></label>
          <label>Próg opadu (%)<input type="number" min="0" max="100" step="5" value={limits.precipitation} onChange={event => updateLimit("precipitation", event.target.value)}/></label>
        </div>}
        {assessment && <><div className="assessment-values"><div><small>Wiatr</small><b>{assessment.wind === null ? "Brak danych" : assessment.wind.toFixed(1) + " m/s"}</b></div><div><small>Porywy</small><b>{assessment.gust === null ? "Brak danych" : assessment.gust.toFixed(1) + " m/s"}</b></div><div><small>Widzialność</small><b>{assessment.visibility === null ? "Brak danych" : (assessment.visibility / 1000).toFixed(2) + " km"}</b></div><div><small>Szansa opadu</small><b>{assessment.rainChance === null ? "Brak danych" : assessment.rainChance + "%"}</b></div></div>
          {(assessment.critical.length > 0 || assessment.warnings.length > 0) ? <ul className="assessment-findings">{[...assessment.critical, ...assessment.warnings].map((item, index) => <li key={index}>{item}</li>)}</ul> : <p className="assessment-clear">Nie wykryto przekroczeń skonfigurowanych progów.</p>}
        </>}
        <p className="assessment-disclaimer">Progi są ustawieniami pomocniczymi operatora, a nie limitami producenta ani kryteriami prawnymi. Prognoza nie mierzy lokalnych turbulencji ani wiatru na wysokości lotu. Przed startem sprawdź warunki na miejscu, instrukcję DJI, stan baterii, przeszkody, VLOS i aktualne strefy w DroneTower. Ocena nie wydaje zgody na lot.</p>
      </section>
      <div className="weather-metrics">
        <div><small>Wiatr</small><b>{wind === null ? "—" : wind.toFixed(1) + " m/s"}</b><span>{windDirection(currentNumber(current, "wind_direction_10m"))}</span></div>
        <div><small>Porywy</small><b>{gust === null ? "—" : gust.toFixed(1) + " m/s"}</b><span>maks. podmuchy</span></div>
        <div><small>Opad</small><b>{rain === null ? "—" : rain.toFixed(1) + " mm"}</b><span>bieżący</span></div>
        <div><small>Widzialność</small><b>{visibility === null ? "—" : (visibility / 1000).toFixed(1) + " km"}</b><span>najbliższa godzina</span></div>
        <div><small>Zachmurzenie</small><b>{currentNumber(current, "cloud_cover") ?? "—"}%</b><span>pokrycie nieba</span></div>
        <div><small>Odczuwalna</small><b>{Math.round(currentNumber(current, "apparent_temperature") ?? 0)}°C</b><span>temperatura</span></div>
        <div><small>Wilgotność</small><b>{currentNumber(current, "relative_humidity_2m") ?? "—"}%</b><span>względna</span></div>
        <div><small>Ciśnienie</small><b>{Math.round(currentNumber(current, "pressure_msl") ?? 0)} hPa</b><span>na poziomie morza</span></div>
      </div>
      <section className="weather-forecast-section"><div className="panel-heading"><div><h2>Najbliższe 24 godziny</h2><p>Prognoza godzinowa dla wybranej lokalizacji</p></div></div><div className="weather-hourly">{(weather.hourly.time ?? []).slice(0, 24).map((time, index) => <div className="weather-hour" key={String(time)}><small>{formatHour(time)}</small><b>{Math.round(numberAt(weather.hourly.temperature_2m, index) ?? 0)}°</b><span>{weatherLabel(numberAt(weather.hourly.weather_code, index))}</span><small>Wiatr {numberAt(weather.hourly.wind_speed_10m, index)?.toFixed(1) ?? "—"} m/s</small><small>Porywy {numberAt(weather.hourly.wind_gusts_10m, index)?.toFixed(1) ?? "—"} m/s</small><small>Opad {numberAt(weather.hourly.precipitation_probability, index) ?? "—"}%</small></div>)}</div></section>
      <section className="weather-forecast-section"><div className="panel-heading"><div><h2>Prognoza na 7 dni</h2><p>Temperatura, opady i maksymalne porywy wiatru</p></div></div><div className="weather-daily">{(weather.daily.time ?? []).map((day, index) => <div className="weather-day" key={String(day)}><b>{formatDay(day)}</b><span>{weatherLabel(numberAt(weather.daily.weather_code, index))}</span><strong>{Math.round(numberAt(weather.daily.temperature_2m_max, index) ?? 0)}° / {Math.round(numberAt(weather.daily.temperature_2m_min, index) ?? 0)}°</strong><small>Opady: {numberAt(weather.daily.precipitation_probability_max, index) ?? "—"}%</small><small>Porywy: {numberAt(weather.daily.wind_gusts_10m_max, index)?.toFixed(1) ?? "—"} m/s</small></div>)}</div></section>
      <div className="weather-source-note">Źródło: Open-Meteo. Prognoza ma charakter orientacyjny i może różnić się od warunków w miejscu startu. Nie zastępuje pomiaru wiatru, oceny przeszkód, kontroli stref PAŻP ani instrukcji producenta. Szczególnie uwzględnij wiatr na wysokości lotu, nie tylko przy ziemi.</div>
    </>}
  </div>;
}
