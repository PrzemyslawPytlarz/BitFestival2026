# Czerwony Kapturek — Rozpiska fabularna i drzewko zależności

## 1. Schemat zależności kolejności i wyborów

```mermaid
flowchart TD
    Start["Wejście do Lasu"] --> Salata["Ukryta Polana: Sałata"]
    Start --> Mysliwy["Spotkanie: Myśliwy"]
    Start --> Wilk1["Spotkanie: Wilk (bez przygotowania)"]

    Salata --> Patrik["Spotkanie: Zając Patrik (dajesz sałatę -> idzie z Tobą)"]
    Patrik --> WilkPatrik["Spotkanie z Wilkiem: Poświęcasz Patrika"]
    WilkPatrik --> WilkPrzyjaciel["Wilk-Przyjaciel (spokojny, najedzony)"]

    Mysliwy -->|"Poświęcasz coś Myśliwemu"| WyborM{"Wybór u Myśliwego"}
    WyborM -->|"Bierzesz Strzelbę"| WilkStrach["Zastraszasz Wilka strzelbą (idzie za Tobą w panice)"]
    WyborM -->|"Bierzesz pomoc do oswojenia (inna ofiara)"| WilkSpokojny["Oswajasz Wilka bez zabijania Patrika"]

    Wilk1 -->|"Wilk nieoswojony"| Smierc1["Znajdujesz Kapturka -> Wilk ROZRYWA ją przed interakcją"]
    WilkStrach -->|"Wilk przerażony/agresywny"| Smierc2["Znajdujesz Kapturka -> Wilk OD RAZU rzuca się na nią"]

    Smierc1 --> Pekniecie["PĘKNIĘCIE BAŚNI (Game Over -> powtórka) lub Sad End"]
    Smierc2 --> Pekniecie

    WilkPrzyjaciel --> KapturekOK["Znajdujesz Kapturka -> Pełna konwersacja (Full Screen)"]
    WilkSpokojny --> KapturekOK

    KapturekOK --> Chatka["Chatka Babci: Finał zależny od WSZYSTKICH wyborów"]
```

## 2. Szczegółowe ścieżki w lesie

### Ścieżka A — Wilk spotkany bez oswojenia (błędna kolejność)
1. Gracz trafia najpierw na Wilka, nie mając ani Patrika, ani pomocy Myśliwego.
2. Wilk nie zostaje oswojony i zaczyna krążyć w pobliżu.
3. Gdy gracz dociera do Czerwonego Kapturka, **Wilk rozrywa Kapturka, zanim gracz zdąży podjąć z nią interakcję**.
4. **Skutek:** *Pęknięcie Baśni* (konieczność powtórzenia etapu) — albo, jeśli gracz mimo wszystko wejdzie do Chatki Babci z pustymi rękami i zakrwawionym śladem, odblokowanie tragicznego finału (*Sad End*).

### Ścieżka B — Strzelba od Myśliwego i zastraszenie Wilka
1. Gracz odnajduje Myśliwego i poświęca mu coś, otrzymując **Strzelbę**.
2. Przy spotkaniu z Wilkiem gracz używa strzelby, by go zastraszyć.
3. Wilk zostaje zmuszony do uległości — **chodzi za graczem**, ale jest spięty i przerażony.
4. W momencie odnalezienia Czerwonego Kapturka **Wilk natychmiast rzuca się na Kapturka**.
5. **Skutek:** Przemoc/strach nie wystarcza do prawdziwego oswojenia — *Pęknięcie Baśni* (lub użycie strzelby w ostatniej chwili, by zabić Wilka → ścieżka brutalna / *Happy End* ze „złolem zabitym”, ale bez Wilka-przyjaciela).

### Ścieżka C — Sałata → Zając Patrik → Poświęcenie Patrika → Wilk-Przyjaciel
1. Gracz przeszukuje las i znajduje ukrytą **Sałatę**.
2. Odnajduje **Zająca Patrika** i daje mu sałatę — Patrik ufa graczowi i idzie z nim.
3. Przy spotkaniu z Wilkiem gracz decyduje się **poświęcić Patrika**.
4. Wilk zaspokaja głód i staje się **prawdziwym przyjacielem** gracza.
5. Przy spotkaniu z Czerwonym Kapturkiem Wilk zachowuje się spokojnie i nie atakuje — gracz prowadzi pełnoekranową rozmowę z Kapturkiem i wspólnie idą do chatki Babci.
6. **Zdobyte Pamiątki:** *Futerko Patrika*, *Kieł Wilka*, *Czerwona Wstążka*.

### Ścieżka D — Ocalenie Patrika dzięki ofierze u Myśliwego
1. Gracz odnajduje Myśliwego i zamiast strzelby wybiera trudniejszą ofiarę (np. oddaje znaleziony zasób lub zapasy z lasu), zdobywając sposób na spokojne oswojenie Wilka bez poświęcania Patrika.
2. Patrik i Kapturek docierają do chatki cali, ale gracz poniósł inną cenę, którą Babcia natychmiast dostrzega.

## 3. Finałowa interakcja z Babcią (typy Rdzeni Baśni)

Rozmowa z Babcią odbywa się na **pełnym ekranie** i dynamicznie odnosi się do każdego wyboru (czy Patrik żyje, co zrobiono u Myśliwego, jaki jest status Wilka, czy Kapturek dotarła bezpiecznie).

| Typ Rdzenia Baśni | Warunek uzyskania | Opis finału u Babci |
| :--- | :--- | :--- |
| **Rdzeń Jasny (*Happy End*)** | Złoczyńca (Wilk) zostaje zabity (np. strzelbą Myśliwego w obronie Kapturka) albo całkowicie zneutralizowany bez śmierci Kapturka i Patrika. | Babcia dziękuje za ocalenie wnuczki — baśń odzyskuje klasyczną, ostrą twarz „zwycięstwa nad bestią”. |
| **Rdzeń Gorzki (*Cena Poświęcenia*)** | Patrik został poświęcony, by Wilk stał się przyjacielem, a Kapturek dotarła bezpiecznie. | Babcia widzi ślad po Patriku na pysku Wilka i akceptuje, że las zawsze wymaga ofiary. Baśń odzyskuje twarz „ceny przetrwania”. |
| **Rdzeń Ciemny (*Sad End*)** | Protagonista baśni (Kapturek) ginie, a gracz mimo to staje przed Babcią i wyznaje prawdę. | Babcia rozpacza nad utraconą wnuczką — baśń domyka się jako przestroga bez ratunku. *(Uwaga: jeśli gracz skłamie lub pominie kluczowe elementy, następuje **Pęknięcie Baśni** / Game Over zamiast zdobycia Rdzenia.)* |
