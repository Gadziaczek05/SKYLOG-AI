"use client";

import { useEffect, useMemo, useState } from "react";

type Aircraft = { model: string; serial: string; weight: string; category: string; battery: string; notes: string };
type Mission = { id: string; title: string; location: string; date: string; start: string; duration: number; altitude: number; radius: number; purpose: string; notes: string };
const AIRCRAFT_KEY = "skylog-ai-aircraft-v1";
const MISSIONS_KEY = "skylog-ai-missions-v1";
const defaultAircraft: Aircraft = { model: "DJI Mini 3 Pro", serial: "", weight: "poniżej 250 g", category: "C0 / zależnie od egzemplarza i oznaczeń", battery: "Standardowa", notes: "" };

export function AircraftPanel() {
  const [aircraft, setAircraft] = useState<Aircraft>(defaultAircraft);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(AIRCRAFT_KEY);
      if (raw) {
        const value: unknown = JSON.parse(raw);
        if (value && typeof value === "object") setAircraft({ ...defaultAircraft, ...(value as Partial<Aircraft>) });
      }
    } catch { /* use defaults */ }
  }, []);
  function update<K extends keyof Aircraft>(key: K, value: Aircraft[K]) { setAircraft(current => ({ ...current, [key]: value })); setSaved(false); }
  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try { localStorage.setItem(AIRCRAFT_KEY, JSON.stringify(aircraft)); setSaved(true); }
    catch { setSaved(false); }
  }
  return <form className="ops-form" onSubmit={save}>
    <div className="ops-intro"><b>Profil statku powietrznego</b><small>Dane sprzętu są przechowywane lokalnie na tym urządzeniu.</small></div>
    <label>Model drona<input value={aircraft.model} onChange={e => update("model", e.target.value)} required maxLength={100}/></label>
    <div className="ops-two"><label>Numer seryjny<input value={aircraft.serial} onChange={e => update("serial", e.target.value)} placeholder="Opcjonalnie" maxLength={100}/></label><label>Masa startowa<input value={aircraft.weight} onChange={e => update("weight", e.target.value)} maxLength={80}/></label></div>
    <label>Klasa / kategoria<input value={aircraft.category} onChange={e => update("category", e.target.value)} maxLength={100}/></label>
    <label>Akumulator / konfiguracja<input value={aircraft.battery} onChange={e => update("battery", e.target.value)} maxLength={100}/></label>
    <label>Notatki<textarea value={aircraft.notes} onChange={e => update("notes", e.target.value)} rows={3} maxLength={1000}/></label>
    <div className="ops-actions"><button className="primary-button compact" type="submit">Zapisz profil</button>{saved && <span role="status">Zapisano lokalnie.</span>}</div>
    <p className="ops-caveat">Uwaga: masa, klasa i kategoria operacji muszą odpowiadać rzeczywistemu egzemplarzowi, oznaczeniom klasy i konfiguracji. Wartości domyślne nie są potwierdzeniem klasy ani uprawnień.</p>
  </form>;
}

export function MissionPanel() {
  const [missions, setMissions] = useState<Mission[]>([]);
  const [ready, setReady] = useState(false);
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0,10));
  const [start, setStart] = useState("16:00");
  const [duration, setDuration] = useState("20");
  const [altitude, setAltitude] = useState("50");
  const [radius, setRadius] = useState("100");
  const [purpose, setPurpose] = useState("Fotografia");
  const [notes, setNotes] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    try {
      const raw = localStorage.getItem(MISSIONS_KEY);
      if (raw) { const parsed: unknown = JSON.parse(raw); if (Array.isArray(parsed)) setMissions(parsed.filter(item => item && typeof item.id === "string" && typeof item.title === "string") as Mission[]); }
    } catch { setMessage("Nie udało się odczytać planów misji."); }
    finally { setReady(true); }
  }, []);
  useEffect(() => { if (ready) { try { localStorage.setItem(MISSIONS_KEY, JSON.stringify(missions)); } catch { setMessage("Nie udało się zapisać planów w pamięci urządzenia."); } } }, [missions, ready]);
  const total = useMemo(() => missions.reduce((sum, item) => sum + item.duration, 0), [missions]);
  function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const minutes = Number(duration), height = Number(altitude), distance = Number(radius);
    if (!title.trim() || !location.trim() || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440 || !Number.isFinite(height) || height < 1 || height > 500 || !Number.isFinite(distance) || distance < 1 || distance > 5000) return;
    const mission: Mission = { id: crypto.randomUUID(), title: title.trim(), location: location.trim(), date, start, duration: minutes, altitude: height, radius: distance, purpose, notes: notes.trim() };
    setMissions(current => [mission, ...current]); setTitle(""); setLocation(""); setNotes(""); setMessage("Plan zapisany lokalnie. Sprawdź aktualne ograniczenia w DroneTower przed lotem.");
  }
  return <div className="ops-workspace">
    <form className="ops-form" onSubmit={create}>
      <div className="ops-intro"><b>Nowa misja</b><small>Plan roboczy do organizacji lotu. Nie jest zgłoszeniem ani zezwoleniem PAŻP.</small></div>
      <label>Nazwa misji<input value={title} onChange={e => setTitle(e.target.value)} placeholder="np. Zachód słońca nad lasem" required maxLength={100}/></label>
      <label>Lokalizacja<input value={location} onChange={e => setLocation(e.target.value)} placeholder="Miejscowość lub współrzędne" required maxLength={150}/></label>
      <div className="ops-two"><label>Data<input type="date" value={date} onChange={e => setDate(e.target.value)} required/></label><label>Planowany start<input type="time" value={start} onChange={e => setStart(e.target.value)} required/></label></div>
      <div className="ops-three"><label>Czas (min)<input type="number" min="1" max="1440" value={duration} onChange={e => setDuration(e.target.value)} required/></label><label>Wysokość (m)<input type="number" min="1" max="500" value={altitude} onChange={e => setAltitude(e.target.value)} required/></label><label>Promień (m)<input type="number" min="1" max="5000" value={radius} onChange={e => setRadius(e.target.value)} required/></label></div>
      <label>Cel misji<select value={purpose} onChange={e => setPurpose(e.target.value)}><option>Fotografia</option><option>Filmowanie</option><option>Inspekcja</option><option>Rekreacja</option><option>Inny</option></select></label>
      <label>Uwagi<textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} maxLength={1000} placeholder="Punkty zainteresowania, uwagi terenowe…"/></label>
      <button className="primary-button compact" type="submit">Zapisz plan misji</button>
    </form>
    <div className="ops-mission-summary"><b>Twoje plany</b><span>{missions.length} misji</span><span>{total} min łącznie</span></div>
    {message && <div className="map-message" role="status">{message}</div>}
    {missions.length ? <div className="ops-mission-list">{missions.map(m => <article className="ops-mission" key={m.id}><div><b>{m.title}</b><small>{m.location} · {m.date} · {m.start}</small><small>{m.purpose} · {m.duration} min · wysokość planowana {m.altitude} m · promień {m.radius} m</small>{m.notes && <small>{m.notes}</small>}</div><button type="button" className="row-action danger" onClick={() => setMissions(current => current.filter(item => item.id !== m.id))}>Usuń</button></article>)}</div> : <div className="empty-state">Nie zapisano jeszcze żadnej misji.</div>}
    <div className="safety-warning"><b>Weryfikacja przed operacją</b><p>Parametry w tym planerze są wyłącznie notatką organizacyjną. Nie wyliczamy tutaj dopuszczalności lotu. Sprawdź czas, obszar, wysokość, masę i kategorię w DroneTower, a wymagane zgłoszenie wykonaj w oficjalnym systemie.</p><a href="https://dronetower.pansa.pl/" target="_blank" rel="noreferrer">Otwórz DroneTower ↗</a></div>
  </div>;
}
