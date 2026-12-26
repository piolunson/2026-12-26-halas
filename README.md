# Hałas

Kalkulator dziennej dawki hałasu. Z poziomów i czasów liczy poziom równoważny LEX,8h, procent dawki względem 85 dB przez 8 godzin oraz czas, który został do progów 80, 85 i 87 dB.

Przydaje się przy kosiarce, koncercie, słuchawkach i pracy w warsztacie — zanim zacznie dzwonić w uszach.

Działa w przeglądarce, bez konta i bez internetu. Wpisany dzień zostaje w `localStorage` na tym urządzeniu.

## Jak tego użyć

1. Dodaj odcinek: nazwa, poziom w dB(A) i czas. Albo wybierz przykład (odkurzacz, koncert, szlifierka).
2. Na górze zobaczysz LEX,8h, pasek dawki i werdykt względem progów BHP.
3. Blok „Ile jeszcze” mówi, jak długo możesz zostać przy wybranym dalszym poziomie.
4. Jeśli masz ochronniki, wpisz ich SNR. Tryb ostrożny odejmuje tylko połowę SNR — producenckie liczby bywają zbyt ładne.

Krótki, bardzo głośny odcinek mocno podnosi wynik. Poziom równoważny rozkłada całą energię na 8 godzin, więc kwadrans przy szlifierce potrafi wyczerpać dzienny limit.

## Jak liczy

Wymiana 3 dB, tak jak w ściągach BHP. Każde kolejne 3 dB skraca dozwolony czas o połowę:

```text
dawka = Σ (ti / 8) · 2^((Li − 85) / 3)
LEX,8h = 85 + 3 · log2(dawka)
```

`Li` to poziom w dB(A), `ti` to czas w godzinach. Dawka 1 (100% na pasku) to 85 dB przez 8 godzin.

To ta sama zasada co w dyrektywie 2003/10/WE. Czysty wzór 10·log10 różni się o około 0,01 dB na każde 3 dB, mniej niż błąd miernika, więc tu czas wychodzi równo: 88 dB to 4 godziny, 100 dB to 15 minut.

Progi:

- 80 dB — dolna wartość działania
- 85 dB — górna wartość działania (100% dawki na pasku)
- 87 dB — wartość graniczna na uchu

Tłumienie ochronników to uproszczenie: ten sam SNR jest odejmowany od każdego odcinka, co obniża LEX o tę samą liczbę decybeli. To nie jest metoda HML i nie zastępuje pomiaru.

## API

Brak. Całość liczy się lokalnie, więc aplikacja działa też bez sieci.

## Wersja live

https://piolunson.github.io/2026-12-26-halas/

## Licencja

MIT
