# Logo société pour les documents PDF

## Fichier actuellement utilisé

`logo.svg` — logo TUI (sourire + typogramme), format vectoriel, rouge de marque `#d40e14`.

Source : [File:TUI Logo 2016.svg — Wikimedia Commons](https://commons.wikimedia.org/wiki/File:TUI_Logo_2016.svg)

> Le vectoriel étant composé de formes géométriques simples, il est libre de
> contrainte de droit d'auteur. La marque TUI reste en revanche une marque
> déposée : cet usage est strictement interne au service IT.
>
> Si vous disposez du fichier officiel issu de la charte graphique
> (`brand.tui.fr`), remplacez simplement `logo.svg` par celui-ci : c'est la
> version de référence à privilégier.

## Remplacer le logo

Déposez le fichier sous l'un de ces noms. Le **premier trouvé** dans cet ordre
est utilisé :

```
logo.png    (fond transparent)
logo.svg    ← actuellement présent
logo.jpg
logo.jpeg
logo.webp
```

Attention : déposer un `logo.png` prend automatiquement le pas sur `logo.svg`.

## Fonctionnement

Le fichier est lu par `../templates/brand-assets.ts`, converti en data URI
base64, puis inliné dans le HTML avant le rendu Puppeteer. Cette étape est
nécessaire car Chromium headless ne charge pas de façon fiable une image
référencée par chemin local (`file://`).

Le logo est affiché sur environ 42 mm de large en haut de chaque document, le
ratio étant préservé automatiquement.

## Recommandations

- privilégier le SVG (net à toute taille) ou un PNG d'au moins 600 px de large ;
- fond transparent ;
- éviter les marges blanches intégrées à l'image : l'espacement est géré en CSS.

## Points d'attention

- **Redémarrage requis** après ajout ou remplacement : le logo est mémoïsé une
  seule fois par process (`getCompanyLogoDataUrl`). La copie vers `dist/` est en
  revanche automatique en développement (`watchAssets` dans `nest-cli.json`).
- **Logo absent = pas de panne** : la génération continue de fonctionner, l'en-tête
  affiche alors la raison sociale en typographie à la place de l'image.
