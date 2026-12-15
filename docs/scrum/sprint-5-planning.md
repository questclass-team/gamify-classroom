# 📋 Raport ze spotkania – Sprint Planning, Sprint 5

| | |
|---|---|
| **Data** | 09.12.2026 |
| **Miejsce** | Laboratorium, WMiI UAM |
| **Sprint** | 09.12.2026 – 16.12.2026 |
| **Product Owner** | Kajetan Muczyński |
| **Scrum Master** | Piotr Codogni |
| **Deweloperzy** | Artem Isianov, Piotr Codogni, Kajetan Muczyński, Kiryl Kavaliou, Mykyta Kyslytsia |

## 🎯 Cel spotkania

Wybór user stories do piątego sprintu i podział zadań. Planowanie odbyło się zaraz po przeglądzie sprintu 4 ([raport](sprint-4-review.md)).

## 🏁 Cel sprintu

> Nauczyciel opisuje fabułę grupy, przyznaje nagrody za typowe aktywności jednym kliknięciem i cofa błędnie przyznane punkty (SCRUM-78), a w kursie działają zadania i testy z oceną zapisaną w core i punktami w walucie grupy (SCRUM-101).

## 📌 Wybrane user stories

| Klucz | User story | Wymagania |
|---|---|---|
| SCRUM-78 | Fabuła, aktywności i cofanie nagród | FR-09, FR-13, FR-16, NFR-02, NFR-04 |
| SCRUM-101 | Zadania i testy w kursie (wydzielone z SCRUM-40) | rozszerzenie poza listą FR, NFR-02 |

## 👥 Podział pracy

| Zadania | Serwis | Zakres | Osoba |
|---|---|---|---|
| SCRUM-79, 80 | game | fabuła grupy, aktywności z domyślną nagrodą, cofanie przyznanych punktów z powodem | Piotr |
| SCRUM-103 | game | wewnętrzny endpoint nagród dla core (token serwisowy) | Piotr |
| SCRUM-81 | frontend | fabuła i aktywności w konfiguracji nauczyciela, szybkie nagrody, cofanie nagrody | Artem |
| SCRUM-82 | frontend | fabuła u studenta (nagłówek grupy, „Zasady”), cofnięte nagrody w Kronice | Mykyta |
| SCRUM-83 | testy | testy fabuły, aktywności i cofania nagród | Kajetan |
| SCRUM-44, 46 | core | zadania (oddawanie prac, ocenianie) i testy (pytania, podejścia, automatyczna ocena) | Kiryl |
| SCRUM-45, 47 | frontend | widoki zadań i testów, gotowe na mockach w sprincie 4 (#63, #64); scalenie i podłączenie do core | Mykyta |

## 💬 Omówione tematy

- **Podział SCRUM-78** – backend w serwisie game (Piotr); frontend podzielony tak, żeby nie zmieniać tych samych widoków: strona nauczyciela (konfiguracja, przyznawanie, cofanie) – Artem, strona studenta (fabuła, Kronika) – Mykyta. Kontrakt pól API w Jirze i w `docs/api.md`.
- **Cofanie nagród** – cofnięta nagroda zostaje w historii z datą i powodem, ale nie liczy się do salda, rangi ani rankingu; saldo nie może spaść poniżej zera, także gdy student wydał już punkty w sklepie (NFR-04).
- **Punkty z kursu** – oceny zadań i wyniki testów core przekazuje do game przez wewnętrzny endpoint z tokenem serwisowym (SCRUM-103); szczegóły Piotr i Kiryl ustalają w zadaniu.

## ⚠️ Problemy i ryzyka

- **Backend kursu** – zadania i testy (SCRUM-44, 46) nadal u jednej osoby; testy mogą przejść do sprintu 6.
- **Zależności między serwisami** – frontend i core zależą od kontraktów game; frontend pracuje na mockach (MSW) i bez nowych pól z backendu zachowuje się jak dotąd.

## ✅ Ustalenia

- Sprint trwa od **09.12** do **16.12.2026**.
- SCRUM-102 (dziennik ocen i Kokpit), SCRUM-84 (panel kont) i SCRUM-96 (test obciążeniowy) w sprincie 6.
- Przegląd i odbiór przyrostu na zajęciach **16.12.2026**.
