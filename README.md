# SKYLOG AI

Platforma do zarządzania operacjami dronowymi. Aktualna wersja rozwojowa MVP.

## Technologie

* Next.js App Router
* React i TypeScript
* PWA: manifest i podstawowy Service Worker
* Leaflet i React Leaflet
* Dane lokalne w pamięci przeglądarki

## Uruchomienie lokalne

Wymagany Node.js 20.9 lub nowszy.

```bash
npm install
npm run dev
```

Otwórz http://localhost:3000.

## Dostępne moduły

* Dashboard i dziennik lotów z edycją, usuwaniem i statystykami.
* Eksport CSV oraz raport do wydruku lub PDF.
* Pełna kopia zapasowa JSON obejmująca loty, akumulatory, punkty mapy, checklistę przed lotem, profil drona i plany misji.
* Import kopii z walidacją podstawowej struktury danych. Obsługiwane są również starsze kopie dziennika lotów.
* Interaktywna mapa Polski z własnymi punktami i wyszukiwaniem miejsc.
* Lista kontrolna przed lotem z odnośnikami do oficjalnych źródeł PAŻP.
* Profil drona i planer misji.

## Kopie zapasowe i przenoszenie danych

W module dziennika lotów użyj funkcji kopii JSON, aby wyeksportować wszystkie lokalne dane aplikacji. Na drugim urządzeniu otwórz SKYLOG AI, wybierz import kopii i wskaż pobrany plik. Import zastępuje dane modułów zawartych w kopii na urządzeniu docelowym. Przed importem utwórz kopię aktualnych danych.

Kopia jest plikiem użytkownika. Aplikacja nie wysyła jej automatycznie na serwer.

## Konta i synchronizacja chmurowa

Aplikacja zawiera integrację logowania e-mail i hasłem przez Supabase oraz prywatny endpoint synchronizacji danych użytkownika. Każde konto ma osobny rekord w tabeli `user_data`, chroniony politykami Row Level Security.

Konfiguracja wdrożenia:

1. Utwórz projekt w Supabase.
2. W SQL Editor uruchom zawartość `supabase/schema.sql`.
3. W ustawieniach Authentication skonfiguruj adres URL wdrożonej aplikacji i dozwolone adresy przekierowań.
4. Dodaj `NEXT_PUBLIC_SUPABASE_URL` i `NEXT_PUBLIC_SUPABASE_ANON_KEY` do zmiennych środowiskowych Vercel. Wartości znajdziesz w ustawieniach API projektu Supabase.
5. Wdróż aplikację ponownie.

W sekcji „Moje konto” użytkownik może utworzyć konto, zalogować się, wysłać lokalne dane do chmury lub pobrać dane konta na urządzenie. Pobieranie zastępuje odpowiednie lokalne dane, dlatego przed nim należy wykonać kopię JSON. Nie używaj klucza `service_role` w aplikacji ani w zmiennych `NEXT_PUBLIC_*`.

Plik `.env.example` zawiera nazwy wymaganych zmiennych dla uruchomienia lokalnego.

## Bezpieczeństwo operacji

Mapa SKYLOG AI służy do planowania i zapisywania miejsc. Nie przedstawia wiarygodnego, bieżącego obrazu aktywnych stref ani zezwoleń. Checklista nie ocenia legalności lotu i nie zastępuje DroneTower. Przed każdym lotem sprawdź aktualne warunki bezpośrednio w oficjalnych systemach PAŻP.

## Kontrola jakości

```bash
npm run lint
npm run typecheck
npm run build
``
