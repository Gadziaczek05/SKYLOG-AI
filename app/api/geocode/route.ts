import { NextRequest, NextResponse } from "next/server";

type Place = { id: string; label: string; lat: number; lng: number };
type JsonObject = Record<string, unknown>;
function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function inPoland(lat: number, lng: number) {
  return Number.isFinite(lat) && Number.isFinite(lng) &&
    lat >= 48.5 && lat <= 56.5 && lng >= 13.5 && lng <= 25.5;
}

export async function GET(request: NextRequest) {
  const latParam = request.nextUrl.searchParams.get("lat");
  const lonParam = request.nextUrl.searchParams.get("lon");
  if (latParam !== null || lonParam !== null) {
    const lat = Number(latParam), lng = Number(lonParam);
    if (!inPoland(lat, lng)) return NextResponse.json({ error: "Współrzędne są poza obsługiwanym obszarem." }, { status: 400 });
    try {
      const params = new URLSearchParams({ lat: String(lat), lon: String(lng), lang: "pl" });
      const response = await fetch("https://photon.komoot.io/reverse?" + params, {
        headers: { Accept: "application/json" }, signal: AbortSignal.timeout(7000), cache: "no-store",
      });
      if (!response.ok) throw new Error("Reverse geocoding unavailable");
      const data: unknown = await response.json();
      const features = isObject(data) && Array.isArray(data.features) ? data.features : [];
      const feature = features[0];
      const properties = isObject(feature) && isObject(feature.properties) ? feature.properties : {};
      const label = [properties.name, properties.street, properties.housenumber, properties.city, properties.county, properties.state]
        .filter((part): part is string => typeof part === "string" && part.length > 0)
        .filter((part, index, all) => all.indexOf(part) === index).join(", ");
      return NextResponse.json({ label: label || lat.toFixed(5) + ", " + lng.toFixed(5) }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      return NextResponse.json({ label: lat.toFixed(5) + ", " + lng.toFixed(5) }, { headers: { "Cache-Control": "no-store" } });
    }
  }

  const query = request.nextUrl.searchParams.get("q")?.trim();
  if (!query || query.length < 2 || query.length > 120) {
    return NextResponse.json({ results: [], error: "Wpisz co najmniej 2 znaki." }, { status: 400 });
  }

  try {
    let results: Place[] = [];
    try {
      const params = new URLSearchParams({ q: query, limit: "6", lang: "pl", lat: "52.1", lon: "19.4" });
      const response = await fetch(`https://photon.komoot.io/api/?${params}`, {
        headers: { Accept: "application/json" }, signal: AbortSignal.timeout(7000), cache: "no-store",
      });
      if (!response.ok) throw new Error("Photon unavailable");
      const data: unknown = await response.json();
      const features = isObject(data) && Array.isArray(data.features) ? data.features : [];
      results = features.flatMap((feature: unknown, index: number) => {
        if (!isObject(feature) || !isObject(feature.geometry) || !Array.isArray(feature.geometry.coordinates)) return [];
        const [rawLng, rawLat] = feature.geometry.coordinates;
        const lat = typeof rawLat === "number" ? rawLat : Number.NaN;
        const lng = typeof rawLng === "number" ? rawLng : Number.NaN;
        if (!inPoland(lat, lng)) return [];
        const p = isObject(feature.properties) ? feature.properties : {};
        const label = [p.name, p.street, p.housenumber, p.postcode, p.city, p.state]
          .filter((v): v is string => typeof v === "string" && v.length > 0)
          .filter((v, i, a) => a.indexOf(v) === i).join(", ");
        return label ? [{ id: `photon-${index}`, label, lat, lng }] : [];
      });
    } catch {
      const params = new URLSearchParams({
        q: query, format: "jsonv2", limit: "6", country: "Poland",
        viewbox: "13.5,56.5,25.5,48.5", bounded: "1",
      });
      const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
        headers: { Accept: "application/json", "User-Agent": "SKYLOG-AI/1.0 (map search)" },
        signal: AbortSignal.timeout(9000), cache: "no-store",
      });
      if (!response.ok) throw new Error("Nominatim unavailable");
      const data: unknown = await response.json();
      results = (Array.isArray(data) ? data : []).flatMap((item: unknown, index: number) => {
        if (!isObject(item)) return [];
        const lat = Number(item.lat), lng = Number(item.lon);
        if (!inPoland(lat, lng)) return [];
        return [{ id: `nominatim-${index}`, label: String(item.display_name ?? query).split(",").slice(0, 4).join(", "), lat, lng }];
      });
    }
    return NextResponse.json({ results }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    try {
      const params = new URLSearchParams({
        name: query,
        count: "8",
        language: "pl",
        format: "json",
      });
      const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(9000),
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Open-Meteo unavailable");
      const data: unknown = await response.json();
      const places = isObject(data) && Array.isArray(data.results) ? data.results : [];
      const results: Place[] = places.flatMap((item: unknown, index: number) => {
        if (!isObject(item)) return [];
        const lat = Number(item.latitude);
        const lng = Number(item.longitude);
        if (!inPoland(lat, lng)) return [];
        const label = [item.name, item.admin2, item.admin1]
          .filter((part): part is string => typeof part === "string" && part.length > 0)
          .filter((part, position, all) => all.indexOf(part) === position)
          .join(", ");
        return label ? [{ id: `open-meteo-${index}`, label, lat, lng }] : [];
      });
      return NextResponse.json({ results }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      return NextResponse.json({ results: [], error: "Wyszukiwanie jest chwilowo niedostępne. Możesz nadal wskazać miejsce bezpośrednio na mapie." }, { status: 502 });
    }
  }
}
