# minicubase

Séquenceur musical simple et professionnel (PWA).

## Fonctionnalités

- 8 pistes × 16 pas
- Instruments synthétisés (Web Audio API) : Kick, Snare, Hi-hat, Clap, Bass, Lead, Pad, Perc
- Contrôle tempo (40–240 BPM)
- Mute / Solo par piste
- 4 patterns (A B C D) sauvegardés en localStorage
- **Import / Export MIDI** (fichiers .mid compatibles DAW)
- Drag & drop de fichiers MIDI supporté
- Lecture / Pause (Espace) / Stop
- Installable hors-ligne (Progressive Web App)

## Utilisation

Ouvrir `index.html` dans un navigateur moderne (Chrome, Firefox, Edge, Safari).

Pour une expérience PWA complète, servir les fichiers via un serveur HTTP local :

```bash
npx serve .
# ou
python3 -m http.server 8080
```

Puis ouvrir http://localhost:8080 et éventuellement installer l’application.

## Raccourcis

- **Espace** : Play / Pause
- **S** : Stop

## Structure

```
minicubase/
├── index.html
├── styles.css
├── app.js
├── manifest.json
├── sw.js
├── icon.svg
├── icon-192.png
├── icon-512.png
└── README.md
```

Style : sombre, sobre, professionnel.
