# SKYLOG AI

Platforma do zarządzania operacjami dronowymi. Wersja MVP 0.1.0.

## Technologie
- Next.js App Router
- React + TypeScript
- PWA: Web App Manifest i Service Worker
- CSS bez zewnętrznego frameworka

## Uruchomienie lokalne
Wymagany Node.js 20.9 lub nowszy.

```bash
npm install
npm run dev
```

Otwórz http://localhost:3000.

## Aktualny zakres
- Responsywny dashboard w stylistyce dark navy / blue
- Nawigacja po modułach aplikacji
- Dziennik lotów z formularzem dodawania wpisów
- Statystyki nalotu i lokalizacji
- Manifest PWA, ikona i podstawowy cache aplikacji

## Ważne ograniczenia MVP
Dane lotów są obecnie demonstracyjne i przechowywane wyłącznie w stanie aplikacji. Nie ma jeszcze logowania, trwałej bazy danych, rzeczywistej mapy ani integracji pogodowej. Widok mapy jest makietą interfejsu. Moduły te będą wdrażane etapami.

## Plan rozwoju
1. Supabase Auth, PostgreSQL i polityki RLS
2. Trwały dziennik lotów i profile operatorów
3. Mapa MapLibre z rzeczywistymi lokalizacjami
4. Dane pogodowe Open-Meteo
5. Galeria materiałów i asystent AI

## Bezpieczeństwo
Nie umieszczaj kluczy API ani sekretów w kodzie klienta. Integracje wymagające sekretów muszą przechodzić przez serwer.
