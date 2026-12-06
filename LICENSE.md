# Prawa Autorskie, Licencje i Źródła — *Biblioteka Głupca*

Niniejszy dokument opisuje status prawnoautorski oraz licencje wszystkich zasobów wykorzystanych w projekcie gry **„Biblioteka Głupca”** przygotowanym na **BitFestival 2026**. Projekt jest realizowany z użyciem narzędzi **sztucznej inteligencji (AI)** pod kierunkiem i redakcją autorów projektu. Wszystkie zewnętrzne materiały użyte w grze pochodzą z legalnych źródeł udostępnianych na otwartych licencjach lub z domeny publicznej.

---

## 1. Kod źródłowy i efekty dźwiękowe (`index.html`, `css/`, `js/`)

- **Pliki:** `index.html`, `css/style.css`, `js/game.js`, `js/book2_hansel.js`
- **Status prawny:** Kod źródłowy projektu opracowany z użyciem narzędzi sztucznej inteligencji (HTML5 Canvas, CSS3, Vanilla JavaScript — bez zewnętrznych płatnych silników ani bibliotek objętych restrykcyjnymi licencjami).
- **Efekty dźwiękowe (SFX):** Wszystkie dźwięki interfejsu, głosy postaci w trakcie wypisywania tekstu oraz fanfary zdobycia Kul Fabuły są **syntezowane proceduralnie w czasie rzeczywistym** za pomocą wbudowanego w przeglądarkę **Web Audio API** — nie wykorzystują żadnych zewnętrznych plików ani sampli objętych cudzymi prawami autorskimi.

---

## 2. Fabuła, dialogi i inspiracje literackie (`fabula/`)

- **Scenariusz, dialogi, rozgałęzienia i opisy (`fabula/Pełna fabuła.md`, `fabula/prolog/`, `fabula/ksiega_1_czerwony_kapturek/`, `fabula/ksiega_2_jas_i_malgosia/`):** Opracowane przez autorów projektu z użyciem narzędzi sztucznej inteligencji (AI).
- **Motywy baśniowe i literackie z domeny publicznej (Public Domain):**
  - *Czerwony Kapturek* (*Rotkäppchen*) oraz *Jaś i Małgosia* (*Hänsel und Gretel*) — tradycyjne baśnie ludowe spisane m.in. przez Charles'a Perraulta (1697) oraz braci Grimm (1812); utwory te znajdują się w **domenie publicznej**.
  - Motyw *Żółtego Znaku* (*The Yellow Sign*) — nawiązanie do klasycznego zbioru *The King in Yellow* Roberta W. Chambersa (1895), również znajdującego się w **domenie publicznej**.

---

## 3. Grafika, sprite'y i ilustracje (`assets/`)

- **Arkusze postaci (`assets/characters/*`):** 8-kierunkowe arkusze chodu i animacje bezczynności postaci (Prolog, Biblioteka, Księga I, Księga II) przygotowane specjalnie na potrzeby tego projektu z użyciem narzędzi sztucznej inteligencji (AI).
- **Miniatury przedmiotów i kul (`assets/items/`):** Zestaw 21 pixel-artowych ikon (`16×16 px`) przedmiotów fabularnych, pamiątek oraz Kul Fabuły utworzonych na potrzeby gry z użyciem narzędzi sztucznej inteligencji (AI).
- **Otoczenie (Biblioteka, Las, Bagna Melasy, Katedra z Piernika, Chatka Babci):** Generowane proceduralnie w kodzie gry (HTML5 Canvas).
- **Ilustracje scen wydarzeń i ramka tekstu (`assets/scenes/ksiega_1_czerwony_kapturek/`, `assets/ui/`):** 12 statycznych ilustracji dla scen pośrednich i zakończeń Księgi I oraz pergaminowa ramka opisów (`assets/ui/ramka_pergaminowa.png`) wygenerowane i obrobione specjalnie na potrzeby projektu z użyciem narzędzi sztucznej inteligencji (AI).

---

## 4. Ścieżka dźwiękowa (`assets/audio/`)

Muzyka tła pochodzi z serwisu **OpenTracks** *(dawniej DOVA-SYNDROME)* i jest wykorzystywana zgodnie z **OpenTracks / DOVA-SYNDROME Free BGM License** (bezpłatna licencja royalty-free do użytku niekomercyjnego i komercyjnego, dopuszczająca zapętlanie, przycinanie oraz płynne przejścia fade-in / fade-out w grach). Szczegółowa dokumentacja znajduje się również w pliku `assets/audio/LICENSE.md`.

| Plik | Miejsce w grze | Tytuł utworu | Autor | Licencja | Źródło |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `assets/audio/biblioteka_10657.mp3` | Prolog i Biblioteka na Granicy | *華舞* *(Hanamai)* | **shimtone** | OpenTracks / DOVA-SYNDROME Free BGM License | [OpenTracks #10657](https://opentracks.com/bgm/detail/10657) · [YouTube](https://youtu.be/gTttZarTybU) |
| `assets/audio/ksiega1_czerwony_kapturek_8853.mp3` | Księga I — Las Czerwonego Kapturka | *BGM006 - 哀愁2* *(Aishū 2)* | **Sound Of Incense** | OpenTracks / DOVA-SYNDROME Free BGM License | [OpenTracks #8853](https://opentracks.com/bgm/detail/8853) · [YouTube](https://youtu.be/7HlJDMl1Gds) |

**Zastrzeżenia licencyjne OpenTracks:**
- Zabroniona jest samodzielna redystrybucja samych plików `.mp3` jako oddzielnej paczki muzycznej lub roszczenie sobie praw autorskich do samych utworów.

---

## 5. Czcionki (`index.html`, `css/style.css`)

Projekt korzysta z otwartych krojów pisma udostępnianych przez **Google Fonts** na licencji **SIL Open Font License 1.1 (OFL-1.1)**, która zezwala na bezpłatne używanie, osadzanie i rozpowszechnianie w projektach niekomercyjnych oraz komercyjnych:

| Czcionka | Zastosowanie w grze | Autor / Projekt | Licencja | Źródło |
| :--- | :--- | :--- | :--- | :--- |
| **VT323** | Interfejs HUD, dialogi, podpowiedzi | Peter Hull | SIL Open Font License 1.1 | [Google Fonts — VT323](https://fonts.google.com/specimen/VT323) |
| **Almendra** | Tytuły i wstęgi na pergaminowej ramce scen | Ana Sanfelippo | SIL Open Font License 1.1 | [Google Fonts — Almendra](https://fonts.google.com/specimen/Almendra) |
| **Caveat** | Odręczny, baśniowy tekst opisów scen wydarzeń | Pablo Impallari | SIL Open Font License 1.1 | [Google Fonts — Caveat](https://fonts.google.com/specimen/Caveat) |

Jako czcionki zapasowe (offline fallback) zdefiniowano standardowe kroje systemowe (`Courier New`, `Georgia`, `Apple Chancery`, `Bradley Hand`, `Segoe Script`, `monospace`, `serif`, `cursive`).

---

## 6. Napisy końcowe / Uznanie autorstwa (Credits)

> **Biblioteka Głupca** — projekt konkursowy (BitFestival 2026)
>
> - **Kod, scenariusz i oprawa graficzna:** Autorzy projektu (z wykorzystaniem narzędzi sztucznej inteligencji — AI)
> - **Muzyka (OpenTracks / DOVA-SYNDROME Free BGM License):**
>   - *„華舞” (Hanamai)* — shimtone
>   - *„BGM006 - 哀愁2” (Aishū 2)* — Sound Of Incense
> - **Efekty dźwiękowe:** Synteza proceduralna (Web Audio API)
> - **Czcionki (SIL OFL 1.1 / Google Fonts):** VT323 (Peter Hull), Almendra (Ana Sanfelippo), Caveat (Pablo Impallari)
> - **Inspiracje literackie (Public Domain):** baśnie braci Grimm i Charles'a Perraulta, *The King in Yellow* (R. W. Chambers, 1895)
