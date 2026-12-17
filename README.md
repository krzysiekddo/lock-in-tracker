# 100 dni

Tracker wyzwania 100 dni: codziennie pompki, podciągnięcia i przysiady w domu (Vite, React, TypeScript, Firebase).

- **Test maxów na start**: jedna seria do upadku na każde ćwiczenie, z opcjonalnym obciążeniem w plecaku. Kolejne testy aplikacja podpowiada w dniach 25, 50, 75 i 100, a zrobić je można w każdej chwili.
- **Plan**: serie × powtórzenia i obciążenie (kg w plecaku) osobno dla każdego ćwiczenia. Podpowiedź startowa to ok. 60% maksa na serię; po każdym teście można przyjąć nowy plan.
- **Dziś**: numer dnia wyzwania, serie do odhaczenia (powtórzenia i kg można poprawić w każdej serii), timer przerwy między seriami z „Pomiń” i „+30 s”.
- **Postęp**: passa, zaliczone dni, suma powtórzeń, maxy od startu do teraz i siatka 100 dni.

Dane użytkownika są w Firestore pod `lockin/{uid}/challenge/c100` (wyzwanie, plan, testy) i `lockin/{uid}/challenge/c100/days/{RRRR-MM-DD}` (serie z danego dnia). Reguły z `firestore.rules` obejmują całe `lockin/{uid}`.

## Firebase

Projekt Firebase: **Lock In** (`lock-in-fe8b4`) — logowanie Google, Firestore w regionie `eur3`, domena `krzysiekddo.github.io` dodana w **Authentication > Settings > Authorized domains**.

Konfiguracja webowa jest wpisana w `.github/workflows/deploy.yml`. Nie jest tajna: i tak trafia do kodu strony, a dostęp do danych pilnują reguły Firestore. Do pracy lokalnej skopiuj te same wartości do pliku `.env` (wzór w `.env.example`).

## Uruchomienie

```sh
npm install
npm run dev
```

Aplikacja działa pod adresem <http://localhost:5173/lock-in-tracker/>.

## Wdrożenie na GitHub Pages

Każdy push na `main` buduje i publikuje aplikację pod adresem <https://krzysiekddo.github.io/lock-in-tracker/> (workflow `.github/workflows/deploy.yml`, **Settings > Pages > Source: GitHub Actions**). Otwarta aplikacja sama wykrywa nową wersję i pokazuje pasek „odśwież”.
