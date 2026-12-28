"use client";

import { useMemo, useState } from "react";

type Flight = { id: number; place: string; date: string; duration: number; status: string };
const initialFlights: Flight[] = [
  { id: 1, place: "Rutki Marszewice", date: "28.12.2026", duration: 18, status: "Zakończony" },
  { id: 2, place: "Ciechanów", date: "26.12.2026", duration: 24, status: "Zakończony" },
  { id: 3, place: "Siedlce", date: "22.12.2026", duration: 16, status: "Zakończony" }
];

const nav = [
  ["overview", "Przegląd", "◫"],
  ["flights", "Dziennik lotów", "✈"],
  ["map", "Mapa operacji", "⌖"],
  ["weather", "Pogoda", "☼"],
  ["media", "Centrum mediów", "▧"],
  ["copilot", "AI Copilot", "✳"]
] as const;

export default function Home() {
  const [active, setActive] = useState("overview");
  const [flights, setFlights] = useState(initialFlights);
  const [showForm, setShowForm] = useState(false);
  const [place, setPlace] = useState("");
  const [duration, setDuration] = useState("20");
  const [notice, setNotice] = useState("");
  const totalMinutes = useMemo(() => flights.reduce((sum, f) => sum + f.duration, 0), [flights]);

  function addFlight(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!place.trim()) return;
    setFlights([{ id: Date.now(), place: place.trim(), date: new Date().toLocaleDateString("pl-PL"), duration: Math.max(1, Number(duration) || 1), status: "Zakończony" }, ...flights]);
    setPlace("");
    setDuration("20");
    setShowForm(false);
    setNotice("Lot dodany do dziennika.");
    window.setTimeout(() => setNotice(""), 2600);
  }

  const section = nav.find(([id]) => id === active)?.[1] ?? "Przegląd";

  return (
    <main className="shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={() => setActive("overview")}>
          <span className="brand-mark">S<span>✦</span></span>
          <span><b>SKYLOG</b><small>AI OPERATIONS</small></span>
        </a>
        <div className="workspace-label">WORKSPACE</div>
        <div className="workspace"><span className="workspace-dot" /> Osobisty hangar <span className="chevron">⌄</span></div>
        <div className="nav-label">MENU GŁÓWNE</div>
        <nav className="nav-list" aria-label="Nawigacja główna">
          {nav.map(([id, label, icon]) => (
            <button key={id} className={active === id ? "nav-item active" : "nav-item"} onClick={() => setActive(id)}>
              <span className="nav-icon">{icon}</span><span>{label}</span>{id === "copilot" && <span className="soon">BETA</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="plan-card"><div className="plan-icon">✧</div><b>Skylog Starter</b><p>Twoje centrum operacji dronowych.</p><span>PLAN BEZPŁATNY</span></div>
          <div className="profile"><div className="avatar">K</div><div><b>Operator</b><small>Plan osobisty</small></div><span className="more">•••</span></div>
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <div className="breadcrumbs">Workspace <span>/</span> <b>{section}</b></div>
          <div className="top-actions"><span className="system-status"><i /> System operacyjny</span><button className="icon-button" aria-label="Powiadomienia">♧</button><div className="avatar small">K</div></div>
        </header>

        <div className="content">
          <div className="welcome-row">
            <div><div className="eyebrow">PONIEDZIAŁEK, 28 GRUDNIA 2026 <span>•</span> CENTRUM DOWODZENIA</div><h1>{active === "overview" ? "Dzień dobry, Operatorze" : section}</h1><p className="subheading">Wszystkie Twoje operacje dronowe w jednym miejscu.</p></div>
            <button className="primary-button" onClick={() => { setActive("flights"); setShowForm(true); }}><span>＋</span> Zarejestruj lot</button>
          </div>

          {notice && <div className="toast">✓ {notice}</div>}

          {active === "overview" && <>
            <div className="stat-grid">
              <article className="stat-card"><div className="stat-top"><span>ŁĄCZNA LICZBA LOTÓW</span><span className="stat-symbol blue">✈</span></div><div className="stat-value">{flights.length.toString().padStart(2, "0")}<small> loty</small></div><div className="stat-foot"><span className="positive">↗ Aktywność</span><span>Wszystkie zapisane</span></div></article>
              <article className="stat-card"><div className="stat-top"><span>ŁĄCZNY CZAS LOTU</span><span className="stat-symbol purple">◷</span></div><div className="stat-value">{Math.floor(totalMinutes / 60)}<small> h </small>{totalMinutes % 60}<small> min</small></div><div className="stat-foot"><span className="positive">↗ Nalot</span><span>Łączny czas</span></div></article>
              <article className="stat-card"><div className="stat-top"><span>LOKALIZACJE</span><span className="stat-symbol cyan">⌖</span></div><div className="stat-value">{new Set(flights.map(f => f.place)).size.toString().padStart(2, "0")}<small> miejsc</small></div><div className="stat-foot"><span className="neutral">● Zapisane</span><span>Miejsca operacji</span></div></article>
              <article className="stat-card"><div className="stat-top"><span>STATUS SYSTEMU</span><span className="stat-symbol green">◈</span></div><div className="stat-value status-value">ONLINE</div><div className="stat-foot"><span className="positive">● Gotowy</span><span>Wersja 0.1.0</span></div></article>
            </div>

            <div className="dashboard-grid">
              <article className="panel map-panel">
                <div className="panel-heading"><div><h2>Obszar operacyjny</h2><p>Podgląd zapisanych lokalizacji</p></div><button className="text-button" onClick={() => setActive("map")}>Otwórz mapę ↗</button></div>
                <div className="map-preview">
                  <div className="map-grid" />
                  <div className="map-river" />
                  <div className="map-road road-one" /><div className="map-road road-two" /><div className="map-road road-three" />
                  <div className="map-label label-one">MAZOWIECKIE</div><div className="map-label label-two">POLSKA</div>
                  <div className="map-pin pin-one"><span /></div><div className="map-pin pin-two"><span /></div><div className="map-pin pin-three"><span /></div>
                  <div className="map-legend"><i /> Zapisane lokalizacje <span>•</span> Podgląd demonstracyjny</div>
                  <div className="map-coordinates">52° N&nbsp; 21° E</div>
                </div>
              </article>

              <article className="panel activity-panel">
                <div className="panel-heading"><div><h2>Ostatnia aktywność</h2><p>Najnowsze operacje</p></div><button className="text-button" onClick={() => setActive("flights")}>Zobacz wszystkie ↗</button></div>
                <div className="activity-list">{flights.slice(0, 3).map(f => <div className="activity-row" key={f.id}><div className="activity-icon">✈</div><div className="activity-info"><b>{f.place}</b><small>{f.date} · {f.duration} min</small></div><span className="completed">Zakończony</span></div>)}</div>
              </article>
            </div>
            <article className="panel quick-panel"><div className="panel-heading"><div><h2>Szybki dostęp</h2><p>Najczęściej używane funkcje</p></div></div><div className="quick-grid">
              <button onClick={() => {setActive("flights"); setShowForm(true);}}><span className="quick-icon blue">＋</span><b>Dodaj lot</b><small>Uzupełnij dziennik</small><span className="quick-arrow">↗</span></button>
              <button onClick={() => setActive("map")}><span className="quick-icon cyan">⌖</span><b>Mapa operacji</b><small>Przeglądaj lokalizacje</small><span className="quick-arrow">↗</span></button>
              <button onClick={() => setActive("weather")}><span className="quick-icon purple">☼</span><b>Warunki pogodowe</b><small>Sprawdź pogodę</small><span className="quick-arrow">↗</span></button>
              <button onClick={() => setActive("media")}><span className="quick-icon orange">▧</span><b>Centrum mediów</b><small>Twoje materiały</small><span className="quick-arrow">↗</span></button>
            </div></article>
          </>}

          {active === "flights" && <article className="panel table-panel"><div className="panel-heading"><div><h2>Dziennik lotów</h2><p>Rejestr Twoich operacji</p></div><button className="primary-button compact" onClick={() => setShowForm(!showForm)}>＋ Dodaj lot</button></div>
            {showForm && <form className="flight-form" onSubmit={addFlight}><label>Lokalizacja<input value={place} onChange={e => setPlace(e.target.value)} placeholder="np. Rutki Marszewice" required /></label><label>Czas lotu (minuty)<input type="number" min="1" max="1440" value={duration} onChange={e => setDuration(e.target.value)} required /></label><button className="primary-button compact" type="submit">Zapisz lot</button></form>}
            <div className="table-wrap"><table><thead><tr><th>LOKALIZACJA</th><th>DATA</th><th>CZAS LOTU</th><th>STATUS</th></tr></thead><tbody>{flights.map(f => <tr key={f.id}><td><b>{f.place}</b></td><td>{f.date}</td><td>{f.duration} min</td><td><span className="completed">Zakończony</span></td></tr>)}</tbody></table></div>
          </article>}

          {active !== "overview" && active !== "flights" && <article className="panel placeholder-panel"><div className="placeholder-icon">{nav.find(n => n[0] === active)?.[2]}</div><span className="eyebrow">MODUŁ W PRZYGOTOWANIU</span><h2>{section}</h2><p>Ten moduł zostanie podłączony w kolejnym etapie. Interfejs SKYLOG AI jest już przygotowany do jego rozbudowy.</p><button className="secondary-button" onClick={() => setActive("overview")}>Wróć do przeglądu</button></article>}

          <footer className="footer"><span>© 2026 SKYLOG AI. Wszystkie systemy gotowe.</span><span>BUILD 0.1.0 <i /> EARLY ACCESS</span></footer>
        </div>
      </section>
    </main>
  );
}