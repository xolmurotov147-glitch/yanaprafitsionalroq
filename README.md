# Uzbekistan Grand RP (version 0.1)

## Run
1. Install Node.js 18+ and PostgreSQL, then create a database: `createdb grandrp`
2. `npm install`
3. Linux/macOS: `DATABASE_URL=postgres://USER:PASSWORD@localhost:5432/grandrp npm start`
   Windows PowerShell: `$env:DATABASE_URL="postgres://USER:PASSWORD@localhost:5432/grandrp"; npm start`
4. Open http://localhost:3000. Phones on the same Wi-Fi use http://YOUR-PC-IP:3000

For internet play, deploy to a Node.js host with PostgreSQL and use HTTPS.

## Included
3D city, walking/running/jumping, 12 shared cars, PC and touch controls, accounts, saved position,
global chat, day/night, graphics settings.

## Not built yet
Motorcycles, dealerships, houses and apartments, jobs and missions, police and emergency services,
bank and money, inventory, profiles, weather.

Movement is only speed-checked by the server; wall collisions are checked on the player's device.
