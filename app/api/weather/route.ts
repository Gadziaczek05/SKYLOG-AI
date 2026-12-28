import { NextRequest, NextResponse } from "next/server";

function isPoland(lat: number, lon: number) {
  return Number.isFinite(lat) && Number.isFinite(lon) && lat >= 48.5 && lat <= 56.5 && lon >= 13.5 && lon <= 25.5;
}

export async function GET(request: NextRequest) {
  const lat = Number(request.nextUrl.searchParams.get("lat"));
  const lon = Number(request.nextUrl.searchParams.get("lon"));
  if (!isPoland(lat, lon)) {
    return NextResponse.json({ error: "Podaj prawidłowe współrzędne na terenie Polski." }, { status: 400 });
  }

  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_gusts_10m,wind_direction_10m",
    hourly: "temperature_2m,precipitation_probability,precipitation,weather_code,cloud_cover,visibility,wind_speed_10m,wind_gusts_10m,wind_direction_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,sunrise,sunset",
    forecast_days: "7",
    forecast_hours: "24",
    timezone: "auto",
    wind_speed_unit: "ms"
  });

  try {
    const response = await fetch("https://api.open-meteo.com/v1/forecast?" + params, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12000),
      next: { revalidate: 600 }
    });
    if (!response.ok) throw new Error("Weather provider unavailable");
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || !("current" in data) || !("hourly" in data) || !("daily" in data)) {
      throw new Error("Invalid weather response");
    }
    return NextResponse.json(data, { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=300" } });
  } catch {
    return NextResponse.json({ error: "Nie udało się pobrać prognozy. Spróbuj ponownie za chwilę." }, { status: 502 });
  }
}
