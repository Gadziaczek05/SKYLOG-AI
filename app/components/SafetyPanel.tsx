"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "skylog-ai-preflight-v1";
const checks = [
  { id: "zone", title: "Sprawdziłem aktualne strefy i ograniczenia", detail: "Zweryfikuj miejsce, wysokość i planowany czas w DroneTower lub DroneMap." },
  { id: "checkin", title: "Wykonałem wymagane zgłoszenie lotu", detail: "PAŻP wskazuje DroneTower jako system do poinformowania o zamiarze lotu BSP." },
  { id: "weather", title: "Sprawdziłem pogodę i wiatr", detail: "Uwzględnij porywy, opady, widzialność i temperaturę." },
  { id: "aircraft", title: "Sprawdziłem drona", detail: "Stan śmigieł, akumulatora, mocowania baterii, gimbala i czujników." },
  { id: "home", title: "Ustawiłem punkt powrotu i wysokość RTH", detail: "Upewnij się, że wysokość powrotu uwzględnia przeszkody w okolicy." },
  { id: "area", title: "Oceniłem teren i osoby postronne", detail: "Wybierz bezpieczne miejsce startu i lądowania. Chroń prywatność." },
  { id: "vlos", title: "Mam warunki do utrzymania VLOS", detail: "Utrzymuj drona w zasięgu wzroku zgodnie z zasadami właściwymi dla operacji." },
];

export default function SafetyPanel() {
  const [done, setDone] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) setDone(parsed.filter((item): item is string => typeof item === "string" && checks.some(check => check.id === item)));
      }
    } catch { /* checklist remains usable for this session */ }
    finally { setReady(true); }
  }, []);

  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(done)); } catch { /* local persistence is best effort */ }
  }, [done, ready]);

  function toggle(id: string) {
    setDone(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  }

  const complete = done.length === checks.length;

  function approveAndReset() {
    if (!complete) return;
    try {
      localStorage.setItem("skylog-ai-preflight-last-approved-v1", new Date().toISOString());
    } catch { /* approval still works for this session */ }
    setDone([]);
    setNotice("Kontrola zatwierdzona. Lista została wyczyszczona i jest gotowa do następnego lotu.");
  }

  function resetChecklist() {
    setDone([]);
    setNotice("Lista została wyczyszczona. Możesz rozpocząć kontrolę od nowa.");
  }

  return (
    <section className="safety-workspace">
      <div className="safety-status">
        <div><span className="safety-eyebrow">KONTROLA PRZED LOTEM</span><b>{complete ? "Lista kontrolna ukończona" : "Nie rozpoczynaj lotu przed weryfikacją"}</b><small>{done.length} z {checks.length} punktów oznaczonych</small></div>
        <div className={complete ? "safety-progress complete" : "safety-progress"}><span style={{ width: `${(done.length / checks.length) * 100}%` }} /></div>
      </div>
      <div className="safety-checklist">
        {checks.map(check => <label className={done.includes(check.id) ? "safety-check checked" : "safety-check"} key={check.id}>
          <input type="checkbox" checked={done.includes(check.id)} onChange={() => toggle(check.id)} />
          <span className="safety-checkmark" />
          <span className="safety-check-copy"><b>{check.title}</b><small>{check.detail}</small></span>
        </label>)}
      </div>
      {notice && <p className="safety-notice" role="status">{notice}</p>}
      {complete && <button type="button" className="primary-button safety-approve" onClick={approveAndReset}>Zatwierdź kontrolę i wyczyść listę</button>}
      <button type="button" className="secondary-button safety-reset" onClick={resetChecklist}>Rozpocznij kontrolę od nowa</button>
      <div className="safety-links">
        <a href="https://play.google.com/store/apps/details?id=pl.pansa.dronetower" target="_blank" rel="noopener noreferrer"><b>DroneTower</b><small>Otwórz oficjalną aplikację PAŻP w Google Play ↗</small></a>
        <a href="https://dronemap.pansa.pl/" target="_blank" rel="noreferrer"><b>DroneMap</b><small>Mapa stref geograficznych PAŻP ↗</small></a>
        <a href="https://www.pansa.pl/strefy-geograficzne/" target="_blank" rel="noreferrer"><b>Zasady stref geograficznych</b><small>Oficjalne informacje PAŻP ↗</small></a>
      </div>
      <div className="safety-warning"><b>Ważne</b><p>Ta lista jest pomocnicza i nie ocenia legalności lotu. SKYLOG AI nie pobiera jeszcze oficjalnych danych o aktywnych strefach i nie zastępuje DroneTower. Przestrzeń powietrzna jest dynamiczna. Ostateczną weryfikację wykonaj bezpośrednio w systemach PAŻP przed każdym lotem.</p></div>
    </section>
  );
}
