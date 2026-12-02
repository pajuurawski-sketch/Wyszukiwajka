# WYSZUKIWAJKA

Aplikacja na Androida do szybkiego wyszukiwania numerów i nazw z własnej listy.

## Co potrafi
- **Import listy**: Excel (.xlsx, .xls, .ods), Word (.docx, także tabele), PDF (także skany – przez OCR), CSV, TXT
- **Wyszukiwanie** po numerze lub nazwie; `W0001` znajdzie `W-0001`, bez polskich znaków też działa
- **Zielone zaznaczanie** pozycji, zapamiętywane na telefonie + pasek postępu
- **Skanowanie zdjęciem**: robisz zdjęcie kartki, aplikacja rozpoznaje tekst (OCR, offline) i pokazuje pasujące pozycje z listy (toleruje pomyłki typu `O`/`0`, `I`/`1`)
- Wiele list, historia, ustawienia, kopiowanie listy ze statusami do schowka

## Kontrola dostawy z magazynu (2.1)
1. Importujesz listę zamówioną na zlecenie (numery pozycji **lp** zostają i działa wyszukiwanie `#12`).
2. Przy palecie porównujesz z WZ: zaznaczasz pozycję (lub wpisujesz **ilość z WZ** – to też zaznacza). Skan zdjęcia WZ podpowiada ilość, gdy stoi przy „szt/kpl/…”.
3. Filtry **Do zrobienia** (nie dojechało) i **Zaznaczone** mają liczniki.
4. **Zakończ i zrób raport PDF**: braki → niepełne ilości → zaznaczone, z numerem zlecenia, WZ, kto sprawdził i datą. PDF wysyłasz/zapisujesz z okna udostępniania Androida.
5. Excel/CSV/Word z nagłówkami (Lp, Indeks, Nazwa, Ilość) – kolumny są rozpoznawane automatycznie.

## Jak zapisać listę, żeby import działał najlepiej
Jedna pozycja w wierszu. Kod może stać na początku lub w osobnej kolumnie, numeracja „1.” jest pomijana:
```
1. W-0001 wtrysk
2. T-00315-01
3. 6384828 left perforation
```

## Zbudowanie APK (GitHub)
1. Wgraj całą zawartość tego folderu do repozytorium (gałąź `main`).
2. Zakładka **Actions → WYSZUKIWAJKA - Android APK → Run workflow** (uruchomi się też samo po każdym pushu).
3. Po kilku minutach pobierz **WYSZUKIWAJKA-APK** z sekcji *Artifacts*, rozpakuj i zainstaluj `app-debug.apk` na telefonie (zezwól na instalację z nieznanych źródeł).

## Lokalnie
```
npm install
npm test
npm run build      # składa folder www/ (z bibliotekami offline)
```

## Struktura
- `index.html`, `style.css` – interfejs
- `core.js` – parsowanie list, wyszukiwanie, dopasowanie OCR (testowane w `test.js`)
- `app.js` – import plików, aparat/OCR, zapis danych
- `build.js` – kopiuje biblioteki (SheetJS, mammoth, pdf.js, tesseract.js + dane języka) do `www/vendor`, dzięki czemu wszystko działa bez internetu
