# Instrukcja dla administratora

Administrator pilnuje dostępu do QuestClass i stanu systemu: importuje konta studentów i prowadzących z pliku CSV, zarządza kontami i rolami, śledzi w Kokpicie, jak system jest używany, i publikuje komunikaty dla wszystkich użytkowników. Hasła sprawdza serwer wydziałowy (domena LABS), więc w QuestClass nie zakładasz haseł. Bez importu nikt nie zaloguje się do systemu, nawet z poprawnym hasłem.

Na górze strony masz zakładki **Kokpit**, **Konta**, **Import kont** i **Role**.

## Kokpit administratora

Kokpit to strona startowa administratora. Każda część wczytuje się osobno, więc kłopot z jedną usługą nie ukrywa pozostałych.

![Kokpit administratora: liczniki kont i grup oraz aktywność w czasie](img/administrator-kokpit.png)

- **Konta i grupy**: ile jest kont (prowadzący, studenci, administratorzy), ilu użytkowników logowało się w ostatnich 7 i 30 dniach, ile grup jest aktywnych i zarchiwizowanych, kto nigdy się nie zalogował i ile kont usunięto.
- **Aktywność w czasie**: punkty z nagród oraz zakupy bonusów i odznaki dzień po dniu. Okres zmieniasz przełącznikiem **7 dni** / **30 dni** / **90 dni**; nad wykresami są sumy z tego okresu, także **Cofnięte nagrody**.
- **Najaktywniejsze grupy**: pięć grup z największą liczbą punktów w wybranym okresie, z prowadzącym, nagrodami i zakupami.
- **Stan usług**: czy działają serwis główny, serwis gry, baza danych i logowanie LDAP, jak szybko odpowiadają i kiedy była ostatnia awaria. **Sprawdź ponownie** odświeża wynik.

![Stan usług: cztery usługi z czasem odpowiedzi i ostatnią awarią](img/administrator-stan-uslug.png)

### Komunikat systemowy

Komunikat to krótka informacja dla wszystkich zalogowanych, np. o przerwie technicznej.

1. W części **Komunikat systemowy** wpisz **Treść** (do 300 znaków, zwykły tekst).
2. Wybierz **Rodzaj**: **Informacja** albo **Ostrzeżenie**.
3. W polu **Wygasa** ustaw, do kiedy komunikat ma być widoczny (najwyżej 30 dni od teraz).
4. Kliknij **Opublikuj komunikat**. Nowy komunikat zastępuje poprzedni.

![Komunikat systemowy: aktualny komunikat i formularz nowego](img/administrator-komunikat.png)

Komunikat pojawia się nad treścią strony u wszystkich zalogowanych i znika sam po terminie. Użytkownik może go zamknąć krzyżykiem; zobaczy go znowu dopiero przy następnym komunikacie albo w nowej sesji przeglądarki. Wcześniej zdejmiesz komunikat przyciskiem **Usuń komunikat**.

![Komunikat o przerwie technicznej nad treścią strony](img/administrator-baner-komunikatu.png)

## Konta

W zakładce **Konta** jest lista wszystkich zaimportowanych kont: imię i nazwisko, login, rola, ostatnie logowanie („nigdy”, jeśli ktoś jeszcze się nie zalogował) i data importu.

![Lista kont z filtrami i trzema zaznaczonymi kontami](img/administrator-konta.png)

- **Szukaj**: wpisz część loginu albo imienia i nazwiska (wielkość liter i polskie znaki nie mają znaczenia).
- **Rola**, **Ostatnie logowanie** (**Dowolne**, **Ponad 30 dni temu**, **Nigdy**) i **Status** (**Aktywne**, **Usunięte**) zawężają listę. Filtry zostają w adresie strony, więc po odświeżeniu nic nie ginie.
- Lista ma po 25 kont na stronie; przechodzisz przyciskami **Poprzednia** i **Następna**.

### Karta konta

Kliknij imię i nazwisko, żeby otworzyć kartę konta z boku strony. Zobaczysz rolę, ostatnie logowanie, datę importu i grupy konta (**prowadzi** albo **student**, zarchiwizowane są oznaczone).

![Karta konta prowadzącego z grupami i działaniami](img/administrator-karta-konta.png)

W części **Działania**:

- **Nadaj rolę prowadzącego** / **Odbierz rolę prowadzącego**: te same zasady co w zakładce [Role](#role).
- **Usuń konto**: po potwierdzeniu konto nie może się zalogować, a jego otwarte sesje się kończą. Grupy i historia gry zostają. Konta administratora nie da się usunąć, a prowadzącego dopiero po zarchiwizowaniu jego grup.
- **Przywróć konto**: usunięte konto znajdziesz, ustawiając **Status** na **Usunięte**; po przywróceniu znowu może się logować.

### Zmiana roli wielu kont naraz

1. Zaznacz konta pola wyboru przy nazwiskach (albo **Zaznacz wszystkie na stronie**).
2. Kliknij **Nadaj rolę prowadzącego** albo **Odbierz rolę prowadzącego** nad listą i potwierdź.
3. **Raport zmiany ról** pokaże wynik dla każdego konta: **Zmieniono**, już miało tę rolę, pominięto (konta administratora) albo **Błąd** z powodem.

![Raport zmiany ról: jedno konto zmienione, jedno z błędem i powodem](img/administrator-raport-zmiany-rol.png)

## Import kont z CSV

![Strona Import kont z polem na plik, opisem formatu i historią importów](img/administrator-import-kont.png)

1. Przygotuj plik CSV. Pierwszy wiersz to nagłówek, separator to przecinek albo średnik:

   ```csv
   login,first_name,last_name,role
   jkowalski,Jan,Kowalski,student
   ```

   `login` to login z domeny LABS, `first_name` i `last_name` to imię i nazwisko, a `role` to `student`, `teacher` (prowadzący) albo `admin`. Gotowy wzór pobierzesz linkiem **Pobierz szablon CSV**.
2. W zakładce **Import kont** przeciągnij plik na pole **Przeciągnij tu plik CSV** albo kliknij **Wybierz plik**.
3. Kliknij **Importuj konta**.

Po imporcie zobaczysz **Raport importu**: ile kont dodano, ile wierszy pominięto i dlaczego. Konta, które już istnieją, są pomijane, więc ten sam plik możesz wgrać ponownie bez duplikatów.

![Raport importu: pominięte wiersze z powodami i dodane konta](img/administrator-raport-importu.png)

| Powód w tabeli **Pominięte wiersze** | Co zrobić |
|---|---|
| Konto już istnieje | Nic, konto jest już w systemie. |
| Login powtórzony w pliku | Zostaw jeden wiersz z tym loginem. |
| Brak wymaganego pola | Uzupełnij login, imię, nazwisko i rolę. |
| Nieprawidłowy login | Popraw login (litery, cyfry, kropka, podkreślnik, myślnik). |
| Nieznana rola | Wpisz `student`, `teacher` albo `admin`. |

Poprawione wiersze możesz wgrać w nowym pliku; dodane już konta zostaną pominięte. Jeśli plik w ogóle nie da się odczytać, sprawdź, czy pierwszy wiersz to dokładnie nagłówek `login,first_name,last_name,role`.

Pod formularzem jest **Historia importów**: kiedy i kto importował, nazwa pliku oraz ile kont dodano i pominięto.

## Role

W zakładce **Role** zmienisz rolę jednego konta, znając tylko jego login (to samo zrobisz z karty konta w zakładce **Konta**):

1. W polu **Login konta** wpisz login (wielkość liter nie ma znaczenia).
2. Kliknij **Nadaj rolę prowadzącego** albo **Odbierz rolę prowadzącego** i potwierdź w oknie (**Nadaj rolę** / **Odbierz rolę**).
3. Pod przyciskami pojawi się wynik. Użytkownik zobaczy nową rolę najpóźniej po odświeżeniu sesji.

![Udana zmiana roli: konto ma teraz rolę prowadzącego](img/administrator-rola-nadana.png)

Kiedy zmiana się nie uda (komunikat pod przyciskami powie dlaczego):

- **Prowadzący ma aktywne grupy**: rolę prowadzącego odbierzesz dopiero wtedy, gdy prowadzący zarchiwizuje wszystkie swoje grupy.
- **Student należy do aktywnej grupy**: nie może zostać prowadzącym, dopóki prowadzący nie usunie go z tych grup albo grupy nie zostaną zarchiwizowane.
- **Konto administratora**: roli administratora nie da się nadać ani odebrać.
- **Nie ma konta o tym loginie**: sprawdź login albo najpierw zaimportuj konto.

![Odmowa odebrania roli prowadzącemu, który ma aktywne grupy](img/administrator-role.png)
