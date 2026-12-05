# Interfejs 04 — Las Czerwonego Kapturka (Labirynt)

## Mapa i nawigacja
* **Rozmiar:** Mapa lasu jest **znacznie większa od Biblioteki**, z kamerą śledzącą ruch postaci.
* **Struktura:** Labirynt ścieżek połączony z **3 polanami**. Poruszanie się możliwe jest wyłącznie po ścieżkach i polanach (ściany z gęstych drzew pixel-art w skali dopasowanej do postaci ok. 64×64 px).
* **Brak animacji:** Statyczne, czytelne sprite'y postaci bez tła (Myśliwy, Wilk, Czerwony Kapturek, Zając Patrik, Babcia).

## HUD w Lesie
* **Górny lewy róg:** Nazwa strefy (np. *Labirynt Leśny*, *Polana Północna*, *Środek Labiryntu*, *Okolice Chatki Babci*).
* **Górny prawy róg (Ekwipunek i statusy):**
  * Przedmioty: *Sałata*, *Zając Patrik*, *Strzelba*, *Koszyk Kapturka*.
  * Statusy fabularne: stan *Wilka* (brak / oswojony / zastraszony), status *Wiedzy o Myśliwym*, ewentualny efekt *Kulawy*.
* **Ekran zakończenia etapu:** Wyświetlenie jednej z **3 Kul Zakończenia** (Złota, Karmazynowa lub Błękitna) z krótkim podsumowaniem losu postaci i przyciskiem powrotu do Biblioteki.
