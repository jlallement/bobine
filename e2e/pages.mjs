/** Pages servies aux essais du navigateur intégré. */

/** Page d'essai du navigateur intégré, servie en local. */
export const TEST_PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Page d’essai</title>
<style>body{font:16px system-ui;margin:24px}button{padding:6px 14px}</style></head><body>
<h1>Bonjour</h1>
<label>Nom <input id="nom"></label>
<button onclick="document.getElementById('r').textContent = 'Bonjour, ' + document.getElementById('nom').value + ' !'">Valider</button>
<p id="r">En attente</p>
<p><a href="/deux">Page deux</a></p>
<div style="height:1500px"></div><p>Bas de page</p>
</body></html>`

/** Page à déboguer : une erreur en console, un appel d'API en échec (fiche 031). */
export const DEBUG_PAGE = `<!doctype html><meta name="viewport" content="width=device-width"><title>Débogage</title>
<ul><li>un</li><li>deux</li><li>trois</li></ul>
<script>console.error('Erreur volontaire'); fetch('/api').then((r) => r.text())</script>`

/**
 * Page longue du navigateur intégré (fiche 129) : bouton `#cible` qui compte les clics, contenu
 * de 3 000 px à faire défiler, compteur de chargements (⌘R) dans `sessionStorage`.
 */
export const VIEW_PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>Page longue</title>
<style>body{font:16px system-ui;margin:0;color:#223}h1{margin:16px 24px}p{margin:12px 24px}
#cible{position:absolute;left:40px;top:120px;width:160px;height:48px;font:inherit}
.bande{height:3000px;background:linear-gradient(#fff,#bcd 50%,#579)}</style></head><body>
<h1>Page longue</h1><button id="cible" onclick="window.clics = (window.clics || 0) + 1">Cible</button>
<div class="bande"><p style="padding-top:120px">Le texte suit la largeur de la colonne : il passe à la ligne quand le panneau rétrécit, et s’étale quand il s’agrandit.</p></div>
<p id="bas">Bas de page</p>
<script>sessionStorage.n = String(Number(sessionStorage.n || 0) + 1)</script></body></html>`

/**
 * Site de démonstration fictif des planches de la fiche 295 (« Potager du lundi »), servi en local :
 * menu replié sous 700 px, thème sombre par `prefers-color-scheme`, cartes en grille, bouton
 * `#cible` qui compte les clics (scénario `navigateur-mobile`), assez long pour défiler.
 */
export const DEVICE_PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>Potager du lundi</title>
<style>
:root{--bg:#fbfaf6;--card:#fff;--text:#24302a;--muted:#5d6b63;--line:#e4e7df;--green:#2f7a4f;--soft:#e3f1e7;--sun:#f2c14e}
@media (prefers-color-scheme: dark){:root{--bg:#17201b;--card:#1f2a24;--text:#e8efe9;--muted:#a5b5ab;--line:#2e3b33;--green:#6cc08f;--soft:#23382b;--sun:#e0b24a}}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.45 -apple-system,system-ui,sans-serif}
header{display:flex;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid var(--line);background:var(--card)}
.logo{font-weight:700;font-size:16px;display:flex;gap:8px;align-items:center}.logo i{width:22px;height:22px;border-radius:50% 50% 50% 4px;background:var(--green);display:inline-block}
nav{display:none;gap:20px;margin-left:auto;color:var(--muted);font-size:14px}.burger{margin-left:auto;font-size:22px}
@media (min-width:700px){nav{display:flex}.burger{display:none}}
main{padding:24px 18px}.tag{display:inline-block;background:var(--soft);color:var(--green);border-radius:99px;padding:2px 10px;font-size:13px}
h1{font-size:30px;line-height:1.15;margin:12px 0}p{color:var(--muted)}
#cible{background:var(--green);color:#fff;border:0;border-radius:99px;padding:12px 22px;font:inherit;font-weight:600}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px;margin-top:24px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 18px}.card b{display:block}.card span{color:var(--green);font-weight:600}
.long{height:1600px}
</style></head><body>
<header><span class="logo"><i></i>Potager du lundi</span><nav><span>Paniers</span><span>Producteurs</span><span>Livraison</span></nav><span class="burger">☰</span></header>
<main><span class="tag">Saison d’automne</span><h1>Des légumes de saison, livrés chaque lundi</h1>
<p>Un panier composé avec six fermes à moins de 40 km. Sans engagement, on saute une semaine en un clic.</p>
<button id="cible" onclick="window.clics = (window.clics || 0) + 1">Choisir mon panier</button>
<div class="cards"><div class="card"><b>Petit panier</b><p>Pour une à deux personnes : 4 à 5 légumes.</p><span>12 € / semaine</span></div>
<div class="card"><b>Panier famille</b><p>Pour quatre : 7 à 8 légumes et des herbes.</p><span>22 € / semaine</span></div>
<div class="card"><b>Fruits en plus</b><p>Pommes, poires, raisin selon la saison.</p><span>9 € / semaine</span></div></div>
<div class="long"></div><p id="bas">Bas de page</p></main>
<script>sessionStorage.n = String(Number(sessionStorage.n || 0) + 1)</script></body></html>`
