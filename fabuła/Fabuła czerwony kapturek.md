# Fabuła — Czerwony Kapturek

## 1. Układ lasu i mechanika eksploracji
* **Mapa:** Rozległy **labirynt leśny** (znacznie większy od Biblioteki) złożony ze ścieżek oraz **3 polan**. Gracz może poruszać się **wyłącznie po ścieżkach i polanach** (gęsty las stanowi granice labiryntu).
* **Zasada interakcji:**
  * Przechodząc obok postaci, nad jej głową pojawia się **dymek czatu** zachęcający do rozmowy.
  * Aby rozpocząć właściwą rozmowę / wybór fabularny (ekran full-screen), należy wcisnąć przycisk interakcji (`E` / `Spacja`).
* **Rozmieszczenie obiektów i postaci:**
  * **Sałata:** respi się w kilku punktach przy ścieżkach.
  * **Zając (Patrik):** respi się na **każdej z 3 polan** i ucieka przed graczem. Da się go złapać **wyłącznie posiadając sałatę**.
  * **Myśliwy** i **Wilk:** pojawiają się przy ścieżkach w **losowych punktach** labiryntu.
  * **Czerwony Kapturek:** znajduje się na **ścieżce w centrum labiryntu**.
  * **Babcia (Chatka):** jako jedyna ma stałe położenie — w **najdalszym punkcie labiryntu leśnego**.

---

## 2. Postacie i ich wpływ na fabułę

### Myśliwy *(Główny Zły — ukryty antagonista)*
* Nie mówi o tym wprost, ale **chce zabić Babcię**.
* **Spotkany przed Wilkiem:**
  * Może dać graczowi **Strzelbę**, aby grozić Wilkowi (co prowadzi do tragedii u Kapturka).
  * **Kolaboracja (Droga Zła):** gracz może wejść z nim w układ i wspólnie zabić wszystkich w lesie, jednak za karę otrzymuje **stały, potężny nerf do ruchu w całej grze — efekt „Kulawy”**.
  * **Poznanie jego zamiarów na początku:** jedyna szansa, by ocalić wszystkich ludzi (przekonując go, by zabił Wilka w zamian za koszyk Kapturka) albo przygotować się na zdemaskowanie i zabicie go pod chatką Babci.

### Wilk
* Chce zjeść Czerwonego Kapturka.
* **Jeśli przed Wilkiem złapiemy Zająca:** karmimy Wilka zającem → **Wilk zostaje oswojony jako przyjaciel i nas słucha**.
* **Jeśli przed Wilkiem mamy Strzelbę od Myśliwego:** możemy mu zagrozić → Wilk idzie za nami zastraszony, ale **przy spotkaniu z Kapturkiem natychmiast ją rozszarpuje**.
* **Jeśli spotkamy go bez przygotowania:** Wilk nieoswojony zjada Kapturka przy spotkaniu na środku labiryntu.
* **Zasada stałego towarzysza:** **Zawsze, gdy na koniec baśni Wilk oswojony jako przyjaciel przeżyje, zostaje z graczem na stałe** i towarzyszy mu w pozostałych legendach.

### Zając (Patrik)
* Ucieka przed graczem na 3 polanach; daje się złapać **tylko z sałatą**.
* Służy wyłącznie do **oswojenia Wilka**.

### Czerwony Kapturek
* **Jeśli Wilk ją zjadł / rozszarpał:** zabieramy koszyk i sami niesiemy go do Babci. Pod chatką zatrzymuje nas Myśliwy — możemy **poświęcić Wilka** (przeżywa sama Babcia), **dać zabić Babcię i uwolnić Wilka**, albo **zabić Myśliwego** (wariant *Odkrycia Prawdy*).
* **Jeśli Wilk został oswojony:** pomagamy Kapturkowi dostarczyć koszyk Babci. Pod chatką dochodzi do konfrontacji z Myśliwym — możemy **poświęcić Wilka, aby ocalić Kapturka**, **zabić Kapturka, zostając na stałe z Wilkiem**, albo **zdemaskować i zabić Myśliwego** (z ocalonym Kapturkiem i oswojonym Wilkiem).

### Babcia
* Czeka w chatce w najdalszym punkcie labiryntu. Finałowa rozmowa i los Babci zależą bezpośrednio od wszystkich wcześniejszych wyborów w lesie.

---

## 3. Mapa scenariusza (3 główne drogi)

```mermaid
flowchart TD
    Start["WEJŚCIE DO LABIRYNTU"] --> Faza1{"Eksploracja ścieżek i 3 polan"}
    Faza1 --> Salata["Sałata -> Złapanie Zająca na polanie"]
    Faza1 --> Mysliwy["Myśliwy (przed Wilkiem)"]
    Faza1 --> Wilk0["Wilk (bez przygotowania)"]

    Mysliwy -->|"Kolaboracja"| Zlo["DROGA II: DROGA ZŁA\nZabijacie wszystkich\nEfekt stały: KULAWY"]
    Mysliwy -->|"Bierzesz Strzelbę"| Strzelba["Masz Strzelbę"]
    Mysliwy -->|"Poznajesz zamiary"| Wiedza["FLAGA: Znasz plan Myśliwego"]

    Salata --> WilkOk["Wilk nakarmiony Zającem -> OSWOJONY"]
    Strzelba --> WilkStrach["Wilk zastraszony Strzelbą"]

    Wilk0 --> KapturekDead["Wilk zjada Kapturka -> niesiesz koszyk sam"]
    WilkStrach --> KapturekDead
    WilkOk --> KapturekAlive["Kapturek żyje -> niesiecie koszyk razem"]

    KapturekDead --> FinalDead{"Pod Chatką: Myśliwy"}
    FinalDead -->|"Poświęć Wilka"| EndOryg1["DROGA I: ORYGINALNE (sama Babcia)"]
    FinalDead -->|"Daj zabić Babcię, uwolnij Wilka"| EndZlo2["SAD END (Wilk wolny, Babcia martwa)"]
    FinalDead -->|"Zabij Myśliwego"| EndPrawdaA["DROGA III: ODKRYCIE PRAWDY (wariant A: Babcia żyje)"]

    KapturekAlive --> FinalAlive{"Pod Chatką: Myśliwy"}
    FinalAlive -->|"Poświęć Wilka, ocal Kapturka"| EndOryg2["DROGA I: ORYGINALNE (Kapturek i Babcia żyją)"]
    FinalAlive -->|"Zabij Kapturka, zostań z Wilkiem"| EndPrawdaB["DROGA III: ODKRYCIE PRAWDY (wariant B: Myśliwy ginie, WILK NA STAŁE)"]
    FinalAlive -->|"Znasz zamiary + Wilk -> Zabij Myśliwego"| EndPrawdaC["DROGA III: ODKRYCIE PRAWDY (wariant C: Babcia, Kapturek i WILK NA STAŁE)"]

    Wiedza -->|"Przekonaj Myśliwego: zabija Wilka za koszyk"| EndOryg3["DROGA I: ORYGINALNE (Sekretne — wszyscy ludzie żyją)"]
```

---

## 4. Końcowe nagrody — 3 Kule Zakończenia

Po ukończeniu baśni gracz otrzymuje jedną z **3 Kul o różnych kolorach** (rdzeń baśni przekazywany Głupcowi w Bibliotece):

| Droga / Rodzaj zakończenia | Kolor i nazwa Kuli | Warunek i stały efekt |
| :--- | :--- | :--- |
| **Droga I — Oryginalne zakończenie** | **Złota Kula (Kula Legendy)** `#f0c451` | Klasyczne domknięcie baśni (Wilk poświęcony/zabity, Babcia i/lub Kapturek ocalone; w tym układ za koszyk). |
| **Droga II — Droga Zła (Myśliwy)** | **Karmazynowa Kula (Kula Zdrady)** `#b82838` | Kolaboracja z Myśliwym (wszyscy giną) lub oddanie Babci na śmierć. Przy kolaboracji: stały efekt **Kulawy** (trwały nerf ruchu). |
| **Droga III — Odkrycie Prawdy** | **Błękitna Kula (Kula Prawdy)** `#4db8e8` | Zdemaskowanie i **zabicie Myśliwego** (dowolny wariant ocalałych). Jeśli oswojony Wilk przeżył → **zostaje z graczem na stałe** w kolejnych legendach. |
