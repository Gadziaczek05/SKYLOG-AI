"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Place = { id: string; label: string; lat: number; lng: number };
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
  const [updatedAt, setUpdatedAt] = useState("");
  const lastFetchRef = useRef(0);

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
  const advisory = useMemo(() => {
    if (!current) return null;
    const c = currentNumber(current, "weather_code");
    const w = currentNumber(current, "wind_speed_10m");
    const g = currentNumber(current, "wind_gusts_10m");
    const p = currentNumber(current, "precipitation");
    if ((c !== null && [95, 96, 99, 65, 67, 75, 82].includes(c)) || (g !== null && g >= 12) || (w !== null && w >= 10)) {
      return { level: "high", title: "Niekorzystne warunki", detail: "Prognoza wskazuje silny wiatr, intensywne opady lub burzę. Rozważ rezygnację z lotu." };
    }
    if ((g !== null && g >= 8) || (w !== null && w >= 6) || (p !== null && p > 0) || (c !== null && [45, 48, 61, 63, 71, 73, 80, 81, 85, 86].includes(c))) {
      return { level: "medium", title: "Zachowaj ostrożność", detail: "Warunki mogą ograniczać bezpieczne wykonywanie lotu. Sprawdź sytuację na miejscu i ograniczenia producenta." };
    }
    return { level: "good", title: "Wstępnie sprzyjające warunki", detail: "Prognoza nie wskazuje głównych sygnałów ostrzegawczych. Nadal wykonaj ocenę warunków bezpośrednio przed startem." };
  }, [current]);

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
