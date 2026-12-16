# 📋 Raport ze spotkania – Sprint Review, Sprint 5 (wersja robocza)

| | |
|---|---|
| **Planowana data** | 16.12.2026 |
| **Sprint** | 09.12.2026 – 16.12.2026 |
| **Product Owner** | Kajetan Muczyński |
| **Scrum Master** | Piotr Codogni |
| **Deweloperzy** | Artem Isianov, Piotr Codogni, Kajetan Muczyński, Kiryl Kavaliou, Mykyta Kyslytsia |

Stan na 16.12.2026 według [raportu z planowania](https://github.com/questclass-team/gamify-classroom/pull/86), Jiry i `main` (`3fc8e57`). Omówione tematy dotyczą dotychczasowych ustaleń zespołu w sprincie.

## 🎯 Cel spotkania

Przedstawienie Product Ownerowi przyrostu ze sprintu 5, ocena realizacji SCRUM-78 i SCRUM-101 oraz określenie zakresu pozostałego na sprint 6.

## 🏁 Cel sprintu

> Nauczyciel opisuje fabułę grupy, przyznaje nagrody za typowe aktywności jednym kliknięciem i cofa błędnie przyznane punkty (SCRUM-78), a w kursie działają zadania i testy z oceną zapisaną w core i punktami w walucie grupy (SCRUM-101).

Cel sprintu osiągnięto częściowo. Nauczyciel może skonfigurować fabułę grupy, przyznawać nagrody za aktywności i cofać je z podaniem powodu. W kursie student może oddać pracę, a po jej ocenie punkty automatycznie trafiają do salda i Kroniki. Do pełnej realizacji SCRUM-101 pozostaje obsługa quizów po stronie Core (SCRUM-46).

## 📌 Odbiór user stories

| Klucz | User story | Stan przed odbiorem |
|---|---|---|
| SCRUM-78 | Fabuła, aktywności i cofanie nagród (FR-09, FR-13, FR-16) | Implementacja scalona; do potwierdzenia wynik testów SCRUM-83 i odbiór przez Product Ownera |
| SCRUM-101 | Zadania i testy w kursie | Potwierdzono oddawanie prac, ocenianie i przekazywanie punktów do Game. Do odbioru pozostają quizy (SCRUM-46). |

## 🧩 Przyrost

| Obszar | Zakres | Pull requesty |
|---|---|---|
| Game – Piotr | Fabuła grupy, szablony aktywności, nagradzanie wielu studentów i cofanie pojedynczej nagrody z powodem | #83, #84 |
| Frontend – Artem | Konfiguracja fabuły i aktywności, szybkie nagrody i przycisk „Cofnij” dla nauczyciela | #81 |
| Frontend – Mykyta | Fabuła w grupie i zasadach, data i powód cofnięcia w Kronice studenta | #78 |
| Core – Kiryl | Zadania w kursie, oddawanie prac, ocenianie z komentarzem i automatyczne przekazywanie punktów do Game | #79, [#88](https://github.com/questclass-team/gamify-classroom/pull/88) |
| Frontend – Mykyta | Widoki zadań i testów przygotowane w sprincie 4 | #63, #64 |
| Game – Piotr | Wewnętrzny endpoint nagród dla Core; ponowienie identycznego żądania nie nalicza punktów drugi raz | #80 |

## 💬 Omówione tematy

- **Spójność widoków nauczyciela i studenta** – w ramach SCRUM-78 uzgodniliśmy w Jirze, gdzie student zobaczy fabułę zapisaną przez nauczyciela i jak Kronika pokaże cofniętą nagrodę. Dzięki wspólnemu opisowi pól API Artem i Mykyta mogli pracować nad widokami równolegle z implementacją Game.
- **Korekta nagrody po wydaniu punktów** – omówiliśmy przypadek, w którym student zdążył już kupić bonus. Jeśli po cofnięciu nagrody saldo byłoby ujemne, system odrzuca korektę. Przy poprawnym cofnięciu wpis zachowuje datę przyznania i miejsce w historii, a student widzi dodatkowo datę i powód cofnięcia.
- **Szybkie nagrody dla kilku osób** – rozdzieliliśmy szablon aktywności od przyznanych nagród. Zmiana lub usunięcie szablonu nie zmienia wcześniejszych wpisów. Nauczyciel może poprawić pomyłkę dotyczącą jednej osoby bez zmiany salda pozostałych studentów.
- **Zmiana oceny a saldo studenta** – sprawdziliśmy integrację Core z Game zaplanowaną na [przeglądzie sprintu 4](sprint-4-review.md). Po wystawieniu oceny 10 pkt student otrzymał 10 pkt. Ponowny zapis tej samej oceny nie zmienił salda, a podwyższenie oceny do 15 pkt dodało tylko brakujące 5 pkt.

## 🧪 Weryfikacja przyrostu

Na `main` przeszły 1544 testy: 889 w Core, 290 w Game, 345 na frontendzie i 20 end-to-end. Dodatkowo na uruchomionych serwisach sprawdziliśmy, że cofnięcie nagrody za aktywność pozostawia na koncie punkty za ocenione zadanie. Ponowna próba cofnięcia tej samej nagrody zakończyła się odmową (`409`), bez zmiany salda.

## ⚠️ Problemy i ryzyka

- **Konflikty przy scalaniu** – SCRUM-103, SCRUM-79 i SCRUM-80 zmieniały wspólne pliki i dodawały równoległe migracje bazy. Połączyliśmy migracje i sprawdziliśmy współdziałanie zmian. Wszystkie 290 testów Game przeszło zarówno na SQLite, jak i PostgreSQL.
- **Zakres backendu kursu** – zadania i testy pozostają po stronie jednej osoby. Widok quizu jest już na `main`, ale do odbioru potrzebne jest potwierdzenie automatycznego oceniania przez serwer.

## ✅ Ustalenia i otwarte kwestie

- Zgodnie z planem na sprint 6 pozostają dziennik ocen i Kokpit (SCRUM-102), panel kont (SCRUM-84) oraz test obciążeniowy (SCRUM-96).
- Do potwierdzenia z Kajetanem: wynik testów całego procesu przyznawania i cofania nagród (SCRUM-83) oraz odbiór SCRUM-78.
- Do ustalenia z Kirylem i Product Ownerem: termin odbioru quizów (SCRUM-46) i ewentualne przeniesienie tej części SCRUM-101 do sprintu 6.
