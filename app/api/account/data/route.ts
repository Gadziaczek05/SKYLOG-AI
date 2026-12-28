import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const MAX_BYTES = 2 * 1024 * 1024;

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Wymagane logowanie." }, { status: 401 });
    const { data, error } = await supabase.from("user_data").select("payload, updated_at").eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    return NextResponse.json({ payload: data?.payload ?? null, updatedAt: data?.updated_at ?? null });
  } catch {
    return NextResponse.json({ error: "Nie udało się odczytać danych konta. Sprawdź konfigurację bazy." }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Wymagane logowanie." }, { status: 401 });
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > MAX_BYTES) return NextResponse.json({ error: "Kopia danych przekracza limit 2 MB." }, { status: 413 });
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "Nieprawidłowy format danych." }, { status: 400 }); }
    if (!body || typeof body !== "object" || Array.isArray(body) || !("payload" in body)) return NextResponse.json({ error: "Brak danych do synchronizacji." }, { status: 400 });
    const payload = (body as { payload: unknown }).payload;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return NextResponse.json({ error: "Nieprawidłowa kopia danych." }, { status: 400 });
    const { error } = await supabase.from("user_data").upsert({ user_id: user.id, payload, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) throw error;
    return NextResponse.json({ ok: true, updatedAt: new Date().toISOString() });
  } catch {
    return NextResponse.json({ error: "Nie udało się zapisać danych w chmurze. Sprawdź tabelę user_data i polityki RLS." }, { status: 500 });
  }
}
