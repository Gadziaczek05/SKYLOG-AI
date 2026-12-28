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

## Synchronizacja i konta

Aktualnie aplikacja nie ma logowania ani synchronizacji chmurowej. Dane modułów są przechowywane lokalnie w przeglądarce. Prawdziwa synchronizacja wymaga skonfigurowania projektu backendowego, bazy danych, uwierzytelniania, polityk dostępu do danych i zmiennych środowiskowych. Nie należy umieszczać kluczy serwerowych w kodzie klienta ani w repozytorium.

Przed uruchomieniem synchronizacji należy skonfigurować usługę backendową i wdrożyć migracje bazy danych. Do tego czasu pełna kopia JSON jest podstawowym sposobem przenoszenia danych między urządzeniami.

## Bezpieczeństwo operacji

Mapa SKYLOG AI służy do planowania i zapisywania miejsc. Nie przedstawia wiarygodnego, bieżącego obrazu aktywnych stref ani zezwoleń. Checklista nie ocenia legalności lotu i nie zastępuje DroneTower. Przed każdym lotem sprawdź aktualne warunki bezpośrednio w oficjalnych systemach PAŻP.

## Kontrola jakości

```bash
npm run lint
npm run typecheck
npm run build
``
