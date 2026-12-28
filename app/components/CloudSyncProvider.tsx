"use client";

"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

const DATA_KEYS = [
  "skylog-ai-flights-v1",
  "skylog-ai-batteries-v1",
  "skylog-ai-map-points-v1",
  "skylog-ai-preflight-v1",
  "skylog-ai-preflight-last-approved-v1",
  "skylog-ai-aircraft-v1",
  "skylog-ai-missions-v1",
  "skylog-ai-weather-limits-v1",
  "skylog-ai-flight-reports-v1",
] as const;

type CloudResponse = {
  payload?: Record<string, unknown> | null;
  updatedAt?: string | null;
  error?: string;
};

function readData() {
  const payload: Record<string, unknown> = {};
  for (const key of DATA_KEYS) {
    const raw = localStorage.getItem(key);
    if (raw === null) payload[key] = null;
    else {
      try { payload[key] = JSON.parse(raw); }
      catch { payload[key] = raw; }
    }
  }
  return payload;
}

async function readCloud(): Promise<CloudResponse> {
  const response = await fetch("/api/account/data", { cache: "no-store" });
  const result = await response.json() as CloudResponse;
  if (!response.ok) throw new Error(result.error ?? "Nie udało się odczytać chmury.");
  return result;
}

async function writeCloud() {
  const response = await fetch("/api/account/data", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ payload: readData() }),
  });
  const result = await response.json() as CloudResponse;
  if (!response.ok) throw new Error(result.error ?? "Nie udało się zapisać chmury.");
  return result;
}

function sameData(payload: Record<string, unknown>) {
  const local = readData();
  return DATA_KEYS.every(key => JSON.stringify(local[key] ?? null) === JSON.stringify(payload[key] ?? null));
}

function applyCloud(payload: Record<string, unknown>) {
  for (const key of DATA_KEYS) {
    const value = payload[key];
    if (value === undefined || value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
  }
}

export default function CloudSyncProvider() {
  useEffect(() => {
    let disposed = false;
    let applyingCloud = false;
    let saveTimer: ReturnType<typeof setTimeout> | undefined;
    let pollTimer: ReturnType<typeof setInterval> | undefined;
    let lastCloudUpdate: string | null = null;
    let syncing = false;
    let pendingSave = false;
    let activeUserId: string | null = null;

    const announce = (status: string) => {
      window.dispatchEvent(new CustomEvent("skylog-cloud-status", { detail: status }));
    };

    const syncInitial = async (userId: string) => {
      if (syncing || disposed) return;
      syncing = true;
      activeUserId = userId;
      announce("Synchronizuję dane z chmurą…");
      try {
        const cloud = await readCloud();
        if (disposed || activeUserId !== userId) return;
        if (cloud.payload) {
          lastCloudUpdate = cloud.updatedAt ?? null;
          if (!sameData(cloud.payload)) {
            applyingCloud = true;
            applyCloud(cloud.payload);
            applyingCloud = false;
            announce("Dane pobrane z chmury");
            window.location.reload();
          } else {
            announce("Dane są aktualne");
          }
        } else {
          const saved = await writeCloud();
          lastCloudUpdate = saved.updatedAt ?? null;
          announce("Dane zapisane w chmurze");
        }
      } catch {
        applyingCloud = false;
        announce("Błąd synchronizacji. Sprawdź połączenie.");
      } finally {
        syncing = false;
      }
    };

    const scheduleSave = () => {
      if (applyingCloud || !activeUserId) return;
      pendingSave = true;
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(async () => {
        if (syncing) { pendingSave = true; return; }
        syncing = true;
        pendingSave = false;
        announce("Zapisywanie zmian w chmurze…");
        try {
          const result = await writeCloud();
          lastCloudUpdate = result.updatedAt ?? new Date().toISOString();
          announce("Wszystkie zmiany zapisane");
        } catch {
          announce("Nie udało się zapisać zmian. Ponowię próbę przy kolejnej zmianie.");
        } finally {
          syncing = false;
          if (pendingSave) scheduleSave();
        }
      }, 1200);
    };

    const originalSetItem = Storage.prototype.setItem;
    const originalRemoveItem = Storage.prototype.removeItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      originalSetItem.call(this, key, value);
      if (this === window.localStorage && (DATA_KEYS as readonly string[]).includes(key)) scheduleSave();
    };
    Storage.prototype.removeItem = function (key: string) {
      originalRemoveItem.call(this, key);
      if (this === window.localStorage && (DATA_KEYS as readonly string[]).includes(key)) scheduleSave();
    };

    const supabase = createClient();
    const start = async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) await syncInitial(data.session.user.id);
    };
    void start();
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session?.user) {
        activeUserId = null;
        if (pollTimer) clearInterval(pollTimer);
        announce("Synchronizacja wyłączona");
        return;
      }
      if (event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") {
        if (activeUserId !== session.user.id) void syncInitial(session.user.id);
      }
    });

    pollTimer = setInterval(async () => {
      if (!activeUserId || syncing || pendingSave) return;
      try {
        const cloud = await readCloud();
        if (cloud.payload && cloud.updatedAt && lastCloudUpdate && cloud.updatedAt !== lastCloudUpdate) {
          syncing = true;
          applyingCloud = true;
          applyCloud(cloud.payload);
          applyingCloud = false;
          lastCloudUpdate = cloud.updatedAt;
          announce("Odebrano zmiany z innego urządzenia");
          window.location.reload();
        }
      } catch {
        announce("Chwilowy problem z synchronizacją");
      } finally {
        syncing = false;
      }
    }, 30000);

    return () => {
      disposed = true;
      authListener.subscription.unsubscribe();
      if (saveTimer) clearTimeout(saveTimer);
      if (pollTimer) clearInterval(pollTimer);
      Storage.prototype.setItem = originalSetItem;
      Storage.prototype.removeItem = originalRemoveItem;
    };
  }, []);

  return null;
}
