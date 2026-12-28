"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const DATA_KEYS = [
  "skylog-ai-flights-v1", "skylog-ai-batteries-v1", "skylog-ai-map-points-v1",
  "skylog-ai-preflight-v1", "skylog-ai-preflight-last-approved-v1",
  "skylog-ai-aircraft-v1", "skylog-ai-missions-v1", "skylog-ai-weather-limits-v1",
  "skylog-ai-flight-reports-v1"
] as const;

type UserInfo = { id: string; email?: string };
type CloudResult = { payload?: Record<string, unknown> | null; updatedAt?: string | null; error?: string };

function readLocalData() {
  const data: Record<string, unknown> = {};
  for (const key of DATA_KEYS) {
    const raw = localStorage.getItem(key);
    if (raw === null) { data[key] = null; continue; }
    try { data[key] = JSON.parse(raw); }
    catch { data[key] = raw; }
  }
  return data;
}

export default function AccountPanel() {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [cloudUpdatedAt, setCloudUpdatedAt] = useState<string | null>(null);
  const [configured, setConfigured] = useState(true);
  const [syncStatus, setSyncStatus] = useState("Synchronizacja uruchomi się automatycznie.");

  useEffect(() => {
    const onCloudStatus = (event: Event) => setSyncStatus((event as CustomEvent<string>).detail);
    window.addEventListener("skylog-cloud-status", onCloudStatus);
    return () => window.removeEventListener("skylog-cloud-status", onCloudStatus);
  }, []);

  useEffect(() => {
    let active = true;
    try {
      const supabase = createClient();
      supabase.auth.getUser().then(({ data }) => { if (active) setUser(data.user ? { id: data.user.id, email: data.user.email } : null); }).catch(() => { if (active) setConfigured(false); });
      const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
        if (active) setUser(session?.user ? { id: session.user.id, email: session.user.email } : null);
      });
      return () => { active = false; listener.subscription.unsubscribe(); };
    } catch { setConfigured(false); return () => { active = false; }; }
  }, []);

  async function submitAuth(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const supabase = createClient();
      const result = mode === "register"
        ? await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: { emailRedirectTo: window.location.origin },
          })
        : await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) throw result.error;
      if (mode === "register" && !result.data.session) setMessage("Konto utworzone. Potwierdź adres e-mail, a następnie zaloguj się.");
      else setMessage("Logowanie zakończone. Konto jest gotowe.");
      setUser(result.data.user ? { id: result.data.user.id, email: result.data.user.email } : null);
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Nie udało się wykonać operacji."); }
    finally { setBusy(false); }
  }

  async function signOut() {
    setBusy(true);
    try { await createClient().auth.signOut(); setUser(null); setMessage("Wylogowano. Dane lokalne pozostają na tym urządzeniu."); }
    catch { setMessage("Nie udało się wylogować."); }
    finally { setBusy(false); }
  }

  async function upload() {
    setBusy(true); setMessage("");
    try {
      const payload = readLocalData();
      const response = await fetch("/api/account/data", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ payload }) });
      const result = await response.json() as CloudResult;
      if (!response.ok) throw new Error(result.error ?? "Błąd zapisu w chmurze.");
      setCloudUpdatedAt(result.updatedAt ?? new Date().toISOString());
      setMessage("Dane z tego urządzenia zapisano na Twoim koncie.");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Nie udało się zsynchronizować danych."); }
    finally { setBusy(false); }
  }

  async function download() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/account/data", { cache: "no-store" });
      const result = await response.json() as CloudResult;
      if (!response.ok) throw new Error(result.error ?? "Błąd pobierania danych.");
      if (!result.payload) { setMessage("Na koncie nie ma jeszcze kopii danych."); return; }
      if (!window.confirm("Pobranie danych z chmury zastąpi odpowiednie dane lokalne na tym urządzeniu. Najpierw wykonaj kopię JSON. Kontynuować?")) return;
      for (const key of DATA_KEYS) {
        const value = result.payload[key];
        if (value === undefined || value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
      }
      setCloudUpdatedAt(result.updatedAt ?? null);
      setMessage("Pobrano dane konta. Odświeżam moduły aplikacji.");
      window.location.reload();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Nie udało się pobrać danych."); }
    finally { setBusy(false); }
  }

  return <section className="account-workspace">
    <div className="account-intro"><span className="eyebrow">SKYLOG CLOUD</span><h2>Twoje konto SKYLOG AI</h2><p>Logowanie i prywatna kopia danych przypisana do Twojego konta.</p></div>
    {!configured ? <div className="account-message">Backend konta nie jest jeszcze skonfigurowany. Administrator wdrożenia musi dodać zmienne Supabase opisane w pliku .env.example.</div> : user ? <>
      <div className="account-user"><div className="account-avatar">{(user.email?.[0] ?? "U").toUpperCase()}</div><div><b>{user.email}</b><small>Aktywna sesja konta</small></div><button className="secondary-button" type="button" onClick={signOut} disabled={busy}>Wyloguj</button></div>
      <div className="account-cloud"><b>Synchronizacja automatyczna</b><p>Zmiany są zapisywane w chmurze automatycznie. Po zalogowaniu aplikacja pobiera dane konta, a zmiany z innych urządzeń sprawdza cyklicznie.</p><div className="account-sync-status" role="status"><span className="account-sync-dot" />{syncStatus}</div></div>
    </> : <form className="account-form" onSubmit={submitAuth}><div className="account-tabs"><button type="button" className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>Logowanie</button><button type="button" className={mode === "register" ? "active" : ""} onClick={() => setMode("register")}>Utwórz konto</button></div><label>Adres e-mail<input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required/></label><label>Hasło<input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} value={password} onChange={event => setPassword(event.target.value)} required/></label><button className="primary-button" type="submit" disabled={busy}>{busy ? "Proszę czekać…" : mode === "login" ? "Zaloguj się" : "Utwórz konto"}</button></form>}
    {message && <p className="account-message" role="status">{message}</p>}
    <p className="account-security">Dane są odczytywane i zapisywane wyłącznie w sesji zalogowanego użytkownika. Nie udostępniaj nikomu hasła ani kluczy projektu Supabase.</p>
  </section>;
}
