# Highway Rush 3D

Offline 3D highway racer with up to 4-player room-code multiplayer (WebRTC). Three.js + Vite.

## Run
    npm install
    npm run dev

## Deploy to GitHub Pages
1. Create a repo and push this folder to `main`.
2. Repo Settings > Pages > Source: **GitHub Actions**.
3. Each push builds and publishes automatically.

## Multiplayer
Host taps "Host a room", shares the 4-letter code, friends tap Join, host taps Start.
Uses PeerJS' free public signalling server. For production, run your own PeerServer and a TURN server.

## Android + rewarded ads
    npm i @capacitor/core @capacitor/cli @capacitor/android @capacitor-community/admob
    npx cap init highwayrush com.yourname.highwayrush --web-dir dist
    npm run build && npx cap add android && npx cap sync && npx cap open android
Then replace `showRewardedAd()` in `src/main.js` with an AdMob rewarded ad call.

## Realism
Cars are procedural. For photoreal cars, add licensed/original `.glb` models and load them with `GLTFLoader` in `makeCar()`.
Use original car designs, not real brands (Porsche, Ferrari logos), or Google Play may reject the app.

## Visuals
`src/assets.js` holds the procedural art: bevelled car bodies (sport, sedan, SUV, bus, truck), asphalt colour/normal/roughness maps, guard rails, terrain, and the city scene. Pick "Desert" or "City" in the menu.

## Models
Cars come from Kenney's Car Kit and the factory scene from Kenney's City Kit Industrial (both CC0, see `public/models/LICENSE-*.txt`). Files are in `public/models/` and `public/models/ind/`; the car variants are listed in `src/models.js`.
If a file is missing, the built-in procedural art is used. Cars facing backwards? Open the game with `?flip=1`.
Scenes: Desert, City, Industrial (menu button).
