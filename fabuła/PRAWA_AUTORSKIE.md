# Prawa Autorskie, Licencje i Źródła — *Biblioteka Głupca*

Niniejszy dokument opisuje status prawnoautorski oraz licencje wszystkich zasobów wykorzystanych w projekcie gry **„Biblioteka Głupca”** przygotowanym na **BitFestival 2026**. Wszystkie zewnętrzne materiały użyte w grze pochodzą z legalnych źródeł udostępnianych na otwartych licencjach lub z domeny publicznej.

---

## 1. Kod źródłowy i efekty dźwiękowe (`gra/`)

- **Pliki:** `gra/index.html`, `gra/style.css`, `gra/game.js`, `gra/book2_hansel.js`
- **Status prawny:** Autorski kod źródłowy projektu (HTML5 Canvas, CSS3, Vanilla JavaScript — bez zewnętrznych płatnych silników ani bibliotek objętych restrykcyjnymi licencjami).
- **Efekty dźwiękowe (SFX):** Wszystkie dźwięki interfejsu, głosy postaci w trakcie wypisywania tekstu oraz fanfary zdobycia Kul Fabuły są **syntezowane proceduralnie w czasie rzeczywistym** za pomocą wbudowanego w przeglądarkę **Web Audio API** — nie wykorzystują żadnych zewnętrznych plików ani sampli objętych cudzymi prawami autorskimi.

---

## 2. Fabuła, dialogi i inspiracje literackie (`fabula/`, `Pełna fabuła.md`)

- **Scenariusz, dialogi, rozgałęzienia i opisy:** Autorska twórczość autorów projektu.
- **Motywy baśniowe i literackie z domeny publicznej (Public Domain):**
  - *Czerwony Kapturek* (*Rotkäppchen*) oraz *Jaś i Małgosia* (*Hänsel und Gretel*) — tradycyjne baśnie ludowe spisane m.in. przez Charles'a Perraulta (1697) oraz braci Grimm (1812); utwory te znajdują się w **domenie publicznej**.
  - Motyw *Żółtego Znaku* (*The Yellow Sign*) — nawiązanie do klasycznego zbioru *The King in Yellow* Roberta W. Chambersa (1895), również znajdującego się w **domenie publicznej**.

---

## 3. Grafika, sprite'y i ilustracje (`assets/`, `zdjecia_wydarzen_czerwony_kaptorek/`)

- **Arkusze postaci (`assets/*`):** 8-kierunkowe arkusze chodu i animacje bezczynności postaci (Prolog, Biblioteka, Księga I, Księga II) przygotowane specjalnie na potrzeby tego projektu.
- **Miniatury przedmiotów i kul (`assets/items/`):** Zestaw 21 pixel-artowych ikon (`16×16 px`) przedmiotów fabularnych, pamiątek oraz Kul Fabuły utworzonych bezpośrednio na potrzeby gry.
- **Otoczenie (Biblioteka, Las, Bagna Melasy, Katedra z Piernika, Chatka Babci):** Generowane proceduralnie w kodzie gry (HTML5 Canvas).
- **Ilustracje scen wydarzeń i ramka tekstu (`zdjecia_wydarzen_czerwony_kaptorek/`):** 12 statycznych ilustracji dla scen pośrednich i zakończeń Księgi I oraz pergaminowa ramka opisów (`98e08199-613a-4991-94ad-abb4074c37a0.png`) przygotowane i obrobione specjalnie na potrzeby projektu.

---

## 4. Ścieżka dźwiękowa (`soundtracks/`)

Muzyka tła pochodzi z serwisu **OpenTracks** *(dawniej DOVA-SYNDROME)* i jest wykorzystywana zgodnie z **OpenTracks / DOVA-SYNDROME Free BGM License** (bezpłatna licencja royalty-free do użytku niekomercyjnego i komercyjnego, dopuszczająca zapętlanie, przycinanie oraz płynne przejścia fade-in / fade-out w grach). Szczegółowa dokumentacja znajduje się również w pliku `soundtracks/LICENCJA_I_ZRODLA.md`.

| Plik | Miejsce w grze | Tytuł utworu | Autor | Licencja | Źródło |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `soundtracks/biblioteka_10657.mp3` | Prolog i Biblioteka na Granicy | *華舞* *(Hanamai)* | **shimtone** | OpenTracks / DOVA-SYNDROME Free BGM License | [OpenTracks #10657](https://opentracks.com/bgm/detail/10657) · [YouTube](https://youtu.be/gTttZarTybU) |
| `soundtracks/ksiega1_czerwony_kapturek_8853.mp3` | Księga I — Las Czerwonego Kapturka | *BGM006 - 哀愁2* *(Aishū 2)* | **Sound Of Incense** | OpenTracks / DOVA-SYNDROME Free BGM License | [OpenTracks #8853](https://opentracks.com/bgm/detail/8853) · [YouTube](https://youtu.be/7HlJDMl1Gds) |

**Zastrzeżenia licencyjne OpenTracks:**
- Zabroniona jest samodzielna redystrybucja samych plików `.mp3` jako oddzielnej paczki muzycznej lub roszczenie sobie praw autorskich do samych utworów.

---

## 5. Czcionki (`gra/index.html`, `gra/style.css`)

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
> - **Kod, scenariusz i oprawa graficzna:** Autorzy projektu
> - **Muzyka (OpenTracks / DOVA-SYNDROME Free BGM License):**
>   - *„華舞” (Hanamai)* — shimtone
>   - *„BGM006 - 哀愁2” (Aishū 2)* — Sound Of Incense
> - **Efekty dźwiękowe:** Synteza proceduralna (Web Audio API)
> - **Czcionki (SIL OFL 1.1 / Google Fonts):** VT323 (Peter Hull), Almendra (Ana Sanfelippo), Caveat (Pablo Impallari)
> - **Inspiracje literackie (Public Domain):** baśnie braci Grimm i Charles'a Perraulta, *The King in Yellow* (R. W. Chambers, 1895)
