# 📋 Raport ze spotkania – Sprint Review, Sprint 3

| | |
|---|---|
| **Data** | 02.12.2026 |
| **Miejsce** | Laboratorium, WMiI UAM |
| **Sprint** | 25.11.2026 – 02.12.2026 |
| **Product Owner** | Mykyta Kyslytsia |
| **Scrum Master** | Artem Isianov |
| **Deweloperzy** | Artem Isianov, Piotr Codogni, Kajetan Muczyński, Kiryl Kavaliou, Mykyta Kyslytsia |

## 🎯 Cel spotkania

Przedstawienie Product Ownerowi przyrostu ze sprintu 3, odbiór user stories i decyzja, co przechodzi do sprintu 4.

## 🏁 Cel sprintu

> Nauczyciel prowadzi sklep z bonusami i opisuje, co dają waluta, rangi, odznaki i bonusy na zaliczeniu, a student kupuje bonusy za walutę i widzi zasady grywalizacji grupy na jednej stronie.

Cel sprintu został osiągnięty.

## 📌 Odbiór user stories

| Klucz | User story | Wymagania | Wynik |
|---|---|---|---|
| SCRUM-12 | Sklep z bonusami | FR-24, FR-25, FR-26 | ✅ przyjęta |
| SCRUM-13 | Powiązanie grywalizacji z zasadami zaliczenia | FR-19, FR-20 | ✅ przyjęta |

Dodatkowo domknęliśmy brakujące wymagania MVP z modułów 1 i 2: FR-05 (rola nauczyciela) i edycję oraz archiwizację grupy z FR-06.

## 🧩 Przyrost

| Obszar | Co zostało dostarczone | Pull requesty |
|---|---|---|
| Serwis game – Piotr | oferta bonusów grupy (nazwa, opis, cena, limit); zasady grupy z opisem celu i konsekwencji na zaliczeniu dla waluty, rang, odznak i bonusów | #43, #53 |
| Serwis game – Artem | zakup bonusu za walutę z kontrolą salda i limitu, historia zakupów studenta, lista zakupów grupy i oznaczanie bonusu jako zrealizowanego | #52 |
| Frontend – Artem | opisy „po co” i „na zaliczeniu” w konfiguracji waluty, rang i odznak; sklep nauczyciela: edycja i wycofywanie oferty, zakupy do realizacji | #45, #47 |
| Frontend – Mykyta | sklep studenta; strona „Zasady” z celem i konsekwencją każdego elementu | #44, #46 |
| Serwis core – Kiryl | zmiana nazwy i archiwizacja grupy; nadawanie i odbieranie roli nauczyciela przez administratora | #48, #49 |
| Testy – Kajetan | testy uprawnień do endpointów bonusów, zakupów i zasad dla każdej roli (SCRUM-65); testy sklepu: saldo, limit i jednoczesne zakupy (SCRUM-60); testy end-to-end na Docker Compose, w tym zakup i realizacja bonusu (SCRUM-61) | #50, #51, #55, #56, #57 |

## 💬 Omówione tematy

- **Zakup jako zgłoszenie** – zakup w systemie tylko zapisuje bonus i zmniejsza saldo; realizację na zajęciach potwierdza nauczyciel przyciskiem „Zrealizowano”, zgodnie z granicą systemu z dokumentu wymagań.
- **Spójność salda** – zakup trafia do historii nagród jako ujemny wpis, więc saldo, historia i ranking zawsze się zgadzają; zakup ponad saldo lub ponad limit jest odrzucany.
- **Zmiana przydziału** – SCRUM-57 (zakupy w serwisie game) przeszedł w trakcie sprintu od Kiryla do Artema, żeby frontend sklepu nauczyciela i API zakupów robiła jedna osoba.
- **Poza zakresem** – zniżki zależne od rangi lub odznak (FR-27) to rozszerzenie i nie weszły do sprintu.

## ⚠️ Problemy i ryzyka

- **Konflikty przy scalaniu** – kilka PR w serwisie game zmieniało te same pliki (`urls.py`, `views.py`) i dodawało migracje równolegle; migracja z SCRUM-62 musiała zostać przepięta za migrację z SCRUM-57. W kolejnym sprincie scalamy PR zaraz po zatwierdzeniu i robimy pull z `main` przed dodaniem migracji.
- **Zatwierdzone, ale nie scalone PR** – część PR czekała na scalenie mimo approve, przez co test end-to-end zakupu był tymczasowo wyłączony; autor scala swój PR od razu po zatwierdzeniu.

## ✅ Ustalenia

- SCRUM-12 i SCRUM-13 są zamknięte – Product Owner przenosi podzadania (SCRUM-56–65, 67, 68) do *Completed*.
- Aktualizacja nginx od Dependabota (#54) zostaje scalona po przeglądzie, żeby nie zmieniać środowiska przed demonstracją.
- W sprincie 4 zostaje SCRUM-14 (eksport do CSV, FR-28) – zakres ustalamy na planowaniu.
