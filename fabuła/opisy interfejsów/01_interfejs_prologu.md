# Interfejs 01 — Prolog (Rozmowa z Głupcem)

## Układ ekranu
* **Rozdzielczość i styl:** Wysoka rozdzielczość pixel-art, ostre krawędzie (`image-rendering: pixelated`), **bez animacji** (statyczne, wyraźne ujęcia postaci).
* **Czcionka:** `VT323` (czytelna czcionka pikselowa).
* **Rozmieszczenie postaci:**
  * **Lewa strona:** Nasza postać (skala dopasowana do reszty gry, ok. 64×64 px i jej wielokrotności w zbliżeniu).
  * **Prawa strona:** Głupiec (sprite w pozie konwersacyjnej, bez tła).
* **Tło:** Mroczna, minimalistyczna pustka / próg Biblioteki bez rozpraszających elementów.

## Przebieg i obsługa dialogu
* **Dymki czatu nad postaciami:** Wymieniają się między Głupcem (po prawej) a naszą postacią (po lewej).
* **Rytm rozmowy:** Głównie mówi i tłumaczy Głupiec (cel: odzyskanie duszy poprzez odnowienie wyblakłych baśni); nasza postać odpowiada tylko sporadycznie.
* **Sterowanie:** `Spacja` / `Enter` / kliknięcie myszą przechodzi do kolejnego dymka; `Esc` pozwala pominąć prolog i przejść bezpośrednio do Biblioteki.
