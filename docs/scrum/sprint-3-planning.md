# 📋 Raport ze spotkania – Sprint Planning, Sprint 3

| | |
|---|---|
| **Data** | 25.11.2026 |
| **Miejsce** | Laboratorium, WMiI UAM |
| **Sprint** | 25.11.2026 – 02.12.2026 |
| **Product Owner** | Mykyta Kyslytsia |
| **Scrum Master** | Artem Isianov |
| **Deweloperzy** | Artem Isianov, Piotr Codogni, Kajetan Muczyński, Kiryl Kavaliou, Mykyta Kyslytsia |

## 🎯 Cel spotkania

Wybór user stories do trzeciego sprintu i podział zadań. Planowanie odbyło się zaraz po przeglądzie sprintu 2 ([raport](sprint-2-review.md)).

## 🏁 Cel sprintu

> Nauczyciel prowadzi sklep z bonusami i opisuje, co dają waluta, rangi, odznaki i bonusy na zaliczeniu, a student kupuje bonusy za walutę i widzi zasady grywalizacji grupy na jednej stronie.

## 📌 Wybrane user stories

| Klucz | User story | Wymagania |
|---|---|---|
| SCRUM-12 | Sklep z bonusami | FR-24, FR-25, FR-26 |
| SCRUM-13 | Powiązanie grywalizacji z zasadami zaliczenia | FR-19, FR-20 |

## 👥 Podział pracy

| Zadanie | Serwis | Zakres | Osoba |
|---|---|---|---|
| SCRUM-56 | game | oferta bonusów grupy: nazwa, opis, cena, limit | Piotr |
| SCRUM-57 | game | zakup bonusu za walutę, lista zakupów i oznaczanie realizacji | Kiryl |
| SCRUM-58 | frontend | sklep nauczyciela: oferta i zakupy do realizacji | Artem |
| SCRUM-59 | frontend | sklep studenta | Mykyta |
| SCRUM-60 | game, infra | testy sklepu: saldo, limit i jednoczesne zakupy | Kajetan |
| SCRUM-61 | infra | testy end-to-end na Docker Compose | Kajetan |
| SCRUM-62 | game | zasady grupy z opisem celu i konsekwencji elementów | Piotr |
| SCRUM-63 | frontend | opisy celu i konsekwencji w konfiguracji waluty, rang i odznak | Artem |
| SCRUM-64 | frontend | strona „Zasady” dla studenta | Mykyta |
| SCRUM-65 | game | testy uprawnień do endpointów bonusów | Kajetan |
| SCRUM-67 | core | nadawanie i odbieranie roli nauczyciela (FR-05) | Kiryl |
| SCRUM-68 | core | zmiana nazwy i archiwizacja grupy (FR-06) | Kiryl |

## 💬 Omówione tematy

- **Zakres sprintu** – SCRUM-12 i SCRUM-13 kontynuują epik SCRUM-6. Dodatkowo domykamy brakujące wymagania MVP z modułów 1 i 2 (FR-05, FR-06), żeby nie zostawiać ich na koniec semestru.
- **Zakup jako zgłoszenie** – zakup w systemie zmniejsza saldo i zapisuje bonus, a realizację na zajęciach potwierdza nauczyciel; zakup ponad saldo lub limit jest odrzucany.
- **Równiejszy podział** – po uwagach z przeglądu sprintu 2 zadania frontendu i serwisu game dzielimy między więcej osób.
- **Zasady pracy** – bez zmian: zadanie przechodzi do *Testing* po otwarciu PR, a do *Completed* przenosi je wyłącznie Product Owner.

## ⚠️ Problemy i ryzyka

- **Zależności między zadaniami** – frontend sklepu (SCRUM-58, 59) i strony zasad (SCRUM-64) zależy od API z SCRUM-56, 57 i 62; do czasu scalenia backendu frontend pracuje na mockach (MSW).
- **Równoległe migracje** – kilka zadań zmienia modele w serwisie game, więc przed dodaniem migracji trzeba zrobić pull z `main`.

## ✅ Ustalenia

- Sprint trwa od **25.11** do **02.12.2026**.
- Przegląd i odbiór przyrostu przez Product Ownera na kolejnych zajęciach (**02.12.2026**).
- Rozszerzenie FR-27 (zniżki w sklepie) zostaje poza sprintem.
