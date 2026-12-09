# 📋 Raport ze spotkania – Sprint Review, Sprint 4

| | |
|---|---|
| **Data** | 09.12.2026 |
| **Miejsce** | Laboratorium, WMiI UAM |
| **Sprint** | 02.12.2026 – 09.12.2026 |
| **Product Owner** | Kiryl Kavaliou |
| **Scrum Master** | Kajetan Muczyński |
| **Deweloperzy** | Artem Isianov, Piotr Codogni, Kajetan Muczyński, Kiryl Kavaliou, Mykyta Kyslytsia |

## 🎯 Cel spotkania

Przedstawienie Product Ownerowi przyrostu ze sprintu 4, odbiór user stories i decyzja, co przechodzi do sprintu 5.

## 🏁 Cel sprintu

> Nauczyciel eksportuje wyniki grywalizacji do CSV (SCRUM-14), a w grupie działa kurs: przegląd, harmonogram, zadania, testy, oceny i kokpit (SCRUM-40). Widoki archiwizacji grup i roli nauczyciela (SCRUM-66).

Cel osiągnięty częściowo: eksport, widoki SCRUM-66 i strona kursu są gotowe; zadania, testy, dziennik ocen i Kokpit przeszły do sprintów 5–6.

## 📌 Odbiór user stories

| Klucz | User story | Wynik |
|---|---|---|
| SCRUM-14 | Eksport wyników grywalizacji (FR-28) | ✅ zrealizowana |
| SCRUM-66 | Rola nauczyciela, edycja i archiwizacja grup (FR-05, FR-06) | ✅ zrealizowana |
| SCRUM-40 | Kurs w grupie: strona kursu, harmonogram, baner (SCRUM-41–43) | ✅ zrealizowana w zakresie sprintu 4 |
| SCRUM-101 | Zadania i testy w kursie (SCRUM-44–47) | ➡️ sprint 5 |
| SCRUM-102 | Dziennik ocen i Kokpit (SCRUM-48–51) | ➡️ sprint 6 |

## 🧩 Przyrost

| Obszar | Co zostało dostarczone | Pull requesty |
|---|---|---|
| Serwis game – Piotr | eksport CSV stanów waluty, rang i rankingu oraz przełożeń na elementy zaliczenia | #67, #68 |
| Serwis game i frontend – Artem | eksport CSV historii nagród i zakupów; zakładka „Eksport” w widoku grupy | #69, #70 |
| Testy – Kajetan | testy eksportu: zgodność danych i uprawnienia; scenariusz end-to-end nagrody → zakup → eksport | #74, #75 |
| Serwis core – Kiryl | kurs grupy: opis i semestr, sekcje, aktywności (strona, link, plik, spotkanie), ogłoszenia, baner | #73, #76 |
| Frontend – Mykyta | strona kursu z harmonogramem i banerem; zmiana nazwy i archiwizacja grupy; rola nauczyciela w panelu administratora | #60, #61, #62 |

Strona kursu z #62 działa na backendzie z #73 i #76 bez zmian w kontrakcie.

## 💬 Omówione tematy

- **Zakres backendu kursu** – po policzeniu kontraktów backend kursu to 7 zadań i ok. 58 endpointów; zgodnie z propozycją Kiryla najpierw kurs (sprint 4), potem zadania i testy (sprint 5), na końcu dziennik ocen, Kokpit i panel administratora (sprint 6).
- **Frontend przed backendem** – frontend zadań, testów, ocen i Kokpitu jest gotowy na mockach (#63–#66) i może być scalany wcześniej: bez endpointu core pokazuje komunikat „… nie jest jeszcze dostępny” zamiast błędu.
- **Punkty z kursu w grywalizacji** – oceny zadań i wyniki testów przekazuje core do game; potrzebny jest wewnętrzny endpoint game z tokenem serwisowym (SCRUM-103).

## ⚠️ Problemy i ryzyka

- **Nierówne obciążenie** – backend kursu u jednej osoby; zakres rozłożony na sprinty 4–6.
- **Konflikty przy scalaniu** – PR kursu ułożone jeden na drugim kolidowały z #60 i #61; po każdym scaleniu kolejny PR jest przenoszony na `main` przed przeglądem.

## ✅ Ustalenia

- SCRUM-101 (zadania i testy) w sprincie 5, SCRUM-102 (dziennik ocen i Kokpit) oraz SCRUM-84 (panel kont) w sprincie 6.
- SCRUM-103 (endpoint nagród dla core) dla Piotra w sprincie 5; szczegóły Piotr i Kiryl ustalają w zadaniu.
- Product Owner przenosi do *Completed* SCRUM-14 z podzadaniami, SCRUM-42 i SCRUM-40.
