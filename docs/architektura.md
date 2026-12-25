# Architektura QuestClass

Jak zbudowany jest system, którędy płyną dane i dlaczego tak. Uruchomienie krok po kroku: [`README.md`](../README.md#-quick-start).
Opis każdego endpointu: [`api.md`](api.md).

- [1. Z czego składa się system](#1-z-czego-składa-się-system)
- [2. Wdrożenie](#2-wdrożenie)
- [3. Logowanie i tokeny](#3-logowanie-i-tokeny)
- [4. Jak serwisy rozmawiają ze sobą](#4-jak-serwisy-rozmawiają-ze-sobą)
- [5. Dane](#5-dane)
- [6. Stany](#6-stany)
- [7. Budowa serwisów od środka](#7-budowa-serwisów-od-środka)
- [8. Bezpieczeństwo i prywatność](#8-bezpieczeństwo-i-prywatność)
- [9. Jakość](#9-jakość)
- [10. Znane ograniczenia](#10-znane-ograniczenia)

## 1. Z czego składa się system

| Element | Technologia | Za co odpowiada |
|---|---|---|
| **Aplikacja webowa** | React, TypeScript, Vite | widoki studenta, nauczyciela i administratora; działa w przeglądarce |
| **nginx** | nginx | jedyne wejście do systemu: wydaje pliki aplikacji i kieruje `/api/core/` oraz `/api/game/` do serwisów |
| **Core** | C#, ASP.NET Core (.NET 10), EF Core | logowanie, konta i role, grupy, kursy (materiały, zadania, testy, oceny), Kokpit, dziennik zdarzeń |
| **Game** | Python, Django REST Framework | grywalizacja: waluta, rangi, punkty, odznaki, sklep z bonusami, rankingi, eksporty |
| **PostgreSQL** | PostgreSQL 18 | jedna baza, osobny schemat dla każdego serwisu |
| **LDAP** | OpenLDAP (testowy) | sprawdza hasła; w produkcji zastępuje go wydziałowa domena LABS |

Podział jest prosty: **Core wie, kim jesteś i w jakiej jesteś grupie, a Game wie, ile masz punktów.** Każdy serwis ma własne dane
i żaden nie zagląda do bazy drugiego.

Diagramy C4: [kontekst](diagram/C4%20-%20diagram%20kontekstu%20-%20QuestClass.png),
[kontenery](diagram/C4%20-%20diagram%20kontenerow%20-%20QuestClass.png). Powstały na początku projektu i pokazują docelowy system
z HTTPS. Od tego czasu doszło wywołanie z Core do Game, a tokeny Game sprawdza sam. Stan obecny pokazują diagramy poniżej.

**Kokpit** to strona startowa użytkownika: agenda, notatki i foldery grup, a u administratora statystyki. Oznaczenia `FR`, `NFR` i `KW`
to numery wymagań z dokumentu [Wymagania projektowe](vision/Wymagania%20projektowe%20-%20QuestClass.docx).

## 2. Wdrożenie

Całość uruchamia Docker Compose ([`docker-compose.yml`](../docker-compose.yml)) na jednej maszynie.

```mermaid
flowchart TB
    browser["Przeglądarka<br/>aplikacja React"]

    subgraph host["Maszyna z Dockerem"]
        subgraph net["Sieć Docker Compose"]
            nginx["nginx<br/>port 80"]
            core["core<br/>ASP.NET Core, port 8080"]
            game["game<br/>Django, port 8000"]
            coremig["core-migrate<br/>jednorazowy"]
            gamemig["game-migrate<br/>jednorazowy"]
            pg[("postgres<br/>schematy core i game")]
            ldap["ldap<br/>OpenLDAP, port 389"]
        end
        v1[/"wolumen postgres-data"/]
        v2[/"wolumen core-media"/]
        v3[/"wolumen game-media"/]
        v4[/"wolumen ldap-data"/]
    end

    browser -->|"HTTP :8080"| nginx
    nginx -->|"/api/core/"| core
    nginx -->|"/api/game/"| game
    core -->|"nagrody za oceny"| game
    game -->|"grupy i skład"| core
    core -->|"sprawdzenie hasła"| ldap
    core -->|"core_user"| pg
    game -->|"game_user"| pg
    coremig -->|"migracje EF Core"| pg
    gamemig -->|"migracje Django"| pg
    pg --- v1
    core --- v2
    game --- v3
    ldap --- v4
```

**Kolejność startu** pilnuje Compose: baza musi być gotowa, potem migracje obu serwisów, potem Core, na końcu Game. Gdy
migracja się nie uda, serwis nie wystartuje na niezgodnej bazie.

**Porty.** Z zewnątrz dostępny jest tylko nginx (`8080`). Baza i LDAP są wystawione wyłącznie na `127.0.0.1`, na potrzeby
pracy programisty. Core i Game nie mają portu na zewnątrz.

**Wolumeny** przechowują to, co ma przetrwać przebudowę obrazów: bazę, pliki kursów i banery (Core), ikony waluty (Game)
i katalog LDAP.

Cała konfiguracja pochodzi ze zmiennych środowiskowych z pliku `.env` ([wzór](../.env.example)). Najważniejsze:

| Zmienna | Po co |
|---|---|
| `JWT_SECRET` | wspólny sekret Core i Game do podpisu tokenów, co najmniej 32 znaki |
| `GAME_SERVICE_TOKEN` | wspólny sekret, którym Core przedstawia się Game; pusty wyłącza nagrody za oceny |
| `CORE_ADMIN_LOGINS` | loginy, które przy pierwszym logowaniu stają się administratorami |
| `CORE_DB_PASSWORD`, `GAME_DB_PASSWORD` | hasła ról bazy, osobne dla każdego serwisu |

## 3. Logowanie i tokeny

System **nie przechowuje haseł**. Hasło sprawdza LDAP, a Core wydaje dwa tokeny:

- **access token**: JWT podpisany HS256, ważny 15 minut, wysyłany w nagłówku `Authorization`;
- **refresh token**: losowy ciąg w ciasteczku `HttpOnly`, `Secure`, `SameSite=Strict`, niedostępnym dla JavaScriptu. W bazie jest
  tylko jego skrót SHA-256.

```mermaid
sequenceDiagram
    actor U as Użytkownik
    participant A as Aplikacja
    participant C as Core
    participant L as LDAP
    participant G as Game

    U->>A: login i hasło
    A->>C: POST /api/core/auth/login
    C->>L: bind loginem i hasłem
    L-->>C: hasło poprawne, imię i nazwisko
    C->>C: czy konto jest zaimportowane?
    C-->>A: access token i ciasteczko z refresh tokenem

    A->>G: żądanie z access tokenem
    G->>G: podpis, wystawca, odbiorca, termin
    G-->>A: dane

    Note over A,C: przed upływem 15 minut
    A->>C: POST /api/core/auth/refresh (ciasteczko)
    C-->>A: nowy access token i nowy refresh token
```

- **Samo hasło nie wystarczy.** Konto musi być wcześniej zaimportowane z CSV przez administratora, inaczej odpowiedź to `403`.
  Role pochodzą z importu, nie z LDAP. Wyjątkiem jest pierwszy administrator z `CORE_ADMIN_LOGINS`.
- **Game sprawdza token samodzielnie**, bez pytania Core, bo zna ten sam `JWT_SECRET`.
- **Refresh token jest jednorazowy.** Ponowne użycie starego oznacza kradzież, więc Core kończy wszystkie sesje tego użytkownika.
  Wyjątkiem jest 30 sekund po wymianie, bo dwie karty przeglądarki mogą odświeżyć token jednocześnie.
- **Sesja trwa najwyżej 8 godzin** (NFR-01); odświeżanie jej nie przedłuża.
- Po zmianie roli lub usunięciu konta wydany już access token działa jeszcze do końca swoich 15 minut.

## 4. Jak serwisy rozmawiają ze sobą

### Game pyta Core o grupę

Game nie wie, kto uczy grupę ani kto do niej należy. Pyta o to Core, przekazując token użytkownika. Core odpowiada tylko
komuś, kto ma dostęp do grupy, więc zasady dostępu są w jednym miejscu. Gdy Core nie odpowiada, Game zwraca `503`.

### Core wysyła punkty do Game

Ocena zadania lub testu zamienia się w walutę grupy. Punkty nie mogą zginąć ani zostać naliczone dwa razy, także gdy sieć zawiedzie:

```mermaid
sequenceDiagram
    actor N as Nauczyciel
    participant C as Core
    participant D as Baza (schemat core)
    participant G as Game

    N->>C: ocena 18 pkt
    C->>D: jedna transakcja: ocena i nagroda do wysłania
    C->>G: POST /internal/…/rewards (X-Service-Token, sourceKey)
    alt Game potwierdza
        G-->>C: 201 (nowa) lub 200 (już zapisana)
        C->>D: nagroda wysłana
    else brak odpowiedzi
        Note over C,D: nagroda zostaje w bazie i zostanie ponowiona
    end
```

- Nagroda zapisuje się **razem z oceną**, więc nie ma oceny bez nagrody do wysłania.
- **`sourceKey`** jest stały dla danej nagrody. Gdy zginie tylko odpowiedź, ponowienie niczego nie dolicza.
- Wysyłana jest **różnica** ponad to, co Game już potwierdził. Podwyższenie oceny z 15 na 18 wyśle 3 punkty, a obniżenie niczego nie cofa.
- Nagrody za **testy** ponawia co minutę zadanie w tle (`QuizSweepService`), które zamyka też podejścia po czasie. Nagroda za
  **zadanie** jest ponawiana przy następnym zapisie oceny.
- Endpoint jest tylko wewnętrzny: nginx odpowiada na `/api/game/internal/` kodem `404`.

## 5. Dane

Jedna baza, dwa schematy i dwie role. `core_user` widzi tylko schemat `core`, a `game_user` tylko `game`; pilnuje tego sama
baza. Game zna grupy i studentów wyłącznie po identyfikatorach z Core, dlatego między schematami nie ma kluczy obcych.

### Core

```mermaid
classDiagram
    class User {
        login
        firstName
        lastName
        nickname
        role
        lastLoginAt
        deletedAt
    }
    class RefreshToken {
        tokenHash
        expiresAt
        revokedAt
    }
    class Group {
        name
        archivedAt
    }
    class GroupMember {
        addedAt
    }
    class Course {
        about
        code
        startsOn
        endsOn
    }
    class CourseSection {
        title
        position
    }
    class CourseActivity {
        kind
        title
        hidden
        dueAt
        maxPoints
    }
    class AssignmentSubmission {
        submittedAt
        points
        feedback
        rewardedPoints
    }
    class Quiz {
        attemptsAllowed
        grading
        timeLimitMinutes
    }
    class QuizQuestion {
        prompt
        points
        options
    }
    class QuizAttempt {
        number
        deadline
        submittedAt
        points
    }
    class Note {
        text
        date
        done
    }
    class GroupFolder {
        name
        color
    }
    class AuditEvent {
        type
        at
        details
    }

    User "1" --> "*" RefreshToken : sesje
    User "1" --> "*" Group : prowadzi
    Group "1" *-- "*" GroupMember
    User "1" --> "*" GroupMember : należy
    Group "1" *-- "0..1" Course
    Group "1" *-- "*" CourseSection
    CourseSection "1" *-- "*" CourseActivity
    CourseActivity "1" *-- "*" AssignmentSubmission : zadanie
    CourseActivity "1" *-- "0..1" Quiz : test
    Quiz "1" *-- "*" QuizQuestion
    Quiz "1" *-- "*" QuizAttempt
    User "1" --> "*" Note : własne
    User "1" --> "*" GroupFolder : własne
    User "0..1" --> "*" AuditEvent : wykonał
```

Diagram pomija tabele pomocnicze: ogłoszenia, pliki oddanych prac, nagrody za testy, komunikat systemowy i zawartość folderów.

- **Dziennik ocen i agenda nie mają tabel.** Core liczy je przy każdym odczycie z ocen, podejść i aktywności, więc nie mogą się
  rozjechać ze źródłem.
- **Konta są usuwane miękko**: wiersz zostaje, a filtr ukrywa go w zapytaniach. Dzięki temu konto można przywrócić.
  **Grup się nie usuwa, tylko archiwizuje**: zarchiwizowaną można czytać, ale nie można jej zmieniać.
- **Dziennik zdarzeń** jest tylko do dopisywania, a wpis o zmianie zapisuje się w tej samej transakcji co zmiana.

### Game

```mermaid
classDiagram
    class GroupGameConfiguration {
        group_id
        currency_name
        story_name
    }
    class Rank {
        name
        threshold
    }
    class GroupActivity {
        name
        points
    }
    class StudentProgress {
        group_id
        student_id
        balance
    }
    class PointReward {
        points
        reason
        source_key
        revoked_at
    }
    class Badge {
        group_id
        name
        icon
    }
    class BadgeAward {
        student_id
        revoked_at
    }
    class Bonus {
        group_id
        name
        price
        limit
    }
    class BonusPurchase {
        student_id
        price
        redeemed_at
    }

    GroupGameConfiguration "1" *-- "*" Rank
    GroupGameConfiguration "1" *-- "*" GroupActivity
    StudentProgress "1" *-- "*" PointReward : historia
    Badge "1" *-- "*" BadgeAward
    Bonus "1" --> "*" BonusPurchase
    BonusPurchase "1" --> "1" PointReward : ujemny wpis
```

- **Saldo nigdy nie jest ujemne** (NFR-04): pilnuje tego ograniczenie w bazie, a zmiana salda blokuje wiersz studenta i zapisuje
  wpis w historii w jednej transakcji. Zakup to też wpis, z ujemną liczbą punktów.
- **Ranga** nie jest zapisana: to najwyższy próg, który osiąga bieżące saldo.

## 6. Stany

### Praca studenta w zadaniu

```mermaid
stateDiagram-v2
    [*] --> none
    none --> submitted : oddanie w terminie
    none --> late : oddanie po terminie, jeśli dozwolone
    none --> graded : ocena bez oddania pracy
    submitted --> none : wycofanie
    late --> none : wycofanie
    submitted --> graded : ocena
    late --> graded : ocena
    graded --> graded : zmiana oceny
```

`submitted` i `late` nie są zapisane: Core porównuje czas oddania z terminem przy odczycie, więc przesunięcie terminu od razu
zmienia wynik.

### Podejście do testu

```mermaid
stateDiagram-v2
    [*] --> Trwa : rozpoczęcie
    Trwa --> Trwa : zapis odpowiedzi
    Trwa --> Ocenione : wysłanie przez studenta
    Trwa --> Ocenione : koniec czasu, zamyka serwer
    Ocenione --> [*]
```

Student ma najwyżej jedno trwające podejście do testu (pilnuje tego indeks w bazie). Po końcu czasu serwer daje 30 sekund
zapasu na wolne łącze, a potem ocenia zapisane odpowiedzi. Klucz odpowiedzi nie trafia do przeglądarki przed oceną.

### Konto

```mermaid
stateDiagram-v2
    [*] --> Aktywne : import z CSV
    Aktywne --> Usunięte : usunięcie przez administratora
    Usunięte --> Aktywne : przywrócenie lub ponowny import
```

### Zakup bonusu

```mermaid
stateDiagram-v2
    [*] --> Kupiony : zakup, saldo maleje
    Kupiony --> Zrealizowany : nauczyciel oznacza realizację
    Zrealizowany --> [*]
```

## 7. Budowa serwisów od środka

**Core** jest podzielony na pionowe wycinki: jeden katalog w `src/Features` to jedna czynność, na przykład
`Features/Users/DeleteAccount`. Są w nim endpoint, walidator i handler z logiką. Dostęp do bazy jest w `src/Repositories`,
encje w `src/Entities`, a rzeczy wspólne (błędy, CSV, pliki, transakcje) w `src/Common`. Handler zwraca wynik albo błąd, a błąd
staje się odpowiedzią *problem details* (RFC 9457). Więcej: [`services/core/README.md`](../services/core/README.md).

**Game** ma układ typowy dla Django: `views.py` przyjmuje żądania, `serializers.py` je sprawdza, `services.py` zawiera logikę
i transakcje, a `models.py` opisuje tabele. Klient Core jest w `common/core_client.py`. Więcej:
[`services/game/README.md`](../services/game/README.md).

**Frontend** trzyma kontrakty API w `src/api`, widoki w `src/pages`, a ramę aplikacji w `src/layout`. W trybie deweloperskim może działać
bez backendu, na atrapach z `src/mocks`.

## 8. Bezpieczeństwo i prywatność

| Zasada | Jak jest zrobiona |
|---|---|
| Brak haseł w systemie (NFR-01) | hasło trafia tylko do LDAP; Core nie zapisuje go ani nie loguje |
| Dostęp według roli i grupy (NFR-02) | każdy endpoint sprawdza rolę i przynależność; zła rola daje `403`, a cudza grupa `404`, żeby nie zdradzać, że istnieje |
| Anonimowe rankingi (NFR-03) | studenci widzą siebie nawzajem tylko pod nickiem i awatarem |
| Odgadywanie haseł | limit prób logowania; nieudane próby są w dzienniku zdarzeń |
| Wgrywane pliki | Core przyjmuje tylko wybrane typy, sprawdza, czy zawartość zgadza się z rozszerzeniem, i zapisuje plik pod własną, losową nazwą |
| Eksport CSV | komórka zaczynająca się od `=`, `+`, `-` lub `@` dostaje apostrof, żeby arkusz nie wykonał jej jako formuły |
| Rozdzielenie danych | osobne role bazy; nadużycie jednego serwisu nie daje dostępu do danych drugiego |

## 9. Jakość

Każdy pull request przechodzi CI ([`ci.yml`](../.github/workflows/ci.yml)): formatowanie, lintery, testy Core (xUnit, prawdziwy
PostgreSQL w kontenerze), Game (pytest) i frontendu, a także skan sekretów. Osobne zadanie uruchamia cały system w Dockerze
i sprawdza go od logowania po zakup w sklepie ([`e2e`](../e2e)). Test obciążeniowy opisuje [`load-test.md`](load-test.md).

Dokumentacja OpenAPI działającego systemu: `/api/core/swagger` i `/api/game/docs`.

## 10. Znane ograniczenia

- Repozytorium zawiera **środowisko deweloperskie**. Game działa na serwerze deweloperskim Django z `DEBUG = True` i stałym
  `SECRET_KEY`; przed wdrożeniem trzeba to zmienić.
- System działa tylko pod adresem `localhost`. Nie ma HTTPS, a ciasteczko sesji jest `Secure`, więc pod innym adresem sesja kończy
  się po 15 minutach; Game odrzuca też żądania z nazwą hosta spoza `ALLOWED_HOSTS`. W produkcji certyfikat powinien obsłużyć nginx
  lub serwer przed nim.
- Połączenie z prawdziwym LDAP wymaga LDAPS (`Ldap__UseSsl`) i zgody wydziału; dotąd używany był tylko katalog testowy.
- Każdy serwis działa w jednej kopii.
