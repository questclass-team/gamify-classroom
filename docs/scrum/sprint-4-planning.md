# 📋 Raport ze spotkania – Sprint Planning, Sprint 4

| | |
|---|---|
| **Data** | 02.12.2026 |
| **Miejsce** | Laboratorium, WMiI UAM |
| **Sprint** | 02.12.2026 – 09.12.2026 |
| **Product Owner** | Kiryl Kavaliou |
| **Scrum Master** | Kajetan Muczyński |
| **Deweloperzy** | Artem Isianov, Piotr Codogni, Kajetan Muczyński, Kiryl Kavaliou, Mykyta Kyslytsia |

## 🎯 Cel spotkania

Wybór user stories do czwartego sprintu i podział zadań. Planowanie odbyło się zaraz po przeglądzie sprintu 3 ([raport](sprint-3-review.md)).

## 🏁 Cel sprintu

> Nauczyciel eksportuje wyniki grywalizacji do CSV (SCRUM-14), a w grupie działa kurs: przegląd, harmonogram, zadania, testy, oceny i kokpit (SCRUM-40). Widoki archiwizacji grup i roli nauczyciela (SCRUM-66).

## 📌 Wybrane user stories

| Klucz | User story | Wymagania |
|---|---|---|
| SCRUM-14 | Eksport wyników grywalizacji | FR-28 |
| SCRUM-40 | Kurs w grupie zajęciowej | rozszerzenie poza listą FR |
| SCRUM-66 | Rola nauczyciela oraz edycja i archiwizacja grup – widoki | FR-05, FR-06 |

## 👥 Podział pracy

| Zadania | Serwis | Zakres | Osoba |
|---|---|---|---|
| SCRUM-69, 70 | game | eksport CSV: stany waluty, rangi, ranking i przełożenia na zaliczenie | Piotr |
| SCRUM-71, 72 | game, frontend | eksport CSV historii nagród i zakupów, zakładka „Eksport” | Artem |
| SCRUM-73, 74 | infra | testy eksportu (zgodność danych, uprawnienia) i scenariusz end-to-end | Kajetan |
| SCRUM-42, 44, 46, 48, 50 | core | kurs, zadania, testy, dziennik ocen, notatki i kalendarz | Kiryl |
| SCRUM-41, 43, 45, 47, 49, 51 | frontend | projekt i widoki kursu, zadań, testów, ocen i Kokpitu | Mykyta |
| SCRUM-75, 76 | frontend | zmiana nazwy i archiwizacja grupy, rola nauczyciela w panelu administratora | Mykyta |

## 💬 Omówione tematy

- **Kontrakt kursu** – frontend proponuje kontrakt API (`frontend/src/api/course.ts` i pozostałe pliki `api/`) i pracuje na mockach (MSW); backend core go implementuje albo zgłasza zmiany w Jirze.
- **Eksport** – wszystkie pliki CSV mają wspólny format: UTF-8 z BOM, separator „;”, polskie nagłówki, nazwa `<grupa>-<rodzaj>-<RRRR-MM-DD>.csv`.

## ⚠️ Problemy i ryzyka

- **Duży zakres backendu kursu** – pięć zadań core u jednej osoby; zakres może wymagać podziału na kolejne sprinty.

## ✅ Ustalenia

- Sprint trwa od **02.12** do **09.12.2026**.
- Przegląd i odbiór przyrostu na zajęciach **09.12.2026**.
