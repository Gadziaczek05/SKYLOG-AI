"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";

const MapPanel = dynamic(() => import("./components/MapPanel"), { ssr: false, loading: () => <div className="panel map-loading">Ładowanie mapy Polski…</div> });
const DashboardMap = dynamic(() => import("./components/DashboardMap"), { ssr: false, loading: () => <div className="dashboard-live-map map-loading">Ładowanie rzeczywistej mapy…</div> });
const SafetyPanel = dynamic(() => import("./components/SafetyPanel"), { ssr: false, loading: () => <div className="panel map-loading">Ładowanie listy kontroli…</div> });
const OperationsPanel = dynamic(() => import("./components/OperationsPanel").then(mod => mod.MissionPanel), { ssr: false });
const AircraftPanel = dynamic(() => import("./components/OperationsPanel").then(mod => mod.AircraftPanel), { ssr: false });
const WeatherPanel = dynamic(() => import("./components/WeatherPanel"), { ssr: false, loading: () => <div className="panel map-loading">Ładowanie prognozy pogody…</div> });
const AccountPanel = dynamic(() => import("./components/AccountPanel"), { ssr: false, loading: () => <div className="panel map-loading">Ładowanie profilu konta…</div> });

type Flight = { id: number; place: string; date: string; duration: number; status: string; lat?: number; lng?: number };
type BatteryEntry = { id: number; battery: string; date: string; before: number; after: number; notes: string };
const BATTERY_KEY = "skylog-ai-batteries-v1";
const STORAGE_KEY = "skylog-ai-flights-v1";

const nav = [
  ["overview", "Przegląd", "dashboard"],
  ["flights", "Dziennik lotów", "plane"],
  ["batteries", "Akumulatory", "battery"],
  ["map", "Mapa operacji", "map"],
  ["safety", "Bezpieczeństwo lotu", "shield"],
  ["missions", "Planowanie misji", "route"],
  ["aircraft", "Mój dron", "drone"],
  ["weather", "Pogoda", "weather"],
  ["media", "Centrum mediów", "images"],
  ["copilot", "AI Copilot", "sparkles"],
  ["account", "Moje konto", "account"]
] as const;

function NavIcon({ name }: { name: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const shapes: Record<string, React.ReactNode> = {
    dashboard: <><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="11" width="7" height="10" rx="1.5"/><rect x="3" y="14" width="8" height="7" rx="1.5"/></>,
    plane: <path d="M2 12 22 5l-6 7 6 7-20-7Zm8 0 2 7m-2-7 2-7"/>,
    battery: <><rect x="3" y="7" width="17" height="10" rx="2"/><path d="M22 10v4M7 10v4m4-4v4m4-4v4"/></>,
    map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15m6-12v15"/></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>,
    route: <><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H12a3 3 0 0 0 3-3V9a3 3 0 0 1 3-3"/></>,
    drone: <><path d="M12 10v4m-2-2h4"/><circle cx="12" cy="12" r="2.5"/><path d="m10 10-4-4m8 4 4-4m-8 8-4 4m8-4 4 4"/><circle cx="4.5" cy="4.5" r="2.5"/><circle cx="19.5" cy="4.5" r="2.5"/><circle cx="4.5" cy="19.5" r="2.5"/><circle cx="19.5" cy="19.5" r="2.5"/></>,
    weather: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></>,
    images: <><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-5-5L5 20"/></>,
    sparkles: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="m19 14 1.1 2.9L23 18l-2.9 1.1L19 22l-1.1-2.9L15 18l2.9-1.1L19 14Z"/></>,
    account: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>
  };
  return <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" {...common}>{shapes[name] ?? shapes.sparkles}</svg>;
}

export default function Home() {
  const [active, setActive] = useState("overview");
  const [flights, setFlights] = useState<Flight[]>([]);
  const [batteries, setBatteries] = useState<BatteryEntry[]>([]);
  const [batteryName, setBatteryName] = useState("Akumulator 1");
  const [batteryBefore, setBatteryBefore] = useState("100");
  const [batteryAfter, setBatteryAfter] = useState("30");
  const [batteryNotes, setBatteryNotes] = useState("");
  const [storageReady, setStorageReady] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [place, setPlace] = useState("");
  const [flightCoordinates, setFlightCoordinates] = useState<{ lat: number; lng: number } | null>(null);
  const [locatingFlight, setLocatingFlight] = useState(false);
  const [duration, setDuration] = useState("20");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed)) setFlights(parsed as Flight[]);
      }
      const batterySaved = window.localStorage.getItem(BATTERY_KEY);
      if (batterySaved) {
        const parsedBatteries: unknown = JSON.parse(batterySaved);
        if (Array.isArray(parsedBatteries)) setBatteries(parsedBatteries as BatteryEntry[]);
      }
    } catch {
      setNotice("Nie udało się odczytać lokalnych danych lotów.");
    } finally {
      setStorageReady(true);
    }
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(flights));
    } catch {
      setNotice("Brak miejsca na zapis danych w przeglądarce.");
    }
  }, [flights, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    try { window.localStorage.setItem(BATTERY_KEY, JSON.stringify(batteries)); }
    catch { setNotice("Brak miejsca na zapis historii akumulatorów."); }
  }, [batteries, storageReady]);

  const totalMinutes = useMemo(() => flights.reduce((sum, flight) => sum + flight.duration, 0), [flights]);
  const monthlyStats = useMemo(() => {
    const months: { key: string; label: string; count: number; minutes: number }[] = [];
    const now = new Date();
    for (let offset = 5; offset >= 0; offset--) {
      const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = String(date.getFullYear()) + "-" + String(date.getMonth() + 1).padStart(2, "0");
      months.push({ key, label: new Intl.DateTimeFormat("pl-PL", { month: "short" }).format(date), count: 0, minutes: 0 });
    }
    flights.forEach(flight => {
      const parts = flight.date.split(".");
      if (parts.length !== 3) return;
      const key = parts[2] + "-" + parts[1].padStart(2, "0");
      const month = months.find(item => item.key === key);
      if (month) { month.count += 1; month.minutes += flight.duration; }
    });
    return months;
  }, [flights]);
  const maxMonthlyMinutes = Math.max(1, ...monthlyStats.map(item => item.minutes));
  const averageMinutes = flights.length ? Math.round(totalMinutes / flights.length) : 0;
  const busiestLocation = useMemo(() => {
    const counts = flights.reduce<Record<string, number>>((acc, flight) => {
      acc[flight.place] = (acc[flight.place] ?? 0) + 1;
      return acc;
    }, {});
    return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Brak danych";
  }, [flights]);

  function downloadFile(name: string, content: string, type: string) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function exportCsv() {
    const rows = [["Lokalizacja", "Data", "Czas lotu (min)", "Status"], ...flights.map(f => [f.place, f.date, String(f.duration), f.status])];
    const csv = "\uFEFF" + rows.map(row => row.map(value => '"' + value.replaceAll('"', '""') + '"').join(";")).join("\n");
    downloadFile("skylog-dziennik-lotow.csv", csv, "text/csv;charset=utf-8");
    setNotice("Wyeksportowano dziennik do CSV.");
  }

  const BACKUP_KEYS = [
    STORAGE_KEY,
    BATTERY_KEY,
    "skylog-ai-map-points-v1",
    "skylog-ai-preflight-v1",
    "skylog-ai-aircraft-v1",
    "skylog-ai-missions-v1"
  ] as const;

  function exportBackup() {
    const data: Record<string, unknown> = {};
    for (const key of BACKUP_KEYS) {
      const raw = window.localStorage.getItem(key);
      if (raw === null) {
        data[key] = null;
        continue;
      }
      try { data[key] = JSON.parse(raw); }
      catch { setNotice("Nie można utworzyć kopii. Wykryto uszkodzone dane: " + key); return; }
    }
    const backup = {
      format: "SKYLOG-AI-BACKUP",
      version: 3,
      exportedAt: new Date().toISOString(),
      data
    };
    downloadFile("skylog-pelna-kopia-zapasowa.json", JSON.stringify(backup, null, 2), "application/json");
    setNotice("Utworzono pełną kopię danych SKYLOG AI.");
  }

  function importBackup(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setNotice("Plik kopii jest za duży. Maksymalny rozmiar to 5 MB.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed: unknown = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== "object") throw new Error("Nieprawidłowy format");
        const backup = parsed as Record<string, unknown>;
        const isLegacyArray = Array.isArray(parsed);
        const isVersionTwo = backup.format === "SKYLOG-AI-BACKUP" && backup.version === 2;
        const isVersionThree = backup.format === "SKYLOG-AI-BACKUP" && backup.version === 3;
        const isFlightList = (value: unknown): value is Flight[] =>
          Array.isArray(value) && value.every(item =>
            item && typeof item === "object" &&
            typeof (item as Flight).place === "string" &&
            typeof (item as Flight).date === "string" &&
            Number.isFinite((item as Flight).duration) &&
            (item as Flight).duration > 0 &&
            typeof (item as Flight).status === "string"
          );
        const normalizeFlights = (value: Flight[]) => value.map((item, index) => ({
          id: Number.isFinite(item.id) ? item.id : Date.now() + index,
          place: item.place.slice(0, 120),
          date: item.date,
          duration: Math.min(1440, Math.round(item.duration)),
          status: item.status.slice(0, 60),
          ...(Number.isFinite(item.lat) && Number.isFinite(item.lng) ? { lat: item.lat, lng: item.lng } : {})
        }));
        const nextValues: Record<string, unknown> = {};
        if (isVersionThree) {
          if (!backup.data || typeof backup.data !== "object" || Array.isArray(backup.data)) throw new Error("Brak sekcji danych");
          const data = backup.data as Record<string, unknown>;
          for (const key of BACKUP_KEYS) {
            const value = data[key];
            if (value === undefined || value === null) { nextValues[key] = null; continue; }
            if (key === STORAGE_KEY) {
              if (!isFlightList(value)) throw new Error("Nieprawidłowy dziennik lotów");
              nextValues[key] = normalizeFlights(value);
            } else if (key === BATTERY_KEY) {
              if (!Array.isArray(value) || !value.every(item => item && typeof item === "object" && typeof item.battery === "string" && typeof item.date === "string" && Number.isInteger(item.before) && Number.isInteger(item.after) && item.before >= 0 && item.before <= 100 && item.after >= 0 && item.after <= item.before)) throw new Error("Nieprawidłowa historia akumulatorów");
              nextValues[key] = value;
            } else if (key === "skylog-ai-preflight-v1") {
              if (!Array.isArray(value) || !value.every(item => typeof item === "string")) throw new Error("Nieprawidłowa lista kontroli");
              nextValues[key] = value;
            } else if (key === "skylog-ai-aircraft-v1") {
              if (typeof value !== "object" || Array.isArray(value)) throw new Error("Nieprawidłowy profil drona");
              nextValues[key] = value;
            } else if (!Array.isArray(value)) {
              throw new Error("Nieprawidłowe dane modułu");
            } else {
              nextValues[key] = value;
            }
          }
        } else {
          const flightsValue = isLegacyArray ? parsed : backup.flights;
          if (!isFlightList(flightsValue)) throw new Error("Nieprawidłowy dziennik lotów");
          nextValues[STORAGE_KEY] = normalizeFlights(flightsValue);
          if (!isLegacyArray && backup.batteries !== undefined) {
            if (!Array.isArray(backup.batteries) || !backup.batteries.every(item => item && typeof item === "object" && typeof item.battery === "string" && typeof item.date === "string" && Number.isInteger(item.before) && Number.isInteger(item.after) && item.before >= 0 && item.before <= 100 && item.after >= 0 && item.after <= item.before)) throw new Error("Nieprawidłowa historia akumulatorów");
            nextValues[BATTERY_KEY] = backup.batteries;
          }
          if (!isLegacyArray && !isVersionTwo && backup.format !== "SKYLOG-AI-BACKUP") throw new Error("Nieznany format kopii");
        }
        if (!window.confirm("Import zastąpi dane modułów zawartych w kopii na tym urządzeniu. Przed importem warto pobrać aktualną kopię. Kontynuować?")) return;
        for (const [key, value] of Object.entries(nextValues)) {
          if (value === null) window.localStorage.removeItem(key);
          else window.localStorage.setItem(key, JSON.stringify(value));
        }
        window.location.reload();
      } catch {
        setNotice("Nie udało się zaimportować kopii. Plik jest nieprawidłowy lub zawiera uszkodzone dane.");
      } finally {
        event.target.value = "";
      }
    };
    reader.onerror = () => {
      setNotice("Nie udało się odczytać wybranego pliku.");
      event.target.value = "";
    };
    reader.readAsText(file);
  }

  const section = nav.find(([id]) => id === active)?.[1] ?? "Przegląd";
  const today = new Intl.DateTimeFormat("pl-PL", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());

  function addBatteryEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const before = Number(batteryBefore), after = Number(batteryAfter);
    if (!batteryName.trim() || !Number.isInteger(before) || !Number.isInteger(after) || before < 0 || before > 100 || after < 0 || after > before) {
      setNotice("Sprawdź poziomy baterii. Stan po locie nie może być wyższy niż przed lotem.");
      return;
    }
    setBatteries(current => [{ id: Date.now(), battery: batteryName.trim(), date: new Date().toLocaleDateString("pl-PL"), before, after, notes: batteryNotes.trim() }, ...current]);
    setBatteryNotes("");
    setNotice("Zapisano pomiar akumulatora.");
  }

  function deleteBatteryEntry(id: number) {
    if (!window.confirm("Usunąć ten pomiar akumulatora?")) return;
    setBatteries(current => current.filter(entry => entry.id !== id));
  }


  function exportPdfReport() {
    const rows = flights.map(flight => "<tr><td>" + flight.date + "</td><td>" + flight.place.replace(/</g, "&lt;") + "</td><td>" + flight.duration + " min</td></tr>").join("");
    const html = "<!doctype html><html lang='pl'><head><meta charset='utf-8'><title>Raport SKYLOG AI</title><style>body{font:14px Arial;margin:32px;color:#172638}h1{color:#145c99}table{width:100%;border-collapse:collapse}td,th{padding:9px;border-bottom:1px solid #ddd;text-align:left}th{background:#edf4fa}.summary{display:flex;gap:28px;margin:20px 0}</style></head><body><h1>SKYLOG AI</h1><p>Raport wygenerowany " + new Date().toLocaleString("pl-PL") + "</p><div class='summary'><b>" + flights.length + " lotów</b><b>" + Math.floor(totalMinutes/60) + " h " + totalMinutes%60 + " min nalotu</b></div><h2>Dziennik lotów</h2><table><thead><tr><th>Data</th><th>Lokalizacja</th><th>Czas</th></tr></thead><tbody>" + (rows || "<tr><td colspan='3'>Brak wpisów</td></tr>") + "</tbody></table><h2>Ostatnie 6 miesięcy</h2><table><thead><tr><th>Miesiąc</th><th>Loty</th><th>Nalot w minutach</th></tr></thead><tbody>" + monthlyStats.map(item => "<tr><td>" + item.label + "</td><td>" + item.count + "</td><td>" + item.minutes + "</td></tr>").join("") + "</tbody></table><script>window.onload=function(){window.print()}</script></body></html>";
    const report = window.open("", "_blank");
    if (!report) { setNotice("Zezwól na wyskakujące okna, aby utworzyć raport."); return; }
    report.document.write(html);
    report.document.close();
  }

  async function useCurrentFlightLocation() {
    if (!navigator.geolocation) { setNotice("Ta przeglądarka nie obsługuje lokalizacji GPS."); return; }
    setLocatingFlight(true);
    setNotice("Pobieranie lokalizacji GPS…");
    navigator.geolocation.getCurrentPosition(async position => {
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;
      setFlightCoordinates({ lat, lng });
      try {
        const response = await fetch("/api/geocode?lat=" + encodeURIComponent(String(lat)) + "&lon=" + encodeURIComponent(String(lng)), { cache: "no-store" });
        const data: unknown = await response.json();
        if (response.ok && data && typeof data === "object" && "label" in data && typeof data.label === "string") {
          setPlace(data.label);
          setNotice("Pobrano lokalizację: " + data.label + ". Dokładność GPS około " + Math.round(position.coords.accuracy) + " m.");
        } else {
          setPlace(lat.toFixed(5) + ", " + lng.toFixed(5));
          setNotice("Pobrano współrzędne GPS. Dokładność około " + Math.round(position.coords.accuracy) + " m.");
        }
      } catch {
        setPlace(lat.toFixed(5) + ", " + lng.toFixed(5));
        setNotice("Pobrano współrzędne GPS. Dokładność około " + Math.round(position.coords.accuracy) + " m.");
      } finally { setLocatingFlight(false); }
    }, error => {
      setLocatingFlight(false);
      setNotice(error.code === error.PERMISSION_DENIED
        ? "Brak zgody na lokalizację. Zezwól przeglądarce na dostęp do GPS."
        : "Nie udało się pobrać GPS. Sprawdź lokalizację urządzenia i spróbuj ponownie.");
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  }

  function addFlight(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanPlace = place.trim();
    const minutes = Number(duration);
    if (!cleanPlace || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return;

    if (editingId !== null) {
      const exists = flights.some(flight => String(flight.id) === editingId);
      if (!exists) {
        setNotice("Nie można odnaleźć edytowanego wpisu. Odśwież dziennik i spróbuj ponownie.");
        return;
      }
      setFlights(current => current.map(flight => String(flight.id) === editingId
        ? { ...flight, place: cleanPlace, duration: minutes, ...(flightCoordinates ? { lat: flightCoordinates.lat, lng: flightCoordinates.lng } : {}) }
        : flight));
      setNotice("Wpis lotu został zaktualizowany.");
    } else {
      const flight: Flight = {
        id: Date.now(),
        place: cleanPlace,
        date: new Date().toLocaleDateString("pl-PL"),
        duration: minutes,
        status: "Zakończony",
        ...(flightCoordinates ? { lat: flightCoordinates.lat, lng: flightCoordinates.lng } : {})
      };
      setFlights(current => [flight, ...current]);
      setNotice("Lot zapisany na tym urządzeniu.");
    }
    setPlace("");
    setFlightCoordinates(null);
    setDuration("20");
    setEditingId(null);
    setShowForm(false);
    window.setTimeout(() => setNotice(""), 2600);
  }

  function editFlight(flight: Flight) {
    setActive("flights");
    setEditingId(String(flight.id));
    setPlace(flight.place);
    setFlightCoordinates(Number.isFinite(flight.lat) && Number.isFinite(flight.lng) ? { lat: flight.lat as number, lng: flight.lng as number } : null);
    setDuration(String(flight.duration));
    setShowForm(true);
    window.requestAnimationFrame(() => document.querySelector(".flight-entry-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function findSavedMapPoint(placeName: string): { lat: number; lng: number } | null {
    try {
      const raw = window.localStorage.getItem("skylog-ai-map-points-v1");
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return null;
      const normalize = (value: string) => value.trim().toLocaleLowerCase("pl-PL").replace(/[.,]/g, "").replace(/\s+/g, " ");
      const match = parsed.find(item => item && typeof item === "object" && typeof item.name === "string" && normalize(item.name) === normalize(placeName) && Number.isFinite(item.lat) && Number.isFinite(item.lng));
      return match ? { lat: match.lat as number, lng: match.lng as number } : null;
    } catch { return null; }
  }

  function showFlightOnMap(flight: Flight) {
    const point = Number.isFinite(flight.lat) && Number.isFinite(flight.lng) ? { lat: flight.lat as number, lng: flight.lng as number } : findSavedMapPoint(flight.place);
    if (!point) {
      setNotice("Najpierw zapisz na mapie punkt o dokładnie takiej samej nazwie jak lokalizacja lotu.");
      return;
    }
    window.localStorage.setItem("skylog-ai-map-focus-v1", JSON.stringify(point));
    setActive("map");
  }

  function deleteFlight(id: number) {
    if (!window.confirm("Czy na pewno usunąć ten wpis lotu?")) return;
    setFlights(current => current.filter(flight => flight.id !== id));
    setNotice("Wpis lotu został usunięty.");
    window.setTimeout(() => setNotice(""), 2600);
  }

  return (
    <main className="shell">
      <aside className="sidebar">
        <a className="brand" href="#overview" onClick={() => setActive("overview")}>
          <span className="brand-mark">S<span>✦</span></span>
          <span><b>SKYLOG</b><small>AI OPERATIONS</small></span>
        </a>
        <div className="workspace-label">WORKSPACE</div>
        <div className="workspace"><span className="workspace-dot" /> Osobisty hangar <span className="chevron">⌄</span></div>
        <div className="nav-label">MENU GŁÓWNE</div>
        <nav className="nav-list" aria-label="Nawigacja główna">
          {nav.map(([id, label, icon]) => (
            <button key={id} type="button" aria-current={active === id ? "page" : undefined} title={label} className={active === id ? "nav-item active" : "nav-item"} onClick={() => setActive(id)}>
              <span className="nav-icon"><NavIcon name={icon} /></span><span>{label}</span>{id === "copilot" && <span className="soon">BETA</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="plan-card"><div className="plan-icon">✧</div><b>Skylog Starter</b><p>Twoje centrum operacji dronowych.</p><span>PLAN BEZPŁATNY</span></div>
          <div className="profile"><div className="avatar">S</div><div><b>Operator</b><small>Tryb lokalny</small></div><span className="more">•••</span></div>
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <div className="breadcrumbs">Workspace <span>/</span> <b>{section}</b></div>
          <div className="top-actions"><span className="system-status"><i /> Wersja demonstracyjna</span><div className="avatar small">S</div></div>
        </header>

        <div className="content">
          <div className="welcome-row">
            <div><div className="eyebrow">{today.toLocaleUpperCase("pl-PL")} <span>•</span> CENTRUM DOWODZENIA</div><h1>{active === "overview" ? "Dzień dobry, Operatorze" : section}</h1><p className="subheading">Wszystkie Twoje operacje dronowe w jednym miejscu.</p></div>
            {active === "overview" && <button className="primary-button" type="button" onClick={() => { setActive("flights"); setShowForm(true); }}><span>＋</span> Zarejestruj lot</button>}
          </div>

          {notice && <div className="toast" role="status">{notice}</div>}

          {active === "overview" && <>
            <div className="stat-grid">
              <article className="stat-card"><div className="stat-top"><span>ŁĄCZNA LICZBA LOTÓW</span><span className="stat-symbol blue">✈</span></div><div className="stat-value">{flights.length.toString().padStart(2, "0")}<small> lotów</small></div><div className="stat-foot"><span className="positive">● Rejestr</span><span>Twoje wpisy</span></div></article>
              <article className="stat-card"><div className="stat-top"><span>ŁĄCZNY CZAS LOTU</span><span className="stat-symbol purple">◷</span></div><div className="stat-value">{Math.floor(totalMinutes / 60)}<small> h </small>{totalMinutes % 60}<small> min</small></div><div className="stat-foot"><span className="positive">● Nalot</span><span>Na tym urządzeniu</span></div></article>
              <article className="stat-card"><div className="stat-top"><span>LOKALIZACJE</span><span className="stat-symbol cyan">⌖</span></div><div className="stat-value">{new Set(flights.map(flight => flight.place)).size.toString().padStart(2, "0")}<small> miejsc</small></div><div className="stat-foot"><span className="neutral">● Zapisane</span><span>Twoje wpisy</span></div></article>
              <article className="stat-card"><div className="stat-top"><span>STATUS APLIKACJI</span><span className="stat-symbol green">◈</span></div><div className="stat-value status-value">MVP</div><div className="stat-foot"><span className="neutral">● Wersja testowa</span><span>0.1.0</span></div></article>
            </div>

            <div className="dashboard-grid">
              <article className="panel map-panel">
                <div className="panel-heading"><div><h2>Obszar operacyjny</h2><p>Interaktywna mapa Polski z własnymi punktami operacyjnymi.</p></div><button className="text-button" type="button" onClick={() => setActive("map")}>Szczegóły modułu ↗</button></div>
                <DashboardMap onOpen={() => setActive("map")} />
              </article>

              <article className="panel activity-panel">
                <div className="panel-heading"><div><h2>Ostatnia aktywność</h2><p>Najnowsze wpisy w dzienniku</p></div><button className="text-button" type="button" onClick={() => setActive("flights")}>Otwórz dziennik ↗</button></div>
                {flights.length ? <div className="activity-list">{flights.slice(0, 3).map(flight => <div className="activity-row" key={flight.id}><div className="activity-icon">✈</div><div className="activity-info"><b>{flight.place}</b><small>{flight.date} · {flight.duration} min</small></div><span className="completed">{flight.status}</span></div>)}</div> : <div className="empty-state">Nie masz jeszcze zapisanych lotów. Dodaj pierwszy wpis, aby rozpocząć dziennik.</div>}
              </article>
            </div>
            <article className="panel quick-panel"><div className="panel-heading"><div><h2>Szybki dostęp</h2><p>Najczęściej używane funkcje</p></div></div><div className="quick-grid">
              <button type="button" onClick={() => {setActive("flights"); setShowForm(true);}}><span className="quick-icon blue">＋</span><b>Dodaj lot</b><small>Uzupełnij dziennik</small><span className="quick-arrow">↗</span></button>
              <button type="button" onClick={() => setActive("map")}><span className="quick-icon cyan">⌖</span><b>Mapa operacji</b><small>Dodawaj i kategoryzuj miejsca</small><span className="quick-arrow">↗</span></button>
              <button type="button" onClick={() => setActive("weather")}><span className="quick-icon purple">☼</span><b>Warunki pogodowe</b><small>Wiatr, opady i prognoza</small><span className="quick-arrow">↗</span></button>
              <button type="button" onClick={() => setActive("media")}><span className="quick-icon orange">▧</span><b>Centrum mediów</b><small>Moduł w przygotowaniu</small><span className="quick-arrow">↗</span></button>
            </div></article>
          </>}

          {active === "flights" && <>
            <article className="panel flight-entry-panel">
              <div className="panel-heading">
                <div><h2>{showForm ? (editingId !== null ? "Edytuj wpis lotu" : "Nowy wpis lotu") : "Rejestracja lotu"}</h2><p>Dodaj lot do swojego dziennika. Dane zapisują się lokalnie w tej przeglądarce.</p></div>
                {!showForm && <button className="primary-button compact" type="button" onClick={() => setShowForm(true)}>＋ Dodaj lot</button>}
              </div>
              {showForm ? <form className="flight-form" onSubmit={addFlight}>
                <label>Lokalizacja<input value={place} onChange={event => { setPlace(event.target.value); setFlightCoordinates(null); }} placeholder="Wpisz lokalizację lub użyj GPS" required maxLength={120} /></label>
                <button className="secondary-button form-cancel" type="button" onClick={useCurrentFlightLocation} disabled={locatingFlight}>{locatingFlight ? "Pobieranie GPS…" : "◎ Użyj mojej lokalizacji"}</button>
                {flightCoordinates && <small className="flight-gps-note">GPS: {flightCoordinates.lat.toFixed(5)}, {flightCoordinates.lng.toFixed(5)}. Współrzędne zostaną zapisane z lotem.</small>}
                <label>Czas lotu (minuty)<input type="number" min="1" max="1440" step="1" value={duration} onChange={event => setDuration(event.target.value)} required /></label>
                <div className="form-actions"><button className="primary-button compact" type="submit">{editingId !== null ? "Zapisz zmiany" : "Zapisz lot"}</button><button className="secondary-button form-cancel" type="button" onClick={() => {setShowForm(false);setEditingId(null);setPlace("");setFlightCoordinates(null);setDuration("20");}}>Anuluj</button></div>
              </form> : <div className="empty-state">Formularz jest zwinięty. Wybierz „Dodaj lot”, aby zarejestrować nowy wpis.</div>}
            </article>
            <div className="stat-grid flight-stats">
              <article className="stat-card"><div className="stat-top"><span>LICZBA LOTÓW</span></div><div className="stat-value">{flights.length}</div><div className="stat-foot"><span>Wszystkie wpisy</span></div></article>
              <article className="stat-card"><div className="stat-top"><span>ŁĄCZNY NALOT</span></div><div className="stat-value">{Math.floor(totalMinutes / 60)}<small> h </small>{totalMinutes % 60}<small> min</small></div><div className="stat-foot"><span>Suma czasu lotu</span></div></article>
              <article className="stat-card"><div className="stat-top"><span>ŚREDNI LOT</span></div><div className="stat-value">{averageMinutes}<small> min</small></div><div className="stat-foot"><span>Średnia długość lotu</span></div></article>
              <article className="stat-card"><div className="stat-top"><span>NAJCZĘSTSZA LOKALIZACJA</span></div><div className="stat-value location-stat">{busiestLocation}</div><div className="stat-foot"><span>Według liczby wpisów</span></div></article>
            </div>
            <article className="panel table-panel">
              <div className="panel-heading"><div><h2>Dziennik lotów</h2><p>Rejestr zapisany lokalnie w tej przeglądarce</p></div><div className="flight-toolbar"><button className="secondary-button" type="button" onClick={exportCsv}>Eksport CSV</button><button className="secondary-button" type="button" onClick={exportPdfReport}>Raport PDF</button><button className="secondary-button" type="button" onClick={exportBackup}>Kopia JSON</button><label className="secondary-button import-button">Import JSON<input type="file" accept=".json,application/json" onChange={importBackup}/></label></div></div>
              {flights.length ? <div className="table-wrap"><table><thead><tr><th>LOKALIZACJA</th><th>DATA</th><th>CZAS LOTU</th><th>STATUS</th><th>AKCJE</th></tr></thead><tbody>{flights.map(flight => <tr key={flight.id}><td><b>{flight.place}</b></td><td>{flight.date}</td><td>{flight.duration} min</td><td><span className="completed">{flight.status}</span></td><td><div className="row-actions">{findSavedMapPoint(flight.place) && <button type="button" className="row-action" onClick={() => showFlightOnMap(flight)}>Mapa</button>}<button type="button" className="row-action" onClick={() => editFlight(flight)}>Edytuj</button><button type="button" className="row-action danger" onClick={() => deleteFlight(flight.id)}>Usuń</button></div></td></tr>)}</tbody></table></div> : <div className="empty-state">Dziennik jest pusty. Dodaj lot, aby utworzyć pierwszy wpis.</div>}
            </article>
            <article className="panel monthly-panel"><div className="panel-heading"><div><h2>Nalot miesięczny</h2><p>Ostatnie sześć miesięcy według dat zapisanych w dzienniku.</p></div></div><div className="monthly-chart">{monthlyStats.map(item => <div className="monthly-column" key={item.key}><div className="monthly-bar-area"><div className="monthly-bar" style={{height: (item.minutes ? Math.max(5, item.minutes / maxMonthlyMinutes * 100) : 0) + "%"}} title={item.count + " lotów, " + item.minutes + " minut"}/></div><b>{item.label}</b><small>{item.minutes} min</small></div>)}</div></article>
          </>}


          {active === "batteries" && <><div className="stat-grid flight-stats">
            <article className="stat-card"><div className="stat-top"><span>POMIARY</span></div><div className="stat-value">{batteries.length}</div><div className="stat-foot"><span>Zapisane sesje</span></div></article>
            <article className="stat-card"><div className="stat-top"><span>ŚREDNIE ZUŻYCIE</span></div><div className="stat-value">{batteries.length ? Math.round(batteries.reduce((sum, item) => sum + item.before - item.after, 0) / batteries.length) : 0}<small> pkt proc.</small></div><div className="stat-foot"><span>Na jeden zapis</span></div></article>
            <article className="stat-card"><div className="stat-top"><span>AKUMULATORY</span></div><div className="stat-value">{new Set(batteries.map(item => item.battery)).size}</div><div className="stat-foot"><span>Różne oznaczenia</span></div></article>
          </div><article className="panel ops-module-panel"><div className="panel-heading"><div><h2>Historia akumulatorów</h2><p>Rejestruj poziom naładowania przed i po locie.</p></div></div>
            <form className="ops-form" onSubmit={addBatteryEntry}><div className="ops-two"><label>Oznaczenie akumulatora<input value={batteryName} onChange={event => setBatteryName(event.target.value)} maxLength={60} required placeholder="np. Akumulator 1"/></label><label>Poziom przed lotem (%)<input type="number" min="0" max="100" value={batteryBefore} onChange={event => setBatteryBefore(event.target.value)} required/></label></div><div className="ops-two"><label>Poziom po locie (%)<input type="number" min="0" max="100" value={batteryAfter} onChange={event => setBatteryAfter(event.target.value)} required/></label><label>Notatka<input value={batteryNotes} onChange={event => setBatteryNotes(event.target.value)} maxLength={180} placeholder="Opcjonalnie"/></label></div><div className="ops-actions"><button className="primary-button compact" type="submit">Zapisz pomiar</button><span>Dane zapisują się lokalnie.</span></div></form>
            {batteries.length ? <div className="battery-history">{batteries.map(entry => <div className="battery-entry" key={entry.id}><div><b>{entry.battery}</b><small>{entry.date}{entry.notes ? " · " + entry.notes : ""}</small></div><div className="battery-levels"><span>{entry.before}%</span><i>→</i><span>{entry.after}%</span><strong>−{entry.before-entry.after} pp</strong></div><button type="button" className="row-action danger" onClick={() => deleteBatteryEntry(entry.id)}>Usuń</button></div>)}</div> : <div className="empty-state">Brak pomiarów. Dodaj pierwszy zapis, aby rozpocząć historię akumulatorów.</div>}
            <p className="ops-caveat">To ręczny rejestr poziomu naładowania, a nie odczyt telemetryczny z drona. Nie mierzy rzeczywistej kondycji ani liczby cykli akumulatora.</p>
          </article></>}


          {active === "missions" ? <article className="panel ops-module-panel"><div className="panel-heading"><div><h2>Planowanie misji</h2><p>Twórz i przechowuj robocze plany operacji.</p></div></div><OperationsPanel /></article> : active === "aircraft" ? <article className="panel ops-module-panel"><div className="panel-heading"><div><h2>Profil sprzętu</h2><p>Konfiguracja używanego statku powietrznego.</p></div></div><AircraftPanel /></article> : active === "safety" ? <article className="panel safety-module-panel"><div className="panel-heading"><div><h2>Kontrola przed lotem</h2><p>Lista pomocnicza i oficjalne źródła PAŻP.</p></div><span className="map-live-badge"><i /> PRE-FLIGHT</span></div><SafetyPanel /></article> : active === "map" ? <article className="panel map-module-panel"><div className="panel-heading"><div><h2>Mapa operacyjna Polski</h2><p>Interaktywna mapa do planowania i zapisywania miejsc operacyjnych.</p></div><span className="map-live-badge"><i /> MAPA AKTYWNA</span></div><MapPanel /></article> : active === "weather" ? <article className="panel weather-module-panel"><div className="panel-heading"><div><h2>Warunki pogodowe</h2><p>Prognoza i ocena warunków do operacji dronowych.</p></div><span className="map-live-badge"><i /> METEO</span></div><WeatherPanel /></article> : active === "account" ? <article className="panel account-module-panel"><AccountPanel /></article> : active !== "overview" && active !== "flights" && active !== "safety" && active !== "missions" && active !== "aircraft" && active !== "weather" && <article className="panel placeholder-panel"><div className="placeholder-icon"><NavIcon name={nav.find(item => item[0] === active)?.[2] ?? "sparkles"} /></div><span className="eyebrow">MODUŁ W PRZYGOTOWANIU</span><h2>{section}</h2><p>Ten moduł zostanie wdrożony w kolejnych etapach projektu.</p><button className="secondary-button" type="button" onClick={() => setActive("overview")}>Wróć do przeglądu</button></article>}

          <footer className="footer"><span>© {new Date().getFullYear()} SKYLOG AI. Wersja demonstracyjna.</span><span>BUILD 0.1.0 <i /> MVP</span></footer>
        </div>
      </section>
    </main>
  );
}
