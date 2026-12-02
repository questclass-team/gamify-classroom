# 📋 Raport ze spotkania – Sprint Retrospective, Sprint 3

| | |
|---|---|
| **Data** | 02.12.2026 |
| **Miejsce** | Laboratorium, WMiI UAM |
| **Sprint** | 25.11.2026 – 02.12.2026 |
| **Product Owner** | Mykyta Kyslytsia |
| **Scrum Master** | Artem Isianov |
| **Deweloperzy** | Artem Isianov, Piotr Codogni, Kajetan Muczyński, Kiryl Kavaliou, Mykyta Kyslytsia |

## 🎯 Cel spotkania

Ocena sposobu pracy zespołu w sprincie 3: co zadziałało, co nas spowolniło i co zmieniamy w sprincie 4. Retrospektywa odbyła się zaraz po przeglądzie sprintu ([raport](sprint-3-review.md)).

Sprint oceniamy dobrze: cel został osiągnięty, a wnioski dotyczą organizacji pracy, nie jakości przyrostu.

## 👍 Co zadziałało

- **Cel sprintu osiągnięty** – SCRUM-12 i SCRUM-13 zostały przyjęte, a w serwisie core domknęliśmy dodatkowo FR-05 i FR-06.
- **Frontend równolegle z backendem** – widoki studenta powstały na mockach (MSW) według zaproponowanego kontraktu API. Zakupy (SCRUM-57) i zasady (SCRUM-62) przyjęły ten kontrakt, więc po scaleniu backendu frontend nie wymagał zmian.
- **Równiejszy podział** – uwaga z przeglądu sprintu 2 została zrealizowana: każdy miał 2–3 zadania.
- **Testy** – uprawnienia dla każdej roli, saldo, limit i jednoczesne zakupy oraz scenariusz end-to-end z zakupem i realizacją bonusu.

## ⚠️ Co nas spowolniło

- **Przydział niezgodny z rolami** – na planowaniu SCRUM-57 (game, Python) i SCRUM-65 trafiły do Kiryla, choć jego obszarem jest serwis core (C#). W trakcie sprintu SCRUM-57 przejął Artem, SCRUM-65 Kajetan, a Kiryl dostał SCRUM-67 i SCRUM-68.
- **Konflikty przy scalaniu** – równoległe zmiany i migracje w serwisie game (szczegóły w raporcie z przeglądu).
- **Notatki przy bonusach** – API zasad zwraca „po co” i „na zaliczeniu” także dla bonusów, ale formularz oferty w sklepie nauczyciela nie ma tych pól, więc strona „Zasady” pokazuje notatki tylko dla waluty, rang i odznak.

## ✅ Ustalenia na sprint 4

- Na planowaniu sprawdzamy przydział zadań z tabelą ról w dokumencie wymagań (sekcja 7).
- Kontrakt nowego API zapisujemy w `docs/api.md` na początku sprintu, zanim powstanie backend i frontend.
- Autor scala swój PR zaraz po zatwierdzeniu, a przed dodaniem migracji robi pull z `main`.
- Notatki przy bonusach w formularzu nauczyciela i na stronie „Zasady” trafiają do backlogu sprintu 4.
