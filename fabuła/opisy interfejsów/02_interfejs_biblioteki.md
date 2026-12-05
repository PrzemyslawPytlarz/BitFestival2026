# Interfejs 02 — Biblioteka (Hub)

## Skala, kamera i oprawa
* **Skala postaci:** Postacie i obiekty w skali ok. **64×64 px** (wysoka rozdzielczość pixel-art, proporcjonalne wysokie regały, okna gotyckie, pulpity i meble).
* **Brak animacji:** Statyczne, czyste sprite'y postaci (bez tła) oraz tła w spójnej rozdzielczości.
* **Czcionka:** `VT323`.
* **Rozmiar mapy i kamera:** Biblioteka jest większa niż jeden ekran komputera; kamera płynnie przesuwa się po Bibliotece w miarę ruchu postaci (`WASD` / strzałki).

## Elementy interaktywne w Bibliotece
1. **Siedzący Głupiec** *(jedyny NPC w Bibliotece, poza pasywna w fotelu, bez tła)*:
   * **Przed przejściem baśni:** przy interakcji (`E` / `Spacja`) wyświetla się krótki **dymek czatu nad głową** (przypomnienie: zdobądź Rdzeń/Kulę z baśni, a odzyskasz duszę).
   * **Po przejściu baśni:** otwiera się **pełnoekranowa konwersacja** z dymkami czatu i odnośnikami do wyboru (wyjaśnienie znaczenia wyborów i oddanie zdobytej Kuli).
2. **Biurko Poświęcenia:**
   * Osobny mebel z wagą i świecami. Otwiera ekran wymiany zdobytych Pamiątek (np. *Futerko Patrika*) na **modyfikatory przemieszczania się** (bez statystyk emocjonalnych).
3. **Księgi na pulpitach:**
   * **1 aktywna księga:** *Czerwony Kapturek* — otwiera pełnoekranowe okno wejścia do baśni.
   * **10 ksiąg na przyszłość:** rozmieszczone w skrzydłach Biblioteki, każda z własnym dymkiem interakcji.

## HUD w Bibliotece
* Nazwa aktualnego skrzydła Biblioteki.
* Licznik zbadanych ksiąg (`X / 11`).
* Zdobyte **Kule zakończeń** (Złota / Karmazynowa / Błękitna) oraz aktywne efekty stałe (np. *Wilk-towarzysz* lub *Kulawy*).
