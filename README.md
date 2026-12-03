# WYSZUKIWAJKA 2.2

Aplikacja Android do wyszukiwania indeksów i kontroli dostawy.

## Nowości 2.2
- Skanowanie tylko w małej ramce: ramka dokładnie pokrywa się z odczytywanym obszarem, można ją przesunąć dotknięciem i zmienić jej rozmiar (Mała/Średnia/Duża).
- Automatyczne wywołanie klawiatury numerycznej po wybraniu indeksu i otwarciu pola ilości.
- Ręczne dodawanie indeksu spoza importowanej listy wraz z ilością WZ.
- Raport odbioru zapisywany jako plik `.html` (czytelny w każdej przeglądarce, tekst do zaznaczania, przyciski „Kopiuj całość” i „Kopiuj” przy każdej sekcji).
- Build z luźnych plików w repozytorium – bez pakowania ZIP-a.

## Budowanie APK (GitHub Actions)
**Jednorazowo:** wgraj do repozytorium wszystkie pliki z tej paczki (razem z `.github/` i `debug.keystore`) – luzem, w głównym katalogu.

**Każda kolejna aktualizacja:** w GitHub wejdź w plik (np. `app.js`) → ołówek → wklej nową treść → *Commit*. Albo *Add file → Upload files* i wrzuć podmienione pliki. Build startuje sam po zatwierdzeniu zmiany.
Gotowe APK: zakładka **Actions** → ostatni przebieg → **Artifacts → WYSZUKIWAJKA-APK**.

Aktualizacja instaluje się na istniejącej aplikacji bez odinstalowywania (stały klucz `debug.keystore`, rosnący numer wersji) – listy i dane zostają. **Nie usuwaj `debug.keystore`.**

Awaryjnie workflow zbuduje też projekt z pliku `.zip` w repozytorium, jeśli nie ma w nim luźnych plików.

## Lokalnie
`npm install`, `npm test`, `npm run build`.
