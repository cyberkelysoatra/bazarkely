# 📖 FONCTIONNEMENT ATTENDU DES MODULES — BazarKELY
## Source de Vérité Permanente — À consulter AVANT tout développement

**Version:** 1.0  
**Créé:** 2026-02-17 (Session S53)  
**Auteur:** Joël (validé par questions/réponses interactives)  
**Règle:** Ce document PRIME sur tout autre document en cas de contradiction.  
**Mise à jour:** Obligatoire à chaque nouveau module ou modification de comportement.

---

## ⚠️ RÈGLE D'OR POUR CLAUDE

> Avant de coder quoi que ce soit lié au comportement utilisateur d'un module,
> consulter ce fichier. Si le comportement n'est pas décrit ici, DEMANDER à Joël
> avant de supposer. Ne JAMAIS inventer un comportement fonctionnel.

---

## 🗺️ CARTE DES MODULES ET LEURS RELATIONS

```
BazarKELY
├── 💰 Transactions personnelles (TransactionsPage)
│   └── 🔗 Partage famille → toggle partage
│       └── 💳 Demande remboursement dépense → bouton payeur
│           └── 📋 Visible dans FamilyReimbursementsPage
│
├── 👨‍👩‍👧 Espace Famille
│   ├── 📊 FamilyDashboardPage (hub navigation)
│   ├── 💳 FamilyReimbursementsPage (CENTRALE — agrège dépenses + prêts partagés)
│   └── 🏦 LoansPage (prêts formels + dettes informelles)
│       └── 🔗 Si marqué "partagé" → visible dans FamilyReimbursementsPage
│
└── 📈 Autres modules (Budgets, Goals, Construction POC...)
```

---

## MODULE 1 — REMBOURSEMENT DE DÉPENSES PARTAGÉES

### 📍 Pages concernées
- `TransactionsPage` — déclenchement de la demande
- `FamilyReimbursementsPage` — suivi et gestion des demandes

### 🎯 Objectif
Quand Joël paie une dépense pour plusieurs membres de la famille, il peut demander à être remboursé par les autres.

### 👤 Qui peut déclencher une demande de remboursement ?
**UNIQUEMENT le payeur (paid_by)** de la transaction.

- ✅ Joël a payé → Joël peut cliquer le bouton remboursement
- ❌ Ivana n'a pas payé → elle ne voit PAS le bouton remboursement sur cette transaction
- Le bouton est **visible ET cliquable seulement par le payeur**

### 🔄 Flux complet étape par étape

```
ÉTAPE 1 — Partage de la dépense
Joël crée une dépense (ex: 180 000 Ar courses)
→ Il active le toggle "Partager avec la famille"
→ Il sélectionne les membres : Ivana, Maman
→ La transaction apparaît dans le dashboard famille

ÉTAPE 2 — Demande de remboursement (par le payeur)
Joël voit l'icône remboursement sur la transaction dans TransactionsPage
→ Il clique l'icône (seul lui peut le faire)
→ Un MODAL s'ouvre

ÉTAPE 3 — Modal de remboursement
Le modal affiche :
  - La liste des membres avec qui la transaction est partagée (Ivana + Maman)
  - Pour chaque membre : un montant PRÉ-REMPLI (calculé depuis split_details ou montant/nb membres)
  - Le montant est ÉDITABLE : Joël peut modifier le montant pour chaque membre
  - Des cases à cocher pour sélectionner qui inclure dans la demande
  - Joël peut choisir de demander à Ivana seulement, ou Maman seulement, ou les deux

ÉTAPE 4 — Confirmation
Joël confirme → Des demandes sont créées (1 par membre sélectionné)
→ Statut "pending" dans la table reimbursement_requests

ÉTAPE 5 — Notification / Visibilité pour les débiteurs
Ivana et Maman voient la demande dans :
  - TransactionsPage (icône/badge sur la transaction concernée)
  - FamilyReimbursementsPage (liste centralisée de toutes les demandes)

ÉTAPE 6 — Réponse du débiteur
Ivana peut :
  - ✅ Accepter → la dette est enregistrée dans le suivi
  - ❌ Refuser → avec raison optionnelle
  - Le statut passe à 'accepted' ou 'declined'

ÉTAPE 7 — Suivi de la dette
Si acceptée → la dette apparaît dans le suivi "qui doit quoi à qui"
Ivana peut enregistrer le paiement quand elle rembourse Joël
```

### 🗄️ Table Supabase utilisée
**`reimbursement_requests`** — table principale du système

| Colonne | Description |
|---------|-------------|
| `shared_transaction_id` | FK vers family_shared_transactions.id |
| `from_member_id` | Membre qui DOIT rembourser (débiteur) |
| `to_member_id` | Membre qui REÇOIT le remboursement (créancier = payeur) |
| `amount` | Montant demandé |
| `currency` | MGA ou EUR |
| `status` | pending / accepted / declined / settled |
| `note` | Note optionnelle |

> ⚠️ NE PAS utiliser `family_reimbursement_requests` — cette table est obsolète/orpheline.
> La table active est `reimbursement_requests` avec le schéma ci-dessus.

### ❌ Ce qui N'est PAS le comportement attendu
- ❌ Ivana ne peut PAS déclencher une demande de remboursement pour une dépense payée par Joël
- ❌ Le bouton remboursement ne doit PAS être visible pour les non-payeurs
- ❌ On ne crée PAS automatiquement des demandes pour TOUS les membres — Joël choisit
- ❌ Un membre non partagé sur la transaction ne peut PAS être ajouté dans le modal (uniquement les membres avec qui la transaction est partagée)

---

## MODULE 2 — FAMILY REIMBURSEMENTS PAGE (Vue Centrale)

### 📍 Page concernée
- `FamilyReimbursementsPage`

### 🎯 Objectif
Page centrale qui **agrège TOUTES les demandes de remboursement** du groupe familial, quelle que soit leur origine :
1. Demandes issues de dépenses partagées (Module 1)
2. Prêts/dettes marqués comme "partagés avec la famille" (Module 3)

### 👤 Qui voit quoi ?
- Chaque membre voit :
  - Les demandes **où il est débiteur** (il doit rembourser)
  - Les demandes **où il est créancier** (on lui doit)
- Les demandes des autres membres entre eux : **non visibles** (privé)

### ⚙️ Système de paiement FIFO
- Quand un membre a plusieurs dettes envers la même personne :
  - Le paiement couvre les dettes les plus anciennes en premier (FIFO)
  - Paiements partiels supportés
  - Surplus crédité comme avance sur dettes futures

---

## MODULE 3 — PRÊTS FAMILIAUX ET DETTES (LoansPage)

### 📍 Page concernée
- `LoansPage` (`/family/loans`)

### 🎯 Objectif
Gérer les prêts d'argent et dettes informelles entre membres de la famille.

**IMPORTANT : LoansPage couvre 2 types :**

#### Type A — Prêts formels (avec intérêts)
- Montant principal + taux d'intérêt + échéancier
- Moteur financier : intérêts d'abord, puis capital
- Capitalisation automatique des intérêts en retard
- Statuts : pending → active → late → closed
- Exemple : "Je prête 500 000 Ar à mon cousin à 2% par mois sur 6 mois"

#### Type B — Dettes informelles (sans intérêts)
- Montant simple entre 2 membres
- Pas d'échéancier ni de taux
- Exemple : "Je dois 50 000 Ar à Ivana"

### 🔗 Lien avec FamilyReimbursementsPage
Un prêt ou une dette **n'apparaît PAS automatiquement** dans FamilyReimbursementsPage.

**Le flux est :**
```
Joël crée un prêt dans LoansPage
→ Joël peut marquer ce prêt comme "Partager avec la famille"
→ SEULEMENT SI marqué partagé → apparaît dans FamilyReimbursementsPage
→ Les membres du groupe voient la dette dans la vue centrale
```

Si non partagé → le prêt reste privé dans LoansPage uniquement.

### 👤 Les 2 rôles dans LoansPage
- **Prêteur (Je prête)** : crée le prêt, suit les remboursements reçus
- **Emprunteur (J'emprunte)** : voit les prêts reçus, enregistre ses paiements

### ❌ Ce qui N'est PAS le comportement attendu
- ❌ Les prêts ne créent PAS automatiquement des demandes dans FamilyReimbursementsPage
- ❌ LoansPage n'est PAS un remplacement de FamilyReimbursementsPage
- ❌ Un prêt non marqué "partagé" n'est PAS visible par les autres membres

---

## MODULE 4 — PARTAGE DE TRANSACTIONS (Toggle Famille)

### 📍 Pages concernées
- `TransactionsPage` (toggle au niveau de chaque transaction)
- `AddTransactionPage` (section partage lors de la création)

### 🎯 Objectif
Rendre une transaction personnelle visible par les membres du groupe familial.

### 🔄 Flux
```
Joël crée/voit une transaction
→ Il active le toggle "Partager avec la famille"
→ Il sélectionne les membres concernés (peut être tous ou certains)
→ Il définit optionnellement le type de split (égal, personnalisé)
→ La transaction apparaît dans FamilyDashboardPage pour les membres sélectionnés
→ L'icône remboursement devient disponible pour Joël (payeur uniquement)
```

### ⚠️ Règle importante
Partager ≠ Demander remboursement. Ce sont 2 actions distinctes :
1. **Partager** = rendre visible dans la famille
2. **Demander remboursement** = créer une demande financière formelle

---

## 📋 TABLEAU RÉCAPITULATIF — QUI FAIT QUOI

| Action | Qui peut le faire | Où |
|--------|-------------------|-----|
| Partager une transaction | Tout membre (pour ses propres transactions) | TransactionsPage |
| Demander remboursement d'une dépense | Uniquement le payeur (paid_by) | TransactionsPage |
| Accepter/Refuser une demande | Uniquement le débiteur (from_member_id) | TransactionsPage + FamilyReimbursementsPage |
| Enregistrer un paiement de remboursement | Le débiteur | FamilyReimbursementsPage |
| Créer un prêt formel | Tout membre | LoansPage |
| Créer une dette informelle | Tout membre | LoansPage |
| Marquer un prêt comme "partagé famille" | Le créateur du prêt | LoansPage |

---

## 🚨 ERREURS ARCHITECTURALES CONNUES (à corriger)

### Erreur 1 — Table orpheline family_reimbursement_requests
- **Problème :** La table `family_reimbursement_requests` existe en DB mais N'EST PAS utilisée par le code
- **Table active :** `reimbursement_requests` (schéma : shared_transaction_id, from_member_id, to_member_id)
- **Action :** Supprimer `family_reimbursement_requests` après vérification

### Erreur 2 — Bouton remboursement visible par non-payeurs (bug S53)
- **Problème :** Le bouton remboursement dans TransactionsPage n'était pas filtré selon paid_by
- **Comportement attendu :** Visible ET cliquable UNIQUEMENT par le payeur
- **Statut :** En cours de correction (S53)

---

## MODULE 5 — GESTION EAU (copropriété) — Phases 1 à 4 (complet)

### 📍 Pages concernées (préfixe `/gestion-eau`)
- `/gestion-eau/accueil` — **Page mission PUBLIQUE** (sans connexion) : présentation, installation PWA, « J'ai un code » / « Demander un accès » (Phase 2)
- `/gestion-eau` — **Tableau de bord** opérationnel (admin/releveur ; le client est redirigé vers son espace)
- `/gestion-eau/releves` — **Thème Relevés** : **2 onglets internes (v3.52.0)** — **Compteurs** (les débits : index eau/élec, recherche, période, cartes ; Électricité = saisie d'index kWh via **`?tab=elec`** ; Scan QR intégré à l'onglet) et **Source** (le crédit + le solde, **fusion des ex-onglets Bassin + Apports**) (releveur/admin). **Ordre vertical de l'onglet Source** : carte « Stock d'eau du bassin » (solde + écart) → carte « Bassin » (Saisir hauteur / Historique) → **l'eau qui rentre** : Apports (KPI cumulé, Ajouter un apport, liste) puis section repliable **Tests de débit** (débit pompes) → section admin « Relevés récents » (édition/suppression + Recalculer tous les bilans). Deep-links inchangés (le schéma `?tab=bassin&bt=niveau|debit|entree` et `?tab=apports` est re-routé vers l'onglet Source).
- `/gestion-eau/elec-couts` — **Coûts électricité du mois** : saisie mensuelle JIRAMA + gasoil + kWh produits → **prix du kWh** (admin) — *menu en haut à droite (icône Zap)*
- `/gestion-eau/suivi` — **Thème Suivi** : onglets **Anomalies/Bilans · Tendances** (Tendances **livré Phase 4**) (releveur/admin)
- `/gestion-eau/tendances` — **Tendances (pilotage)** : graphiques conso/niveau/NRW/top consommateurs/zone (Phase 4) (releveur/admin) — *menu en haut à droite*
- `/gestion-eau/alertes` — **Centre d'alertes** : génération + notifications + suivi lu/traité (Phase 4) (admin) — *menu en haut à droite*
- `/gestion-eau/rapports` — **Rapport mensuel PDF** + proposition fin de période (Phase 4) (admin) — *menu en haut à droite*
- `/gestion-eau/annonces` — **Annonces du domaine** (CRUD ; bandeau header) (Phase 4) (admin) — *menu en haut à droite*
- `/gestion-eau/audit` — **Journal d'audit** (actions clés + journal des scans) (Phase 4) (admin) — *menu en haut à droite*
- `/gestion-eau/compteurs` — **Thème Compteurs** : onglets **Liste (CRUD + QR + géoloc lat/lng) · Carte** (Carte **livrée Phase 3**) (admin)
- `/gestion-eau/scan` — **Résolveur de scan QR PUBLIC** : applique la matrice de rôle (compteur → saisie directe ; client → fiche/son espace) + **journalise** le scan (Phase 3)
- `/gestion-eau/facturation` — **Thème Facturation** : onglets **Factures · Rapports** (admin) — Phase 2
- `/gestion-eau/client` + `/gestion-eau/client/factures` + `/gestion-eau/client/qr` — **Espace propriétaire** : onglets **Ma conso · Mes factures · Mon QR** (Mon QR **livré Phase 3**) (client/admin)
- `/gestion-eau/config` — **Configuration** (admin) — *menu en haut à droite*
- `/gestion-eau/utilisateurs` — **Rôles + comptes propriétaires (code d'enrôlement)** (admin) — *menu en haut à droite*
- `/gestion-eau/demandes` — **Demandes d'accès à valider/refuser** (admin) — *menu en haut à droite*
- Anciennes routes `saisie-bassin` / `saisie-compteur` / `anomalies` → **redirigent** vers `/releves` / `/suivi` (compatibilité).

### 🧭 Header & navigation (correctif UI v3.19.0)
- **UN SEUL header**, le **header partagé** (`components/Layout/Header.tsx`), conditionné par module via `isEauModule`.
  En mode eau : **branding AHUVI** (palette `ahuvi` vert forêt `#364E30` / olive `#4C6D40` + accent or `#9D9B4B`,
  titres **Playfair Display**, texte **Poppins**), titre **« AHUVI Eau »** + slogan **« Distribution & suivi d'eau — Nosy Be »**.
  Le violet BazarKELY et le header Construction restent **inchangés**.
- **Navigation principale = BottomNav (mobile) + nav desktop du header**, avec des **boutons THÉMATIQUES ≤ 6, filtrés par rôle**
  (`GESTION_EAU_NAV_ITEMS` dans `constants/`) : **Admin (5)** Tableau de bord · Relevés · Suivi · Compteurs · Facturation —
  **Releveur (3)** Tableau de bord · Relevés · Suivi — **Propriétaire (2)** Ma conso · Mes factures.
  Chaque bouton-thème **regroupe ses sous-écrans** via des **onglets internes** (composant `EauTabs`).
- **Écrans secondaires** (pilotage **Tendances · Alertes · Rapports · Annonces · Audit** *(Phase 4, activés)* + paramétrage **Configuration · Utilisateurs & rôles · Demandes d'accès**)
  → **menu en haut à droite** (`header/HeaderEauActions.tsx`), filtré par rôle, avec **badges** (alertes non lues + file `_dirty` « N en attente de sync »). La nav interne historique (`EauNav`) **n'est plus la barre principale**.
- **Bandeau d'annonces** (`header/HeaderEauAnnonces.tsx`) : en mode eau, les **annonces actives** (`eau_annonces`, fenêtre date + actif) **défilent** dans le header (rotation 6 s) et sont **fermables** (mémorisé en session).

### 📷 QR, scan & terrain (Phase 3, v3.20.0)
- **QR compteur (multi-emplacements)** : un compteur peut porter **plusieurs QR** (`eau_qr_compteur`), chacun avec un **libellé d'emplacement**
  (ex. « Entrée villa », « Regard ») et un **code unique**. Le QR encode `…/gestion-eau/scan?t=c&k=<code>`. Géré par l'admin depuis
  le bouton **« QR »** de chaque compteur (onglet Liste) : génération, **export JPEG** par QR, **page d'étiquettes imprimable**, suppression.
- **QR client** : un par compte (`eau_comptes_client.code_qr`), encode `…/scan?t=cl&k=<code>`, affiché et **téléchargeable JPEG** dans
  l'onglet **« Mon QR »** de l'espace client.
- **Résolveur de scan `/gestion-eau/scan` (public)** : lit `t`/`k`, applique la **matrice de rôle** et **journalise** dans `eau_scans` :
  Releveur/Admin + QR compteur → **saisie d'index directe** du bon compteur ; Releveur/Admin + QR client → **fiche conso** du client ;
  Client + **son** QR → son espace ; Client + **autre** QR (ou QR compteur) → **« Ce QR ne vous est pas destiné »** ;
  non connecté / sans rôle → **page mission**. **Scanner caméra** intégré (`html5-qrcode`) en onglet **Scan** + bouton sur la saisie compteur.
- **Journal des scans** *(admin)* : visible dans le gestionnaire QR de chaque compteur — **emplacement** + **qui** (rôle) + **horodatage**.
- **Mode tournée** (onglet **Tournée**) : compteurs **ordonnés** (zone/ordre), **progression X/N** des relevés du jour, **reprise** au 1ᵉʳ non relevé ;
  sélectionner un compteur ouvre **directement** sa saisie d'index.
- **Carte hors-ligne** (onglet **Carte**) : **Leaflet + OSM**, **géoloc lat/lng** éditable en fiche compteur, bouton **« Télécharger la carte de la zone »**
  qui pré-télécharge les tuiles de la **zone configurée** (`eau_config.map_centre_lat/lng`, `map_rayon_km`, `map_zoom_min/max`) dans un **cache
  IndexedDB dédié** (`GestionEauTilesDB`, **hors sync**, plafond **1500 tuiles** — politique OSM) ; auto au 1ᵉʳ lancement en ligne ; **repli sur la
  liste** des compteurs si une tuile manque hors-ligne. Champs **« Zone carte »** ajoutés en Configuration.
- **Sync au retour en ligne** : un déclencheur (écoute `useAppStore.isOnline`) **vide la file `_dirty`** (relevés, compteurs, QR, scans créés
  hors-ligne) via **upsert idempotent (id client)** → aucun doublon.

### 📊 Pilotage & finitions (Phase 4, v3.21.0)
- **Tendances** (`/gestion-eau/tendances`, releveur/admin) : graphiques **recharts** — **conso métrée/jour** (aire), **niveau du bassin** (ligne),
  **NRW par semaine** (barres), **top consommateurs** et **conso par zone** (barres horizontales). Le **tableau de bord** porte un **mini-graphe**
  conso 30 j (lien vers Tendances) ; l'**espace client** affiche l'**historique de consommation** (12 derniers relevés). Charte verte AHUVI.
- **Consommation estimée par le débit** (v3.43.2) : tant qu'**aucun relevé de compteur** n'existe, la conso métrée est vide → on affiche une **conso ESTIMÉE**
  déduite du **débit des pompes**, calculée **à la volée** via `computeBilan` (formule unique, non modifiée) : `consoReseauM3 = apport − Δstock`, avec
  `apport = débit × Δt` quand aucune entrée manuelle, **bornée ≥ 0**. Sur **Tendances**, la courbe devient « **Consommation estimée par jour** » avec un
  **badge « estimée (débit) »** + **aide repliable** (fuites/évaporation négligées, moins fiable au niveau max) ; sans test de débit → état vide
  « enregistrez un test de débit ». Sur le **tableau de bord**, le chiffre du jour porte la mention « estimée (débit) ». **Bascule AUTOMATIQUE** : dès qu'**un
  seul relevé de compteur** existe, tout repasse sur la conso **réellement mesurée** (titre « métrée », sans mention). Rien n'est enregistré (recalcul à l'affichage).
- **Conso du jour jamais 0 par absence de relevé** (v3.44.1) : une **absence de relevé n'est PAS une conso nulle**. Tant qu'il n'y a **pas de compteurs**,
  la conso estimée est désormais **nette des pertes réseau** (`PERTE_RESEAU_DEFAUT_PCT = 30 %`, évaporation + fuites : `consoReseau − 0,30×apport`).
  Si **aucun relevé n'est tombé aujourd'hui** (`n=0`), le tableau de bord ne montre plus 0 mais une **projection** (`utils/projection.ts`, pur) en cascade :
  **tendance des 3 derniers jours** → **conso moyenne de la période** → **débit borné** (`débit × 24 × 0,5 × (1−pertes)`, **jamais** `débit×24`), **proratisée**
  sur la fraction du jour écoulée (le chiffre monte au fil des heures). Une **mention** sous le chiffre précise l'origine (`consoJourSource` : estimée tendance/moyenne/débit).
  Sur **Tendances**, la courbe estimée est **prolongée jusqu'à aujourd'hui** par une **aire en pointillés** « projection (relevés en attente) » (légende dédiée).
  **Carve-out 0 légitime** : si des **compteurs existent et indiquent réellement 0**, le 0 est **conservé** (« mesurée (compteurs à 0) ») — on ne projette **jamais**
  par-dessus une mesure compteur. Bascule automatique sur le métré (sans pertes) dès le 1ᵉʳ relevé de compteur. `CONSO RÉSEAU (PÉRIODE)` et le NRW restent **bruts** (inchangés).
- **Conso estimée corrigée des coupures de pompe** (v3.45.2) : `apport = débit × Δt` suppose la **pompe en marche continue**, or elle est **intermittente** → sur tout
  intervalle où le **bassin ne monte pas**, `débit×Δt` **surestime** l'apport (donc la conso). Constaté en prod : série 50–138 m³/j et tendance ~81,5 m³/j alors que le réel
  ≈ 18,8 m³/j. **Source unique** `utils/consoEstimee.ts` (`calculerConsoEstimee`, pur) : la conso n'est **directement observable** que sur les intervalles de **VIDAGE**
  (le niveau baisse, pompe à l'arrêt → conso = `−Δstock`, sans hypothèse de pompe) ; les intervalles **MONTANTS/PLATS** (conso masquée par le remplissage) sont **estimés**
  par `consoBase × Δt` ; une **entrée manuelle** = bilan direct `max(0, entrée − Δstock)`. `consoBase` (m³/h) = **moyenne du rythme de conso des vidages** (anti-circularité) ;
  replis `estimerAutonomie.consoMoyenneHeureM3` → `débit × FRACTION_POMPE (0,5)` → 0. Net de pertes = `× (1 − 0,30)`. `eauTendanceService` (série) et `eauBilanService`
  (conso du jour) **rebranchés** sur ce helper, **bucket par jour LOCAL** (`bucketByLocalDay`). La projection anti-zéro hérite d'une base réaliste (live : `consoBase` 1,66 m³/h,
  série ~11–40 m³/j). **À ce stade (v3.45.2)** `computeBilan`, les bilans persistés, le **NRW** et « CONSO RÉSEAU (PÉRIODE) » restaient bruts (mass-balance débit×Δt).
- **Moteur des bilans aligné sur la pompe intermittente** (v3.46.1) : décision JOEL (facturation = compteurs uniquement, donc aucun impact montants). Dans `computeBilan`,
  la branche **apport par débit** devient `apport = débit × Δt × FRACTION_POMPE` (0,5) — la pompe se coupe au flotteur, pas de marche continue. `FRACTION_POMPE` est désormais la
  constante **CANONIQUE de `utils/bilan.ts`** (ré-exportée par `utils/projection.ts`). N'impacte **pas** l'override ni les entrées manuelles. Effet : **bilans persistés**,
  « **CONSO RÉSEAU (PÉRIODE)** », **pertes/NRW** et **anomalies** deviennent réalistes (≈ ÷2) ; les fausses anomalies (apport gonflé → stock attendu trop haut) disparaissent.
  ⚠️ Les bilans **déjà enregistrés** gardent leurs valeurs jusqu'à **« Recalculer tous les bilans »** (admin, onglet Niveau) ; les nouveaux relevés sont corrects d'emblée.
  Indépendant de `consoEstimee.ts` (affichage estimé) → **pas de double comptage**.
- **Centre d'alertes** (`/gestion-eau/alertes`, admin) : **génération idempotente** d'`eau_alertes` —
  `anomalie` (bilan non traité), `compteur_non_releve` (> `jours_sans_releve_alerte`), `bassin_critique` (< `bassin_seuil_critique_pct`),
  `fuite` suspectée (NRW ≥ 25 % + pertes > 0). Déduplication par `type`+`ref_id` non traité (rejouable sans empiler).
  **Notifications sur l'appareil** via le **`notificationService` partagé** (type `eau_alert`) ; **marquage lu / traité** ; bouton **« Activer »** la permission.
- **Rapport mensuel** (`/gestion-eau/rapports`, admin) : synthèse (entrées, conso, **pertes/NRW**, anomalies, factures + impayé) → **PDF** (jsPDF, charte verte) ;
  **proposition automatique en fin de période** (derniers/premiers jours du mois → mois ciblé, mémorisée en localStorage).
- **Annonces du domaine** (`/gestion-eau/annonces`, admin) : **CRUD** (`eau_annonces` : titre, texte, type `promo|evenement|communaute`,
  fenêtre `date_debut/date_fin`, `actif`). Les annonces **actives** défilent dans le **bandeau du header** (mode eau), fermable.
- **Journal d'audit** (`/gestion-eau/audit`, admin) : **actions clés journalisées** (`eau_audit` : qui/quoi/quand — config modifiée, factures générées,
  annonces CRUD) **+ journal des scans QR** (Phase 3), filtre texte, 2 onglets. `logAudit` est best-effort (n'interrompt jamais l'action métier).
- **Reprises Phase 3** : **photo de relevé** compteur (capture caméra + **compression JPEG locale**, stockée en data URL via la file `_dirty`) ;
  bouton **« Purger le cache carte »** en Configuration (`clearTiles`/`countTiles`) ; **badge « N en attente de sync »** (`countDirty`) dans le menu header.
- **Charte AHUVI** : palette/typo déjà en place (v3.19.0), **étendue** (tokens `ahuvi.gold-light` `#C3C067`, `ahuvi.teal` `#10939F`).
  Tous les écrans Phase 4 sont stylés AHUVI ; **aucun autre module n'est affecté** (modifications de fichiers partagés strictement additives et conditionnées à `isEauModule`).

### 🌊 Modèle bassin, débit des pompes & conso réseau (Évolution « bassin/débit », v3.22.0)
- **Modèle physique flotteur / trop-plein.** La **Configuration** saisit **Longueur `L`**, **Largeur `l`**,
  **Hauteur flotteur `Hf`** (arrêt des pompes — **plafond opérationnel**, référence du % de remplissage) et
  **Hauteur trop-plein `Htp`** (sécurité, atteinte seulement si flotteurs défaillants) + **écart débit max (%)**.
  **Déductions centralisées** (service unique `eauBassinService`, logique pure `utils/bassin.ts`) affichées en lecture seule :
  `S = L×l` (surface), **volume utile** `= S×Hf` (100 % de remplissage), **volume sécurité** `= S×Htp`, **m³/cm** `= S×0,01`,
  `Stock(niveau) = S × niveau_cm/100`. *Ex. 14×7×2,50 → 98 m², 245 m³, 0,98 m³/cm ; trop-plein 2,90 → 284,2 m³.*
- **Tests de débit des pompes « vanne fermée »** (`/gestion-eau/releves` → onglet **Source** → section **Tests de débit**, releveur/admin) :
  on saisit **niveau début/fin (cm) + durée (min)** → **Q_in (m³/h)** `= S × (Δniveau/100) ÷ (durée/60)` (aperçu avant validation).
  **Historique** des tests + **débit courant** (le plus récent) **mis en évidence** ; **écart %** vs le test précédent ;
  **alerte « débit instable »** si écart > seuil (déf. **15 %**). Nouvelle table **`eau_debit_tests`** (offline-first, sync idempotente).
- **Conso réseau & pertes réelles** (recalculées dans `computeBilan`, additif/rétrocompatible) sur l'intervalle entre deux relevés :
  **Apport** `= Q_in × Δt` *(ou volume manuel saisi en mode « Entrée » → override de l'intervalle)* ;
  **Conso réseau** `= Apport − Δstock` (ce qui est sorti vers le réseau) ; **Pertes** `= Conso réseau − Σ compteurs` ;
  **NRW %** `= Pertes / Conso réseau × 100`. **Bilans enrichis** (`apport_m3`, `conso_reseau_m3`, `pertes_m3`, `debit_m3h_utilise`).
  L'**anomalie** d'un bilan = écart de stock (héritage) **OU** pertes/NRW réseau au-delà des seuils `seuil_m3`/`seuil_pct`.
- **Édition / suppression d'un relevé de niveau (admin, v3.41.0)** (`/gestion-eau/releves` → onglet **Source** →
  section dépliable **« Relevés récents (admin) »**, visible **admin uniquement**) : liste des 30 derniers relevés (date/hauteur/volume).
  **Modifier** (hauteur et/ou date-heure → `updateReleveBassin`, volume recalculé via la config) ou **supprimer** (`deleteReleveBassin`)
  un relevé **recalcule automatiquement les bilans « voisins »**. Comme un bilan compare **deux relevés consécutifs** (précédent → courant),
  seuls **≤ 3 bilans** changent (celui du relevé édité et celui du relevé suivant) ; les autres bilans **conservent leur statut `traitee`/`commentaire`**.
  Bouton **« Recalculer tous les bilans »** (`recomputeAllBilans`) : reconstruit toute la chaîne depuis le plus ancien (idempotent — utile une
  fois pour les relevés importés). Actions **en ligne uniquement** (purge serveur des bilans → cohérence Dexie+Supabase ; boutons désactivés hors ligne).
  La **saisie rétro-datée** d'un nouveau relevé recalcule aussi le bilan du relevé suivant (pas de bilan périmé) ; saisie « en avant » inchangée.
- **Pilotage** (tableau de bord) : cartes **Débit courant** (m³/h), **Conso réseau** (période), **NRW** (modèle réseau),
  **Autonomie estimée** `= stock courant ÷ conso horaire moyenne` (+ date de vidage prévue). **% remplissage référencé au flotteur**.
- **Alertes ajoutées** (centre d'alertes + `notificationService` existants) : **`flotteur_defaillant`** (niveau mesuré **> flotteur** → risque
  de débordement) et **`debit_instable`** (test au-delà du seuil d'écart). Le check des types `eau_alertes` est élargi côté Supabase.
- **Rétrocompatibilité** : **sans test de débit**, l'apport **retombe automatiquement sur la saisie manuelle d'entrées** (aucune casse) ;
  la hauteur de référence retombe sur l'ancienne `bassin_hauteur_max_m` tant que le flotteur n'est pas saisi.
- **Date/heure de saisie OPTIONNELLE** (v3.30.1, onglets **Niveau** et **Entrée**) : un champ `<input type="datetime-local">`
  facultatif (icône `CalendarClock`, sous la Note) permet d'**horodater un relevé/une entrée à une date passée** au lieu de l'instant présent.
  **Vide** → comportement inchangé (le service applique `nowIso()`) ; **rempli** → `timestamp` ISO transmis à `addReleveBassin`/`addEntreeBassin`.
  **Garde douce** : une date **dans le futur** est refusée (toast « Date dans le futur impossible »). Champ réinitialisé après succès. Strictement additif (services/schéma inchangés).

### 🧾 Facturation (Phase 2, admin)
- Choix d'une période → pour chaque compteur actif : `indexDébut` = dernier relevé ≤ début,
  `indexFin` = dernier relevé ≤ fin, `conso = indexFin − indexDébut`, `montant = conso × tarifM3` (Ariary/MGA).
- **Facture numérotée** via la séquence `eau_config.numero_facture_seq` (`F-000001`, `F-000002`…),
  **statut payé/impayé** modifiable, **date d'échéance** (fin de période + 15 j par défaut), **relances** (`relance_count`).
- **Bloquée tant que la config n'est pas complète** (« Configurer d'abord ») — décision JOEL : **plus aucun seuil par défaut**.
- **Export PDF** par facture (en-tête copro + logo, période, conso, tarif, montant, statut) ; **export CSV global** (relevés + bilans + factures).
- Génération **idempotente** : un compteur déjà facturé sur la même période exacte est ignoré ; un compteur sans relevé exploitable n'est pas facturé.

### 🔀 Domaines Eau / Électricité (ELEC-CC-01, phase 0, v3.114.0)
Décision du propriétaire (31/10/2026) : l'électricité de **RTB Énergie** (centrale solaire du domaine) vit **dans** le module gestion-eau, mais dans un **domaine séparé**. **La facture d'eau et la facture d'électricité ne sont jamais sur le même document** : la facture combinée (v3.46.9) est abandonnée.
- **Rôles électricité** (colonnes booléennes de `eau_roles`, défaut `false`, écrites par l'admin seul : politiques `eau_roles_ins/upd/del` = `eau_is_admin()`) : `releveur_elec` (saisit les relevés d'électricité), `gestion_elec` (émet, valide, encaisse, relance les factures d'électricité), `lecture_elec` (consulte le tableau de bord électricité). La colonne `releveur` désigne désormais le **releveur d'eau**. Côté code : `EauRoles.releveurElec / gestionElec / lectureElec`.
- **Fonctions d'aide** (SECURITY DEFINER, `stable`, `search_path=public`, exécution réservée à `authenticated`) pour les RLS des phases suivantes : `eau_is_releveur_elec()`, `eau_has_gestion_elec()` (admin ou gestion_elec), `eau_has_lecture_elec()` (admin, promoteur, gestion_elec ou lecture_elec). Migration `supabase/migrations/20261101000000_eau_domaines_elec_roles.sql` (RLS forcée sur `eau_roles` et `eau_annonces`, droits `anon` retirés).
- **Chaque rôle porte un domaine** (`utils/domaines.ts`, fonction pure `domainesPourRoles(roles, clientDomaines)` testée) : eau = admin, promoteur, releveur (eau), client ayant un compteur d'eau ; électricité = admin, promoteur, releveurElec, gestionElec, lectureElec, client ayant un compteur d'électricité (aucun en phase 0, paramètre prévu pour la phase 1). Un releveur d'eau ne voit jamais l'électricité ; un rôle électricité ne voit jamais l'eau (écrans, menus, alertes, annonces, en-tête).
- **Domaine actif** dans `GestionEauContext` (`domaines`, `domaineActif`, `setDomaineActif`), mémorisé par utilisateur (`localStorage` `eau_domaine_<userId>`) ; un seul domaine = imposé. **Sélecteur Eau / Électricité** (`HeaderEauDomaineSwitch`, deux segments `Droplet` / `Zap`, `aria-pressed`, 44 px) sous le titre de l'en-tête, **seulement** pour qui a les deux domaines ; changer de domaine mène au tableau de bord du domaine. En domaine Électricité, l'en-tête passe en charte **RTB** (`rtb.green #3F5838`, `rtb.gold #D3A246`, titre « RTB Énergie »).
- **Navigation** : `GESTION_EAU_NAV_ITEMS[].domain` (`'eau' | 'elec'`) ; `filterEauNavByRoles(roles, items, domaine)` (6 boutons au plus par domaine) ; entrée `/gestion-eau/elec` « Électricité ». Menu en haut à droite filtré par domaine (Annonces et Utilisateurs & rôles dans les deux) ; « Coûts électricité » retiré des menus.
- **Garde de domaine** (`EauDomaineGate` dans `GestionEauRoutes`) : aucune redirection tant que session et rôles ne sont pas confirmés ; route eau pour une personne du seul domaine électricité → `/gestion-eau/elec` ; `/gestion-eau/elec` pour une personne du seul domaine eau → tableau de bord eau ; entrée `/gestion-eau` avec l'électricité mémorisée → électricité ; routes neutres : version, simulation, elec-couts, annonces, utilisateurs.
- **`/gestion-eau/elec`** = `EauElecHomePage` : tableau de bord d'attente (état vide qui annonce relevés, factures, paiements ; pour l'admin, nombre de personnes ayant un rôle électricité).
- **Annonces** : colonne `eau_annonces.domaine` (`'eau'` par défaut, contrainte `in ('eau','elec')`) ; l'admin choisit le domaine à la rédaction ; bandeau du header = annonces du domaine actif ; liste = domaines de la personne. Alertes eau (badge, compteur) seulement en domaine eau actif.
- **Simulation de rôle** : options « Releveur eau » (ex-« Releveur »), « Releveur électricité », « Gestion électricité », « Lecture électricité » ; la simulation applique les domaines comme pour un vrai compte.

### ⚡ RTB Énergie : socle et relevés d'électricité (ELEC-CC-02, phase 1, v3.115.0)
RTB Énergie (société distincte de la copropriété) vend l'électricité de la centrale solaire à des clients du domaine et hors du domaine (un hôtel). Cette phase pose réglages, clients, compteurs et relevés ; la **facture RTB** (calcul, numéro, PDF) est la phase 2 (rien n'est calculé ni numéroté ici).
- **Tables** (migration `supabase/migrations/20261101000100_elec_socle_releves.sql`, identifiant `text` client, `created_at`/`updated_at`, RLS active ET forcée, tout retiré à `anon`/`public`, `authenticated` : seulement le DML utile) :
  | Table | Lecture | Écriture |
  |---|---|---|
  | `eau_elec_reglages` (ligne unique `id='rtb'` : identité, règlement, désignation, `tarif_kwh` 895, `forfait_ht` 200 000, `tva_pct` 20, `echeance_jours` 15, `devise`, `numero_annee` 2026, `numero_prochain` 50, `mode_essai` vrai ; identité et banque vides, saisies par RTB) | `eau_has_lecture_elec()` | insertion/modification `eau_has_gestion_elec()`, aucune suppression |
  | `eau_elec_clients` (`code` unique, nom, raison sociale, adresse, NIF, STAT, e-mail, téléphone, `facture_groupee`, `hors_domaine`, `statut` actif/pause/arrete, `user_id`, notes) | `eau_has_lecture_elec()` (promoteur compris) + **le client lit SA seule fiche** (`user_id = auth.uid()`) | `eau_has_gestion_elec()` ; releveur électricité : aucun accès |
  | `eau_elec_compteurs` (`code` unique comparé tel quel : `L2` ≠ `L2V10`, `bien`, `client_id` restrict, `decimales` 0 à 3, `statut`, `remplace_compteur_id`, dates de mise en service et d'arrêt, `index_reprise` + date, `ordre` de tournée, note) | `eau_has_lecture_elec()` ou releveur électricité | `eau_has_gestion_elec()` |
  | `eau_elec_releves_compteur` (reprise : clé vers `eau_elec_compteurs` restrict, + `origine` terrain/carnet/photo_client, + `updated_at`, photo en data URL dans la ligne) | `eau_has_lecture_elec()` ou releveur électricité ; le **releveur d'eau n'y a plus accès** | insertion : gestion, ou releveur électricité à SON nom (`agent_id = auth.uid()`, horodatage au plus 12 h dans le futur) ; modification/suppression : gestion, ou releveur électricité sur SES relevés de moins de 48 h |
- **`eau_elec_couts`** (1 ligne de l'ancien prix variable) : gardée telle quelle pour l'historique, écran `/gestion-eau/elec-couts` admin hors menus, toujours synchronisée (la retirer casserait cet écran).
- **Invitations** : `eau_invitations.role_releveur_elec/role_gestion_elec/role_lecture_elec` ; `eau_claim_invitation()` et `eau_claim_invitation_by_token()` posent aussi ces rôles (fusion « ou », rien d'autre de changé). Formulaire d'invitation : famille « Électricité » ; message neutre (RTB Énergie, sans l'eau) quand seuls ces rôles sont cochés ; atterrissage releveur électricité = `/gestion-eau/elec/releves`. Validation d'une demande d'accès : les trois rôles électricité attribuables (écriture `eau_roles` par l'admin, sans fonction serveur). « Demandes d'accès » est au menu des deux domaines (route neutre).
- **Hors ligne** : Dexie `GestionEauDB` v9 (`eau_elec_reglages`, `eau_elec_clients`, `eau_elec_compteurs`) ; ordre de synchronisation clients → compteurs → relevés ; une saisie s'écrit tout de suite en local puis envoie ses parents en attente avant elle (`saveLocalApresParents`) ; marque « à envoyer » sur la carte tant qu'un relevé attend. Premier lancement en ligne de la 3.115.0 : état électricité local vidé puis retiré (clé `eau_elec_resync_3_115_0`, mémento §17).
- **Domaine du client** : une fiche client RTB **active** portant le `user_id` du compte donne le rôle client et le domaine électricité (`getClientDomaines`) ; un client RTB seul voit l'écran d'attente de `/gestion-eau/elec`, aucune donnée d'un autre client.
- **Navigation électricité** : Tableau de bord (`/gestion-eau/elec` : admin, promoteur, gestion, lecture, client), Relevés (`/elec/releves` : + releveur électricité), Clients (`/elec/clients` : admin, promoteur, gestion, lecture) ; **Réglages RTB** (`/elec/reglages`) au menu en haut à droite. Releveur électricité seul : un bouton, arrivée directe sur les relevés (`accueilElec`). Lecture seule réelle (aucun bouton d'écriture) pour promoteur et lecture électricité.
- **Écrans** : `elec/EauElecReglagesPage` (5 sections, contrôles NIF/STAT chiffres, IBAN MG 27 caractères, BIC 8 ou 11, e-mail, TVA 0 à 100, prochain numéro `FAC-AAAA-MM-NNN` avec MM = mois du cycle, interrupteur mode essai) ; `elec/EauElecClientsPage` (onglets Clients / Compteurs, recherche, tiroirs, suppression d'un client sans compteur seulement, **Remplacer** : ancien « arrêté » avec date, nouveau sur le même bien et client avec `remplace_compteur_id` et index de départ) ; `elec/EauElecRelevesPage` (tournée, saisie, historique, vue du cycle) ; `EauElecHomePage` (anneau des relevés du cycle, dernier cycle complet et écart, clients actifs, compteurs par statut, raccourcis, « Factures : bientôt »).
- **Règles de saisie** (`utils/elecReleves.ts`, testées) : l'index respecte l'échelle (0 décimale : virgule refusée « ce compteur n'affiche que des nombres entiers » ; N décimales : au plus N chiffres après la virgule, moins accepté tel quel) ; aperçu de la conso et de la **conso par jour** comparée à la moyenne par jour des relevés précédents (`detectAberrant`, facteur de la configuration, 3 à défaut) : écart fort = confirmation « vérifiez la virgule et le compteur », jamais un blocage ; index inférieur : refusé au releveur, confirmé en `rupture_index` par la gestion ; départ = dernier relevé, sinon index de reprise ; photo facultative mise en avant ; date et origine choisies par la gestion seulement ; heure de Madagascar partout.
- **Cycle** : fenêtre du 1er à midi au 1er du mois suivant à midi (heure de Madagascar) : un relevé du 1er au matin clôt le mois écoulé. Début = dernier relevé avant la fenêtre, sinon index de reprise, sinon premier relevé du mois ; fin = dernier relevé de la fenêtre ; intervalle rompu non compté. Cycle par défaut = le mois qui vient de se terminer (dès 7 jours avant la fin d'un mois, ce mois-là).

### 🧾 RTB Énergie : facture d'électricité, cœur (ELEC-CC-03, phase 2a, v3.121.0)
Facture RTB **sans son document** (PDF, montant en lettres, cours BCM : phase 2b ; envoi par mail : phase 3 ; paiements, relances, abandon : phases suivantes). En octobre 2026 l'app tourne **en parallèle** du tableur de RTB (facture officielle) : mêmes numéros et mêmes montants, en **mode essai**.
- **Regroupement** (`utils/elecFacture.ts`, `preparerFacturesCycle`, testé) : une facture par client et par mois de consommation. Client `facture_groupee` : une facture, une ligne par compteur facturable (clé = id du client). Client non groupé : une facture **par bien** (clé = `client|bien`) ; deux compteurs successifs d'un même bien (ancien arrêté en cours de mois, nouveau mis en service) = même facture, l'ancien d'abord. Compteur ou client en **pause** : pas de facture. Compteur **arrêté** : facturé le seul cycle de sa date d'arrêt, jusqu'à son dernier relevé. Une facture déjà émise n'est jamais touchée ; « Préparer le cycle » est idempotent (identifiant stable `fac-<cycle>-<clé>`, une facture par clé, unicité `(cycle, cle_regroupement, essai)` en base).
- **Continuité** : index de début = index de fin de la dernière ligne facturée du même compteur (facture numérotée, essai compris, tout statut ; en mode officiel l'officielle prime) ; sinon index de reprise ; index de fin = relevé de clôture du cycle (`calculerCycle`). Sans relevé de clôture : facture « en attente de relevé » avec le motif (« relevé de clôture manquant pour L7 »), non émettable.
- **Période** : du 1er au dernier jour du mois de consommation ; si l'index de début est daté après le 1er, la période commence à cette date ; modifiable à la main sur un brouillon.
- **Calcul** (même règle en base et en TypeScript, entiers exacts côté client) : ligne `kWh = fin - début`, `montant = arrondi(kWh × tarif, 2)` ; énergie = somme des lignes ; **forfait une seule fois par facture** ; `HT = énergie + forfait`, `TVA = arrondi(HT × tva / 100, 2)`, `TTC = round(HT + TVA)` à l'Ariary (demi vers le haut). Contrôle : 1 000 kWh = 895 000 + 200 000 = 1 095 000 HT, TVA 219 000, TTC 1 314 000. Les paramètres sont copiés sur la facture à l'émission ; les totaux sont recalculés par des déclencheurs de la base à chaque changement de lignes ou de paramètres.
- **Numérotation** `FAC-AAAA-MM-NNN` (AAAA-MM = mois de consommation) : NNN continu sur l'année, attribué **à l'émission seulement** (jamais à un brouillon), sous verrou de la ligne de réglages (`for update`), sans trou ni doublon ; la reprise à 001 quand l'année de consommation change est écrite en un seul endroit (`eau_elec_sequence`, à confirmer par RTB avant décembre). Un compteur ne redescend jamais sous un numéro déjà attribué (déclencheur sur `eau_elec_reglages`). Ordre d'émission d'un cycle : code client, puis bien (groupée d'abord), puis id. Unicité du numéro dans sa série : `(numero, essai)` (les essais reprennent volontairement les numéros du tableur).
- **Mode essai** (`mode_essai`) : factures marquées `essai`, numéros pris dans le compteur d'essai (`numero_essai_prochain` 50, `numero_essai_annee` 2026, réglables), `numero_prochain` officiel jamais touché ; « Effacer les factures d'essai » supprime les essais **non envoyés** du cycle et remet le compteur d'essai à la plus petite valeur effacée si c'étaient les derniers numéros. Passer en mode officiel demande une confirmation qui dit le prochain numéro officiel.
- **Statuts** : `brouillon` (sans numéro, recalculable, supprimable) → `emise` (éditée, non envoyée) → `a_valider` → `validee` → `envoyee` (date d'envoi saisie, envoi fait hors de l'app). `payee`, `abandonnee` prévus, posés par aucun écran. Échéance = date d'émission + `echeance_jours` (jour de Madagascar). **Ré-datation** (facture émise, à valider ou validée, après correction d'un relevé) : même numéro, date du jour, échéance suivante, lignes recalculées, avis effacés, `validee` repasse `emise`. **Verrou** : une facture envoyée (ou payée, abandonnée) refuse toute modification de lignes, montants, dates et numéro, et toute suppression ; une facture officielle numérotée ne se supprime jamais ; le numéro ne change jamais une fois posé (déclencheurs, quel que soit l'appelant).
- **Validation des gérants** : la gestion soumet les factures émises du cycle avec une date limite (défaut : dans 3 jours) ; chaque valideur répond par facture « Bon » ou « Remarque » (texte obligatoire), un avis par personne et par facture, modifiable tant que la facture est à valider. Clôture : passent `validee` les factures sans remarque ouverte une fois la date limite passée (jour de Madagascar) ou quand tous les valideurs ont dit « Bon » ; les autres sont renvoyées avec leur raison (remarque, attente). Une remarque se lève par une réponse de la gestion ou une ré-datation ; une remarque levée ne vaut pas « Bon » : la facture attend alors la date limite, ou le « Bon » du valideur. « Marquer envoyée » : facture validée, ou émise avec confirmation explicite ; date non future et pas avant l'émission.
- **Rôle `validation_elec`** (les gérants qui valident, cumulable) : `eau_is_validation_elec()` ; `eau_has_lecture_elec()` est vraie aussi pour lui (il lit factures, lignes, avis, clients, compteurs, relevés, réglages) ; invitations `role_validation_elec`, posé par les deux fonctions de réclamation ; attribuable dans Utilisateurs, invitation, validation des demandes, simulation de rôle (famille Électricité). Il ouvre le domaine Électricité ; seul, il arrive sur les Factures, son seul bouton, avec une pastille du nombre de factures à valider sans son avis ; aucune action d'émission.
- **Accès par table** (migration `supabase/migrations/20261102000100_elec_factures.sql`, RLS active et forcée, politiques en rôle `public`, tout retiré à `anon`) :

  | Table | Lecture | Écriture |
  |---|---|---|
  | `eau_elec_factures` | `eau_has_lecture_elec()` (admin, promoteur, gestion, lecture, valideurs) | gestion : brouillons seulement (sans numéro, ni essai, ni date d'émission ou d'envoi) ; tout le reste par fonctions serveur |
  | `eau_elec_facture_lignes` | `eau_has_lecture_elec()` | gestion, lignes d'un brouillon seulement |
  | `eau_elec_validations` | `eau_has_lecture_elec()` | aucune politique d'écriture : fonctions serveur seulement |

  Releveur électricité, releveur d'eau, client : aucun accès à ces tables.
- **Fonctions serveur** (SECURITY DEFINER, `search_path=public`, exécution `authenticated` seulement) : `eau_elec_emettre_facture`, `eau_elec_emettre_cycle`, `eau_elec_redater_facture`, `eau_elec_soumettre_cycle`, `eau_elec_donner_avis` (valideur), `eau_elec_repondre_remarque`, `eau_elec_clore_validation`, `eau_elec_marquer_envoyee`, `eau_elec_effacer_essai` (gestion).
- **Hors ligne** : Dexie `GestionEauDB` v10 (`eau_elec_factures`, `eau_elec_facture_lignes`, `eau_elec_validations`, réconciliation des suppressions comprise) ; tirage forcé au premier lancement en ligne de la 3.121.0 (clé `eau_elec_resync_3_121_0`). Préparer et recalculer des brouillons marche sans réseau (envoi au retour, factures puis lignes) ; émettre, re-dater, soumettre, avis, clore, marquer envoyée, effacer l'essai exigent le réseau (boutons désactivés, « disponible avec le réseau »), puis relecture serveur.
- **Écran** `elec/EauElecFacturesPage` (`/gestion-eau/elec/factures`, bouton **Factures** du domaine électricité pour admin, promoteur, gestion, lecture, valideur) : choix du mois, bandeau du mode et prochain numéro, actions de cycle (préparer, émettre avec la liste des numéros, soumettre, clore, export CSV point-virgule, nombres à la française, BOM UTF-8, effacer l'essai), attentes de relevé avec lien vers la tournée, liste et totaux du cycle, tiroir de détail (période, lignes, forfait, HT, TVA, TTC, échéance, historique, avis, actions selon statut et rôle). Lecture seule réelle pour lecture et promoteur. Tableau de bord électricité : carte « Factures du cycle » (nombre par statut, TTC). Réglages : compteur d'essai réglable à côté de l'officiel.

### 📄 RTB Énergie : PDF de facture, euro indicatif, sans abonnement, contrat signé, PDF du cycle (ELEC-CC-04, phase 2b, v3.150.0)
- **PDF de facture** (`utils/elecFacturePdf.ts`, `buildElecFacturePdf(facture, lignes, options)`, jsPDF chargé à la demande) : A4 portrait, **une page** (mesuré pour 12 lignes : 11 lodges et la piscine), modèle du cahier métier 6.1 et de la facture anonymisée de RTB : logo rond monochrome vert 30 mm (`public/rtb/logo-rtb-monochrome-vert.png`, réduit à 360 px ; absent ou illisible = PDF sans logo, sans erreur), raison sociale et siège, bandeau d'identité sur une ligne (NIF, STAT, RCS, téléphone, e-mail), encadré « Destinataire / Facturé à » (nom, raison sociale, lot, adresse, NIF, STAT), bandeau vert « FACTURE D'ÉNERGIE » avec numéro et date en toutes lettres, période « du JJ mois AAAA au JJ mois AAAA », désignation (énergie active injectée, centrale solaire PV, site, puissance en kWc), une ligne par compteur (index à l'échelle du compteur, kWh, prix unitaire, montant HT), ligne « Abonnement contrat Énergie (200 000 Ar HT / mois) » tirée de `forfait_ht` (absente sans abonnement), total HT, TVA, « NET À PAYER TTC » en MGA, contre-valeur en euros (gris), « Arrêtée la présente facture à la somme de : ... Ariary TTC. » (filet or), modalités de règlement (date limite en toutes lettres et « Net à N jours », virement uniquement, banque, titulaire, IBAN, BIC), pied (raison sociale, contrat de vente d'énergie **seulement si le client l'a signé**, site). Chaque montant affiché est arrondi à l'Ariary indépendamment ; le TTC est celui de la base. Une facture émise est dessinée **uniquement** depuis la facture, ses lignes et ses instantanés ; un brouillon prend client et réglages courants en aperçu. Filigranes : « ESSAI, SANS VALEUR » (essai), « BROUILLON » et « N° à attribuer à l'émission » (brouillon). Nom : `<numéro>_<code client>.pdf`, `BROUILLON_<cycle>_<code client>.pdf`. Nombres : formateur propre (`nombrePdf`, espace normale des milliers, virgule) car Helvetica ne dessine pas les espaces insécables de `toLocaleString('fr-FR')` ; « ≈ » tracé en vectoriel ; aucun tiret long ni point médian.
- **PDF du cycle** (`buildElecCyclePdf`, cahier 6.7) : page « Validation du cycle <mois> » (une ligne par facture émise du cycle dans le mode courant : numéro, client, lot, période, kWh, HT, TVA, TTC ; « Total à encaisser » et somme des contre-valeurs), en-tête répété si le tableau continue, aucune ligne coupée ; puis une page par facture (même dessin). Filigrane d'essai sur chaque page d'un cycle d'essai. `VALIDATION_<cycle>[_ESSAI].pdf`.
- **Montant en lettres** (`utils/montantLettres.ts`, partagé avec la facture d'eau) : « vingt » et « cent » sans s devant « mille » (280 000 = « deux cent quatre-vingt mille »), au pluriel quand ils terminent le nombre ou précèdent « millions » ; `nombreEnLettres` (minuscules, sans devise) pour la phrase RTB ; `montantEnLettres` garde le format de l'eau (majuscule + « Ariary »).
- **Cours BCM et euro** (cahier 5.5) : réglages `cours_bcm` (Ar pour 1 €, 2 décimales) et `date_cours_bcm`, saisis par la gestion dans Réglages (« Cours de référence BCM : 1 € = ... Ar, du ... », aide ⓘ : site de la BCM, troisième colonne). L'émission et la ré-datation **refusent** sans cours, ou avec un cours daté après le jour d'édition (« Saisissez le cours de référence BCM dans les réglages ») ; sinon elles copient cours et date sur la facture (la ré-datation prend le cours courant). `contre_valeur_eur = round(TTC / cours, 2)` calculé par le déclencheur des totaux. Avant d'émettre (une facture ou le cycle) ou de re-dater, un cours de plus de 4 jours (jour de Madagascar) demande une confirmation « Cours BCM du JJ/MM/AAAA utilisé (il y a N jours). Confirmer ? », jamais un blocage.
- **Facture sans abonnement** (cahier 5.4, point 17) : case « Facturé à part, sans abonnement » sur la fiche compteur (`sans_abonnement`). Un tel compteur a **toujours sa propre facture**, même chez un client groupé (clé `client|sa|compteur`, bien = celui du compteur) ; la facture porte `avec_abonnement = false`, le brouillon met le forfait à 0, l'émission copie `forfait_ht = 0`. 100 kWh = HT 89 500, TVA 17 900, TTC 107 400. Pastille « Sans abonnement » sur la carte et le compteur.
- **Contrat signé** (point 10) : case « Contrat de vente d'énergie signé » sur la fiche client (`contrat_signe`), copiée dans `client_snapshot` à l'émission ; le pied de facture cite le contrat (`contrat_ref`) seulement dans ce cas. Pastille « Contrat signé ».
- **Identité obligatoire en mode officiel** (point 7) : émission refusée côté écran et côté base quand raison sociale, NIF, STAT, IBAN ou banque manquent (« Complétez l'identité et la banque de RTB dans les réglages ») ; le mode essai émet avec une identité vide (champs blancs sur le PDF).
- **Verrou** : `avec_abonnement`, `cours_bcm`, `date_cours_bcm`, `contre_valeur_eur` figés après l'envoi comme le tarif et le forfait.
- **Écrans** : tiroir de facture, bouton **PDF** pour toute facture et tout rôle qui voit les factures (brouillon filigrané), équivalent indicatif en euros ; action **PDF du cycle** pour la gestion, les valideurs, la lecture et le promoteur (comme l'export CSV). Les deux PDF se font **hors ligne** depuis les données de l'appareil (logo mis en cache par le service worker).
- Migration `supabase/migrations/20261115000100_elec_pdf_abonnement_bcm.sql` (colonnes ; `eau_elec_facture_totaux`, `eau_elec_facture_garde`, `eau_elec_emettre_facture`, `eau_elec_redater_facture` reprises à l'identique avec ces seuls ajouts). Champs Dexie facultatifs (aucun changement d'index, pas de nouvelle version de base locale).

### ⚡ Sous-système Électricité (4 phases, jusqu'à v3.46.x) — ⚠️ en partie retiré par ELEC-CC-01 (v3.114.0)
> **v3.114.0** : relevés kWh retirés des relevés eau (`?tab=elec` mène au domaine Électricité), carte « Conso électrique » retirée du tableau de bord eau, section Électricité retirée de l'espace propriétaire (retour prévu dans l'espace client unifié, phase 5), « Coûts électricité » hors menus (route gardée, admin seul), **facture d'eau seule** (plus de mois de coûts, plus de ligne ni d'encadré kWh ; le PDF n'affiche le volet électrique que pour une facture combinée archivée). Services et tables électricité conservés (`eauElecReleveService`, `eauElecCoutService`, `eau_elec_releves_compteur`, `eau_elec_couts`) : reprise décidée en phase 1. Le texte ci-dessous décrit l'état antérieur.
La copropriété distribue aussi de l'**électricité** (centrale = JIRAMA + groupe électrogène). L'objectif du sous-système est de **facturer l'électricité SUR LA MÊME facture que l'eau**, à partir d'un prix du kWh recalculé chaque mois.

- **Relevés d'index électriques (kWh)** — `/gestion-eau/releves` → onglet **Électricité** (`?tab=elec`), releveur/admin. **Mêmes compteurs que l'eau** (`eau_compteurs`) ; table dédiée `eau_elec_releves_compteur` (kWh). Logique **strictement miroir** de l'eau : `conso = index relevé − index précédent`, **rupture d'index** (nouvel index < précédent → conso d'intervalle = 0, compteur remis à zéro/remplacé), **détection d'aberrant** (par rapport à la moyenne historique), **photo** optionnelle, offline-first (Dexie d'abord, upsert idempotent par id client). **Cas limite blindé** : un **index identique au précédent** (conso = 0) est une absence d'usage **légitime** → **jamais** signalé « aberrant bas ».
- **Coûts électricité du mois (A/B/C → D)** — `/gestion-eau/elec-couts` (admin ; promoteur/releveur en lecture seule), table `eau_elec_couts`, **un mois `YYYY-MM` = unique** (upsert idempotent par mois, pas de doublon). Saisie : **(A)** facture JIRAMA, **(B)** gasoil du groupe, **(C)** kWh produits → **(D) prix du kWh = (A + B) ÷ C**, calculé en direct. Si **C = 0**, le prix n'est pas calculé (`null`).
- **Facture combinée eau + électricité** — `/gestion-eau/facturation`. Après la période, on choisit aussi le **mois de coûts électricité** (qui fixe le prix du kWh appliqué). Chaque facture additionne une **ligne EAU** (`conso m³ × tarif/m³`) et une **ligne ÉLECTRICITÉ** (`conso kWh × prix du kWh`), avec un **total général** (`montant_total`). **Cas limites** : une villa **sans relevé d'un côté** n'est facturée que pour l'autre ; **ni eau ni élec exploitable** → villa **skippée** (pas de facture à 0 erronée) ; **rupture d'index** dans la période → ligne **exclue** (conso non fiable) ; **aucun mois de coûts** → bandeau d'alerte + **lien interne** vers « Coûts électricité » et seules les lignes d'eau sont facturées.
- **PDF de facture modernisé (charte AHUVI)** — en-tête **logo AHUVI** (`frontend/public/ahuvi-logo.png`, **dégradation propre en repli texte si absent**), propriétaire + villa, **deux tableaux** (électricité et eau, index début/fin, conso, prix unitaire), encadré **« calcul du prix du kWh »** (A/B/C/D pour la transparence), grand total et **montant en toutes lettres**. Le propriétaire retrouve **ce même PDF** dans son espace.
- **Tableau de bord** — carte KPI **« Conso électrique »** (icône `Zap`, Phase 4) : somme des dernières consos d'intervalle par compteur (kWh), **état vide propre** si aucun relevé, **cliquable** vers le sous-onglet Électricité des Relevés (navigation interne).
- **Espace propriétaire** — section **« Électricité »** (lecture seule) sous chaque compteur : dernier index kWh + historique de conso ; **état vide** si aucun relevé élec.
- **Matrice d'accès élec** : relevés élec = **admin/releveur** (promoteur 👁️ lecture) ; coûts élec & facturation combinée = **admin** (promoteur 👁️ lecture) ; le **propriétaire** voit sa conso élec et ses factures combinées (ses seuls compteurs).

### 🪪 Comptes propriétaires & enrôlement (Phase 2)
- L'admin crée un **compte propriétaire** (nom, contact, **compteurs visibles**) → un **code d'enrôlement** unique est généré et affiché (à transmettre).
- Le propriétaire, sur `/gestion-eau/accueil`, fait **« J'ai un code »** → connexion **Google** + saisie du code → le compte est **lié** (`user_id`) et **activé** (`actif=true`) ; le rôle `client` devient effectif.
- Sans code : **« Demander un accès »** → Google → crée une `eau_demandes_acces` `en_attente` ; l'admin la **valide** (rôles + compteurs visibles) ou la **refuse** depuis `/gestion-eau/demandes`.
- L'enrôlement est mémorisé avant la redirection Google (localStorage) puis **traité au retour** par `GestionEauProvider` (quel que soit l'écran d'atterrissage).

### ✉️ Invitation par email + 🔗 par lien WhatsApp (Phases 1–4) — deux canaux
**Deux façons d'inviter, gérées sur la même page admin** « Invitations & demandes » (`/gestion-eau/demandes`, `EauDemandesPage`, sous garde admin). Le formulaire « Inviter » a un **sélecteur de canal (onglets Email / WhatsApp)**.

> 🛰️ **Rôle Promoteur dans l'invitation (Phase 3 promoteur, v3.45.0)** : le formulaire « Nouvelle invitation » propose **Promoteur** en plus d'Administrateur/Releveur/Client (sur les **2 canaux** email & WhatsApp ; `eau_invitations.role_promoteur`), la validation d'une **demande reçue** permet aussi d'attribuer Promoteur, et les invitations portent un **badge Promoteur**. À l'enrôlement (login de l'invité), **les deux RPC** `eau_claim_invitation()` et `eau_claim_invitation_by_token()` **octroient `eau_roles.promoteur`** (insert + on-conflict). Un promoteur (lecture seule, Phase 2) ne peut ni créer d'invitation ni valider de demande. Cible d'atterrissage promoteur = `/gestion-eau` (tableau de bord lecture).

**Canal EMAIL (par correspondance d'adresse Google) — Phases 1 & 2 :**
- **Octroi automatique au 1er login (Phase 1)** : l'admin pré-enregistre une invitation (email Google + rôles cumulables admin/releveur/client + compteurs visibles si client). À la **première connexion Google** de la personne **avec cette adresse exacte**, la RPC `eau_claim_invitation()` attribue le(s) rôle(s) **sans validation manuelle** (et crée/active son compte client + compteurs si `role_client`), puis marque l'invitation `acceptee`. Idempotent.
- **Formulaire (onglet Email)** : nom (optionnel), **email Google** (requis), **numéro WhatsApp** (requis), rôles **Administrateur / Releveur** (cumulables) + option **Propriétaire** → **multiselect compteurs**.
- À la création, bouton **« Envoyer sur WhatsApp »** (+ **« Copier le message »**) : ouvre **wa.me** avec un **message FR** contenant le **lien profond** selon le rôle et l'**email exact**, en insistant sur l'usage de **CETTE adresse Google**. Numéro **normalisé** malgache (`0XXXXXXXXX` → `261XXXXXXXXX`).
- **Liste « Invitations par email »** (en attente / acceptées ; révoquées masquées) : **Renvoyer le WhatsApp**, **Copier**, **Révoquer**. Ré-inviter le même email en attente **met à jour** l'invitation (pas de doublon).

**Canal LIEN WhatsApp (par JETON, compte Google au choix) — Phases 1, 2 (vitrine), 4 (UI admin) :**
- **Principe** : l'admin **n'a que le numéro** (pas l'email). On crée une invitation portant un **jeton unguessable** (`createWhatsappInvitation`, offline-first) et une **date d'expiration** (7/30/90 j ou illimité). Le **lien `https://1sakely.org/i/<token>`** (page vitrine publique, Phase 2) enrôle au 1er login via la RPC `eau_claim_invitation_by_token()` — **quel que soit le compte Google choisi** (aucune adresse imposée). Usage unique, idempotent même user, refus si jeton inconnu/expiré/déjà accepté.
- **Formulaire (onglet WhatsApp)** : **numéro WhatsApp** (requis), nom (optionnel), rôles cumulables (Admin/Releveur/Propriétaire, **≥1 compteur si propriétaire**), **délai de validité** (7/30/90 j ou illimité).
- À la création, **bandeau de confirmation** affichant le **lien `/i/<token>`** + **« Envoyer sur WhatsApp »** (wa.me, **message FR centré sur le lien** — c'est lui qui porte **l'aperçu image** côté WhatsApp), **« Copier le lien »**, **« Copier le message »**. Helpers purs `buildWhatsappInviteMessage` / `buildWhatsappInviteUrl`.
- **Liste « Invitations par lien WhatsApp »** (filtre `invite_channel === 'whatsapp'`, tri En attente < Acceptée < Expirée) : icône de rôle, nom/numéro, badges, **statut** (En attente / Acceptée le… / **Expirée** si `expires_at < now`), **expiration affichée** ; actions **Renvoyer WhatsApp** (régénère le wa.me **avec le même jeton**), **Copier le lien**, **Révoquer** (si en attente, confirmation).
- **Limite (aperçu image)** : l'aperçu visuel du lien dans WhatsApp dépend du **cache de scraping** de WhatsApp/Facebook ; il peut mettre quelques minutes à apparaître la 1ʳᵉ fois, ou rester un simple lien texte selon le client. Le lien reste fonctionnel dans tous les cas.

**Aperçu WhatsApp riche (Phase 3 — Netlify Edge Functions) :**
- **Pourquoi côté serveur** : le robot d'aperçu de WhatsApp/Facebook **n'exécute pas le JavaScript** — la PWA seule renvoie une page sans contenu social. Deux **edge functions** (Deno, `frontend/netlify/edge-functions`, déclarées dans `netlify.toml`) préparent l'aperçu **au moment du partage**, sans gêner le chargement normal de la page pour un vrai navigateur.
- **`invite-og` sur `/i/*`** : injecte dans la page les **balises Open Graph** — titre « **Gestion Eau AHUVI — Vous êtes invité(e)** », description en français reprenant le **% de remplissage du bassin** et sa **tendance** (ou un texte générique si indisponible), et une **image** `…/og-invite.png`. Les chiffres viennent de la **même** source que la vitrine (RPC anon `eau_public_vitrine_stats()`) → cohérence aperçu/page. **Le jeton n'apparaît jamais** dans le titre, la description ni l'image.
- **`og-invite.png`** : **vraie image PNG** 1200×630 (pas de SVG, non fiable sur WhatsApp) aux **couleurs AHUVI** — grand **« X % »** + « Niveau du bassin » + **tendance** (En hausse / En baisse / Stable) + bandeau d'invitation ; version **générique** (slogan, sans %) si les chiffres manquent. L'image reflète les chiffres **globaux** (pas de donnée nominative).
- **Limite de cache WhatsApp (à connaître)** : WhatsApp **garde en mémoire l'aperçu par URL** (souvent plusieurs jours). Comme **chaque invitation a un jeton unique**, l'aperçu est **frais au 1er partage** et reflète les chiffres de ce moment ; il **ne se met pas à jour** ensuite pour ce **même** lien — **sans importance** (1 lien = 1 personne).

- La **gestion des demandes d'accès reçues** (valider/refuser) reste sur la même page, inchangée.

### 🎯 Objectif
Une copropriété distribue l'eau d'un **bassin (~280 m³)** vers villas, golf et espaces
communs. Des releveurs font **plusieurs relevés/jour**. Le socle permet de saisir les
entrées d'eau et le niveau du bassin, les index des compteurs, et de **détecter les
anomalies/fuites** (stock attendu vs niveau mesuré) + un indicateur **NRW**.

### 👥 Rôles (cumulables — un même utilisateur peut être plusieurs à la fois)
- **admin** : tout (config, facturation, CRUD compteurs, comptes/rôles, demandes, saisies, anomalies, tableau de bord)
- **releveur** : saisies bassin + compteur, anomalies, tableau de bord
- **client** (= **Propriétaire**) : **espace propriétaire** = ma conso + mes factures de mes seuls compteurs assignés + **« Le bassin »** *(v3.46.0)* = vue **lecture seule** de la situation du bassin commun (niveau, % remplissage, autonomie estimée, conso du jour, courbe niveau 30 j). Rôle dérivé d'un `eau_comptes_client` lié au `user_id`. **RLS** : helper `eau_is_client()` + 5 policies SELECT `_sel_client` ouvrent la **lecture** des tables bassin (`eau_releves_bassin`, `eau_entrees_bassin`, `eau_bilans`, `eau_debit_tests`, `eau_config`) au propriétaire ; **aucune policy d'écriture** ne le concerne (écriture refusée serveur). Écran `EauProprietaireBassinPage` (onglet `/gestion-eau/client/bassin`) réutilise `getDashboardData()`/`getTendances()`. Voir `RAPPORT-PROPRIETAIRE-1-vue-bassin.md`.
- **promoteur** *(Phase 2 frontend, v3.44.0)* : **lecture TOTALE** de tous les écrans métier ET admin (dont **toutes les factures**), mais **aucune écriture** — la seule exception est le **réglage des seuils d'alerte** dans la Configuration (via la RPC `eau_set_alert_thresholds`). Colonne `eau_roles.promoteur` (attribuée par l'admin dans *Utilisateurs & rôles*). Côté UI, le contexte expose `isReadOnly = promoteur && !admin && !releveur` (un admin/releveur cumulant promoteur **garde** l'écriture) : chaque écran masque/désactive ses contrôles d'écriture, garde ses handlers (`if (isReadOnly) return;`) et affiche un repère « Lecture seule (promoteur) ». Filet serveur = RLS Phase 1 (lecture-all + RPC seuils, voir `RAPPORT-PROMOTEUR-1-rls.md`).
- **Premier admin = propriétaire** : le tout premier utilisateur qui ouvre le module
  (quand `eau_roles` ne contient aucun admin) devient automatiquement admin.
- L'accès au module = posséder au moins un rôle. Sinon redirection vers `/dashboard`.
- La navigation est **filtrée par rôle** (un releveur ne voit pas Compteurs/Facturation/Config ; un client ne voit que son espace).

### 🔐 Matrice d'accès (appliquée à 3 niveaux : gardes de route + filtrage de nav + scoping des données)
| Écran / route | Admin | Releveur | Client | Promoteur |
|---|:---:|:---:|:---:|:---:|
| `/gestion-eau/accueil`, `/gestion-eau/scan` | public | public | public | public |
| `/gestion-eau` Tableau de bord | ✅ | ✅ | ❌ (→ son espace) | 👁️ lecture |
| `/gestion-eau/releves` (Compteurs eau · Source ; plus d'électricité depuis v3.114.0) | ✅ | ✅ (releveur eau) | ❌ | 👁️ lecture |
| `/gestion-eau/suivi` (Anomalies/Bilans · Tendances) | ✅ | ✅ | ❌ | 👁️ lecture |
| `/gestion-eau/compteurs` (Liste CRUD+QR · Carte) | ✅ | ❌ | ❌ | 👁️ lecture |
| `/gestion-eau/elec-couts` (Coûts électricité, historique, hors menus depuis v3.114.0) | ✅ | ❌ | ❌ | ❌ |
| `/gestion-eau/elec` Tableau de bord **Électricité** (v3.115.0) ; aussi gestionElec, lectureElec, client RTB (écran d'attente) | ✅ | ❌ (→ tableau de bord eau) | ❌ (sauf client RTB) | 👁️ lecture |
| `/gestion-eau/elec/releves` Relevés électricité ; aussi releveurElec (seul écran), gestionElec, lectureElec (lecture) | ✅ | ❌ | ❌ | 👁️ lecture |
| `/gestion-eau/elec/clients`, `/gestion-eau/elec/reglages` ; aussi gestionElec, lectureElec (lecture) | ✅ | ❌ | ❌ | 👁️ lecture |
| `/gestion-eau/facturation` (Factures **d'eau seule** depuis v3.114.0 · Rapports) | ✅ | ❌ | ❌ | 👁️ lecture (toutes factures) |
| `/gestion-eau/config`, `/utilisateurs`, `/demandes` | ✅ | ❌ | ❌ | 👁️ lecture (+ seuils d'alerte éditables en Config) |
| `/gestion-eau/alertes`, `/annonces`, `/audit` (Phase 3-4) | ✅ | ❌ | ❌ | 👁️ lecture |
| `/gestion-eau/client` (Ma conso · **Le bassin** · Mes factures · QR) — **SES compteurs** + bassin commun en lecture | ✅ (supervision) | ❌ | ✅ | ❌ |

- **Cumul de rôles** = **union** des accès. **Garde** : `EauRoleProtectedRoute allowedRoles={…}` sur chaque route ;
  un accès URL direct non autorisé **redirige vers l'écran d'accueil du rôle** (client → `/gestion-eau/client`, sinon `/gestion-eau`), sans boucle.
- **Données** : l'espace client ne lit que les **compteurs assignés** (`compteur_ids`).
- 🔐 **RLS par rôle Supabase — LIVRÉE Phase 2 (v3.30.0).** L'isolement n'est plus seulement applicatif (gardes + scoping) : il est **imposé CÔTÉ SERVEUR** par 63 policies RLS conditionnées par `auth.uid()`/rôle sur les 16 tables `eau_*`. Concrètement, même une requête API directe respecte la matrice : un **client** ne lit QUE ses compteurs/relevés/factures (jamais un voisin ni le **bassin**) ; un **releveur** lit compteurs/config/bassin et saisit relevés/bassin mais **pas** les factures ni les comptes clients ; l'**admin** a tout. Choix d'archi : policies `to public` + prédicats (pas `to authenticated`) → une requête anon résiduelle est filtrée à 0 ligne, pas rejetée en 401. Les parcours sans rôle (enrôlement par code, demande d'accès) passent par des **RPC SECURITY DEFINER** (`eau_claim_enrolement`, `eau_create_demande`). Détail : `SUPABASE-SQL.md` § « RLS PAR RÔLE — PHASE 2 » + `RAPPORTS-CREATEUR-APPS/gestion-eau/RAPPORT-SECU-PHASE-2.md`.

### 🧮 Conversions & moteur de bilan
- Volume max bassin = `L × l × hauteurMax` ; **L=10, l=7, h=4 → 280 m³**.
- Niveau : `volumeM3 = L × l × (hauteurCm / 100)`. **Bloqué si le bassin n'est pas configuré.**
- % remplissage = `stockMesuré / volumeMax` (borné 0–100 %).
- **Bilan « par relevé en continu »** : déclenché à CHAQUE relevé de niveau `T`.
  - `T_prev` = relevé de niveau précédent ; `stockPrev` = son volume (aucun → pas de bilan, simple référence).
  - `entréesM3` = Σ entrées dans `]T_prev, T]`.
  - Par compteur actif : `conso = index(dernier ≤ T) − index(dernier ≤ T_prev)` (0 si rupture dans l'intervalle ou pas de baseline).
  - `stockAttendu = stockPrev + entréesM3 − consoM3` ; `écartM3 = stockMesuré − stockAttendu`.
  - `écart% = |écartM3| / max(entréesM3, consoM3, 1) × 100`.
  - **Anomalie** si `|écartM3| > seuilM3` **OU** `écart% > seuilPct`.
- **NRW (période)** : `pertes = entréesΣ − consoΣ` ; `NRW% = pertes / entréesΣ × 100`.

### 🔢 Saisie compteur — règles
- Conso instantanée = nouvel index − dernier index.
- Si **nouvel index < dernier** → confirmation + `rupture_index=true` (conso intervalle = 0, repart de zéro).
- **Relevé aberrant** : si conso > moyenne historique × `seuilAberrantFacteur` (ou anormalement basse)
  → confirmation requise + `aberrant_confirme=true`.

### 🗄️ Données (offline-first)
- **Base Dexie DÉDIÉE `GestionEauDB`** (isolée de `BazarKELYDB` — aucune migration sur la base partagée).
- 15 stores `eau_*` (noms/colonnes **identiques** au schéma Supabase, cf. `SUPABASE-SQL.md`).
- Sync Supabase **idempotente** : écriture Dexie d'abord (`_dirty`), push best-effort en
  `upsert(onConflict: id)` avec **id client** (jamais de doublon, même après timeout). Jamais `getUser()`.
- ⚠️ Le SQL `SUPABASE-SQL.md` doit être exécuté UNE fois dans Supabase pour que la sync fonctionne
  (le socle marche en local sans, mais ne se synchronisera pas tant que les tables n'existent pas).

### 🆘 Aide contextuelle dépliable (v3.23.0)
- **Sur chaque écran et chaque onglet** du module : un bouton **ⓘ « Aide »** discret près du titre (et le **sous-titre devient cliquable**)
  déplie/replie un panneau d'aide structuré **« À quoi ça sert »** + **« Comment s'en servir »**, en français simple (utilisateurs non techniques).
- **Couverture** : Tableau de bord, Relevés (général), **Saisie bassin avec une aide PAR onglet** (Entrée / Niveau / Débit), Saisie compteur, Tournée, Scan,
  Suivi (Anomalies / Tendances), Compteurs, Carte, Facturation, Configuration, Utilisateurs, Demandes, Annonces, Audit, Centre d'alertes, Rapports, Espace client, Page d'accueil.
- **Comportement** : état **mémorisé par écran** (localStorage `eau_aide_<id>`), **replié par défaut sauf à la 1ʳᵉ visite** (déplié pour découvrir), accessible (aria-expanded), mobile-first, charte AHUVI.
- **Implémentation** : composant réutilisable `EauAide` + textes centralisés `eauAideTextes.ts` ; intégré via la prop `aide` de `EauPageShell` (écrans à shell) ou en composant autonome (Relevés/Scan/onglets bassin/Tournée/Carte/Accueil). 100 % additif.

### 🎨 Iconographie systématique + graphiques (v3.24.0)
- **Iconographie façon BazarKELY, en charte AHUVI** (vert forêt / olive + accent or ; **plus aucun violet/bleu** — teal conservé comme accent eau, ambre/rouge conservés pour le **sens** des alertes/pertes).
  Sur **tous les écrans** : chaque **bouton** porte une icône en tête, chaque **carte KPI** une icône dans un conteneur teinté, chaque **ligne de liste** une icône de tête (+ `ChevronRight` vers un détail), chaque **état vide** une grande icône muette, chaque **onglet** une icône. Icônes décoratives en `aria-hidden`, lisibilité mobile préservée.
- **Briques mutualisées** (`components/EauUi.tsx`) : `EauStatCard`, `EauIconButton`, `EauEmptyState`, `EauListIcon` + prop `icon` optionnelle sur `EauTabs`.
- **Graphiques (recharts, charte AHUVI)** : Tableau de bord (mini-conso 30 j + **niveau du bassin**), **Saisie bassin** (courbe du niveau + **histogramme du débit des pompes**), **Détail compteur** (histogramme de conso par période), **Facturation** (barres **conso** et **montant facturé** par période), **Espace client** (historique conso conservé), **Tendances** (5 graphiques). États vides illustrés.
- **Implémentation** : évolution **100 % additive et cosmétique** (aucune logique métier, aucun service, aucune signature modifiés ; aucun SQL).

### ✅ Module complet (Phases 1 à 4) — hors périmètre restant
- **Livrés** : socle bassin/compteurs/anomalies/NRW (P1), facturation/clients/enrôlement (P2), QR/scan/tournée/carte hors-ligne (P3),
  pilotage (tendances/alertes/rapports/annonces/audit) + charte AHUVI + reprises terrain (P4), **aide contextuelle dépliable sur tous les écrans (v3.23.0)**.
- **Non couvert (évolutions futures)** : RLS Supabase par rôle (aujourd'hui `authenticated` + gardes), upload photo vers bucket dédié (aujourd'hui data URL),
  notifications push serveur (aujourd'hui notifications locales), place de marché P2P.

---

## MODULE — NAVY ay (livraison de petits colis, Nosy Be) — Phase 0 « socle », v3.80.0

### 🎯 Rôle
Réseau de livraison de petits colis à Nosy Be par **points relais** : le colis est déposé
dans une épicerie partenaire et retiré dans une autre épicerie près du destinataire.
Phase 0 = **socle seulement** (accès aux modules, mémoire du dernier module, coquille et
page d'accueil). Aucune fonction métier (colis, chauffeurs, épiciers) : phases suivantes.

### 📍 Adresses
- Identifiant `navy-ay`, préfixe **`/navy`**, dossier `frontend/src/modules/navy-ay/`.
- **Adresse d'entrée publique : `1sakely.org/navy`**. Non connecté → écran de connexion
  aux couleurs NAVY ay (logo long, accroche, bouton Google). Après connexion → `/navy`.
- **Liens d'ouverture** (utilisables en QR code) :
  - `/ouvrir/budget` → ajoute le budget aux modules du compte, puis `/dashboard` ;
  - `/ouvrir/navy` → `/navy`.
  Non connecté : connexion d'abord, puis retour automatique sur le lien.

### 🔐 Accès aux modules (sélecteur + gardes d'interface)
| Module | Qui le voit et peut y entrer |
|---|---|
| NAVY ay | Tout compte connecté, toujours |
| Budget (BazarKELY) | Libre, mais seulement après un lien d'ouverture `/ouvrir/budget`. Tous les comptes existants au 2026-09-24 l'ont gardé |
| Gestion Eau | Inchangé : si la logique d'accès Eau confirme l'accès |
| Construction | Inchangé : si l'utilisateur appartient à une entreprise active |
| Admin | Tous les modules |

- Stockage : `users.preferences.modules` (liste) et `users.preferences.lastModule` (`{ id, at }`).
- Un compte **sans** budget qui ouvre une page du budget est renvoyé sur `/navy`.
- Ce n'est **pas** une barrière de sécurité : les données Eau / Construction / budget
  restent protégées par les règles du serveur.

### 🔁 Dernier module
À l'ouverture de l'application (adresse `/` ou `/dashboard`), elle rouvre le **dernier
module utilisé**, même après nettoyage du téléphone, mise à jour ou nouvel appareil (valeur
enregistrée aussi sur le compte). Un lien direct ou un rafraîchissement garde toujours
l'adresse en cours.

### 👥 Phase 1A — profils partenaires et espace de l'opératrice (v3.81.0)

**Rôles NAVY (cumulables sur un même compte)**
| Rôle | Qui | Barre du bas |
|---|---|---|
| Client | Tout compte connecté | Accueil, Devenir partenaire (masqué quand les deux demandes existent) |
| Épicier | Demande épicier **validée** | Mon épicerie, Mon QR |
| Chauffeur | Demande chauffeur **validée** | Mon véhicule, Mon QR |
| Opératrice | Ligne dans `navy_operators`, ou admin | Demandes (pastille = nombre en attente), Partenaires, Réglages |

- Sélecteur **« Je suis »** dans l'en-tête (à la place du sous-titre, hauteur 89 px inchangée),
  visible seulement si le compte a plus que « Client ». Choix mémorisé dans
  `users.preferences.navyRole` (`{ id, at }`, même file idempotente que `lastModule`).
- Gardes de route par rôle : refus **uniquement sur un état confirmé** (profil connu du serveur) ;
  état inconnu → chargement, ou message clair hors ligne.

**Circuit de validation**
1. Le client choisit « Devenir épicier » ou « Devenir chauffeur », remplit le formulaire et
   prend 4 photos (compressées sur le téléphone : côté long ≈ 1600 px, JPEG ≈ 0,7).
2. Le brouillon est gardé sur le téléphone (base `NavyAyDB`) ; l'id de la demande est créé sur
   le téléphone et réutilisé à chaque essai → aucun doublon. Sans réseau, la demande part
   toute seule au retour du réseau.
3. Statut **En attente** → l'opératrice ouvre le dossier (photos par liens signés de courte
   durée) et **Valide** ou **Refuse** avec un motif (`navy_decide_partner`).
4. Refusée → le client voit le motif, corrige et renvoie (même dossier, `navy_resubmit_partner`).
5. Validée → le rôle apparaît dans « Je suis ». L'opératrice peut ensuite **Suspendre /
   Réactiver** (motif obligatoire pour suspendre).

**Réglages** : tarifs conseillés (`navy_settings`, 1 000 Ar minimum et 1 000 Ar par tranche de
5 km par défaut ; dépôt / retrait épicier à fixer). Prix chauffeur = max(minimum, prix par
tranche × tranches de 5 km entamées). Un tarif s'applique aux commandes suivantes seulement.

**QR code personnel** : `https://1sakely.org/navy/p/<id du partenaire>`. Écran « Mon QR »
(téléchargement PNG prêt à imprimer, immatriculation en gros pour un chauffeur). Page publique
**sans connexion** : type, nom, et pour un chauffeur type de véhicule + immatriculation, via
`navy_public_partner` (partenaire **validé** uniquement ; jamais de pièce, téléphone ou NIF).

**Parrainage** (NAVY-CC-04) : la page publique retient le parrain dès qu'elle a trouvé le partenaire
validé (clé `navy_referrer_partner_id` du navigateur), puis l'envoie une fois la personne connectée
(`navy_referrals`, via `navy_record_referral`). Le serveur n'accepte qu'un compte créé depuis **moins
de 7 jours** (`auth.users.created_at`), jamais son propre profil, et le premier parrain reste. Rattrapage :
menu du compte « Qui m'a invité ? » (QR scanné ou lien collé), visible seulement si `navy_my_referral()`
répond « sans parrain » avec une date limite future ; une seule lecture par session, masqué hors ligne.

**Matrice d'accès aux données (serveur, RLS activée et forcée)**
| Donnée | Titulaire | Opératrice / admin | Autre compte | Anonyme |
|---|---|---|---|---|
| `navy_partners` (sa demande) | lit, crée, modifie champs descriptifs / tarifs / Ouvert-Fermé ; **jamais** le statut | lit tout ; décide par fonction | rien | rien |
| Stockage privé `navy-documents` | son dossier `{user_id}/…` | lecture | rien | rien |
| `navy_settings` | lecture | lecture + écriture | lecture | rien |
| `navy_operators` | — | lecture ; ajout par `navy_designate_operator` | rien | rien |
| `navy_referrals` | insertion par fonction, une fois | lecture | rien | rien |
| Fiche publique du QR | `navy_public_partner` | idem | idem | idem (validé seulement) |

**Durcissements** : après validation, les données vérifiées (noms, téléphone, NIF, plaque,
véhicule, photos) sont **figées côté serveur** ; seuls Ouvert/Fermé et les tarifs restent
modifiables. L'admin NAVY est reconnu par son **identité de connexion** (`auth.users`), pas par
`users.role`, que tout compte peut encore modifier sur lui-même (faille préexistante, signalée).

**Données personnelles sensibles** : les pièces d'identité, NIF, cartes statistiques et permis
sont dans l'espace de stockage **privé** `navy-documents`, jamais public, affichés par liens
signés. L'espace opératrice ne garde rien sur l'appareil.

### 🗺️ Phase 1B — carte, zones, direction, modifications, conservation des pièces (v3.82.0)

**Carte commune** (`components/map/NavyMap.tsx`) : Leaflet + OpenStreetMap, centrée sur Nosy Be,
au doigt (glisser, pincer, bouton « Ma position », épingle déplaçable). Hors ligne : message
clair, et les morceaux de carte **déjà vus** sur le téléphone restent affichés (cache limité à
~800 tuiles, jamais de téléchargement en masse). La carte complète de l'île hors ligne = phase 4.

**Zones** (Opératrice → Zones, `/navy/operatrice/zones`) : dessin point par point sur la carte
(annuler le dernier point, déplacer un point, terminer), nom, couleur douce, ordre. Les zones
peuvent se toucher ; en cas de chevauchement, **la première de la liste l'emporte** (même règle
sur le téléphone et sur le serveur). La zone d'une épicerie et celle de la destination d'un
chauffeur sont **calculées par le serveur** et recalculées après chaque changement de zone.

**Position de l'épicerie** : étape obligatoire du formulaire « Devenir épicier » et carte dans
« Mon épicerie » (« Ma position » sur place, puis ajustement ; la zone s'affiche). L'opératrice
voit la position dans la fiche et touche **« Position vérifiée sur place »** : date et nom
enregistrés, position **figée** (écran et serveur).

**Direction du chauffeur** (`/navy/direction`, accueil du rôle Chauffeur) : interrupteur
Disponible / Pas disponible ; en passant Disponible, le chauffeur touche l'endroit où il va (la
dernière destination est proposée). **Seule la destination est enregistrée, jamais la position
actuelle.** La disponibilité s'arrête seule **3 h** après le dernier choix (rappel « Toujours
disponible ? » dans la dernière demi-heure). Hors ligne : gardée sur le téléphone, envoyée au
retour du réseau, sans doublon (le serveur ignore un choix plus ancien que celui qu'il a).
Opératrice → **Chauffeurs** : liste et carte des destinations.

**Demander une modification** (« Mon épicerie » / « Mon véhicule ») : formulaire prérempli,
nouvelles photos si besoin. La demande repasse chez l'opératrice (Demandes → onglet
**Modifications**, ancien et nouveau côte à côte). **L'ancien profil reste actif** (le QR public
montre l'ancienne plaque) jusqu'à la validation, qui recopie les champs et supprime les
anciennes photos remplacées. Une seule demande en attente par partenaire.

**Décisions complétées** : refus **À corriger** (photos gardées, la personne renvoie) ou
**Définitif** (photos supprimées aussitôt, fiche gardée sans photos, pas de renvoi) ;
suspension avec son propre motif ; **Mettre fin au partenariat** (distinct de la suspension :
rôle retiré, statut « Terminé », pièces supprimées 12 mois après la fin).

**Conservation des pièces** (décision de JOEL, **durées à confirmer par un avocat**) : refus
définitif et photos remplacées = suppression immédiate ; fin de partenariat = +12 mois. Les
fichiers ne peuvent pas être supprimés en SQL : l'appli de l'opératrice les supprime et le
serveur vérifie qu'ils ont bien disparu. Réglages → **« Purger les pièces arrivées à
échéance »** (avec le nombre en attente) traite les échéances passées.

### 📦 Phase 2A — le circuit du colis par les épiceries (v3.84.0)

**Parcours** (chaque étape est horodatée dans le journal du colis, avec qui l'a faite) :
1. **Commandé** (`commande`) — le client passe par « Envoyer » : destinataire (nom, téléphone)
   → épicerie de départ (la plus proche en premier, ouvertes seulement) → épicerie d'arrivée
   (sur la carte ou dans une liste triée par distance) → contenu (document, vêtement, téléphone,
   nourriture, autre) et valeur déclarée (≤ 50 000 Ar, plafond d'indemnisation affiché) → choix
   « Automatique, le moins cher » ou « Je choisis mon chauffeur » → prix et paiement.
   Il reçoit le **code colis** (4 chiffres, à écrire au marqueur sur le colis) et le **code de
   retrait** (6 chiffres, secret, à donner au destinataire par téléphone).
2. **Déposé** (`depose`) — l'épicier de départ trouve le colis par son code, coche « refermé
   devant moi » et « espèces encaissées » si paiement en espèces. **L'offre aux chauffeurs part à
   ce moment**, si le paiement est acquis.
3. **Chauffeur trouvé** (`chauffeur_trouve`) — un chauffeur accepte l'offre.
4. **En route** (`pris_en_charge`) — **double confirmation** : l'épicier choisit le chauffeur
   attendu (ou scanne son QR NAVY), PUIS le chauffeur touche « J'ai le colis ». Un seul geste ne
   suffit pas.
5. **Arrivé** (`arrive`) — l'épicier d'arrivée saisit le code colis.
6. **Livré** (`retire`) — l'épicier d'arrivée saisit le code de retrait donné par le
   destinataire ; vérifié **par le serveur**, bloqué après 5 codes faux (l'opératrice débloque).
Côté client, trois repères simples : **Accepté**, **En route**, **Livré**. Le paiement suit un
état à part (espèces à payer au dépôt / référence Orange Money à saisir / à vérifier / refusé /
payé).

**Prix** (calculé et **figé par le serveur à la commande**, l'appli n'envoie jamais un prix) :
tarif de dépôt de l'épicier de départ + tarif de retrait de l'épicier d'arrivée + prix du
transport + **part CyberKELY** (montant fixe par colis, Réglages, 300 Ar au départ).
- Transport d'un chauffeur = `max(prix minimum, prix par 5 km × tranches de 5 km entamées)`.
- **Distance estimée** = vol d'oiseau entre les deux épiceries **+ 30 %** (une seule fonction,
  `navy_estimated_km`, à remplacer par la distance par la route en 2B).
- Le client paie le **transport plafond** = grille conseillée de Réglages pour cette distance.
  Seuls les chauffeurs dont le prix est ≤ plafond reçoivent l'offre ; si le chauffeur retenu
  est moins cher, la différence est un **avoir dû au client** (enregistré, utilisé en 2B).
- **Total arrondi aux 100 Ar supérieurs**, l'arrondi va à CyberKELY. Au client : une ligne par
  étape au nom du partenaire, majorée de sa quote-part CyberKELY (répartie au prorata des tarifs).
  Exemple : tarifs 100 / 100, 7 km, grille 1 000 Ar par 5 km, part 300 → 114 + 2 273 + 113 =
  **2 500 Ar**. L'épicier voit « votre tarif X Ar + part NAVY Y Ar » ; le chauffeur ne voit que
  ce qu'il gagne.

**Choix du chauffeur** : chauffeurs **validés, disponibles**, dont la destination est dans la
**zone de l'épicerie d'arrivée**. Automatique : le moins cher d'abord ; sans réponse sous
**30 s**, au suivant. Je choisis : le chauffeur choisi d'abord ; sans réponse, au suivant s'il
n'est pas plus cher, sinon l'appli demande au client de choisir (ou de passer en automatique).
Personne n'accepte : relance **toutes les 5 min**, alerte à l'opératrice après **30 min**.

**Paiement** : espèces à l'épicier au dépôt ; **Orange Money** au numéro de CyberKELY (Réglages ;
tant qu'il est vide, seules les espèces sont proposées), puis le client saisit la référence
reçue par SMS et l'opératrice la valide dans **Paiements**. Aucun chauffeur n'est appelé avant.

**Non retiré** : rappel au client et au destinataire après **24 h**, alerte opératrice après
**3 jours**, « retour à organiser » possible après **7 jours** (retour facturé en 2B).
**Annulation** : par le client tant que le colis n'est pas déposé ; par l'opératrice tant qu'il
n'est pas pris en charge ; un paiement déjà reçu devient un avoir.

**Délais décidés par le serveur** : tâche planifiée `navy-tick` (`pg_cron`, **toutes les 10 s**)
— offres expirées → suivant, relances, alertes, rappels ; et l'acceptation d'une offre refuse
toute offre dont l'échéance est passée. Jamais un chronomètre qui ne vit que dans un téléphone.

**Notifications** (socle web-push, `notify_users`) à chaque étape, aux personnes concernées ;
titre court (« Colis 4821 : pris en charge »), **jamais de montant ni de code de retrait**.
Demande d'autorisation : client à la première commande, épicier dans « Colis », chauffeur dans
« Direction » et « Offres ». Chaque envoi est tracé (`navy_notify_log`).

**Qui voit quoi** (appliqué par le serveur) : le client voit ses colis, leur prix et le code de
retrait ; le destinataire lié (compte NAVY dont un profil partenaire **validé** porte ce numéro)
voit le colis dans « À recevoir » et le code de retrait ; l'épicier voit les colis de sa
boutique et sa propre ligne de prix (plus le montant à encaisser en espèces au dépôt), jamais le
code de retrait ; le chauffeur voit ses offres et ses courses et ce qu'il gagne, jamais le total
ni le code ; l'opératrice voit tout **sauf le code de retrait**.

**Écrans** : Client — Envoyer, Mes colis, À recevoir, détail avec suivi, bouton Appeler le
chauffeur. Épicier — Colis (À recevoir au dépôt, À remettre au chauffeur, Arrivés à retirer,
recherche par code). Chauffeur — Offres (plein écran, compte à rebours de 30 s), Courses
(itinéraire, appel de l'épicier, « J'ai le colis »). Opératrice — **Colis** (alertes en tête :
sans chauffeur 30 min, non retiré 3 jours / 7 jours, code bloqué ; annuler, relancer,
débloquer, retour à organiser) et **Paiements**. La barre opératrice reste à 6 boutons :
**Zones** s'ouvre depuis Réglages.

**Hors ligne** : listes et suivi déjà chargés restent lisibles. Commande, référence Orange
Money, dépôt, remise, confirmation du chauffeur et réception sont gardés sur le téléphone et
envoyés au retour du réseau **avec le même identifiant** (aucun doublon). L'acceptation d'une
offre et la saisie du code de retrait **exigent le réseau** et le disent.

**Reports de la 1B corrigés** : les fiches NAVY supprimées sur le serveur disparaissent de
l'appareil au rafraîchissement suivant (mêmes protections que la synchro descendante) ; le
formulaire « Corriger ma demande » attend la réponse du serveur au lieu de s'afficher vide.

### 🛣️ Phase 2B1 — distances par la route, prix proposé, contre-proposition, couloir, avoir (v3.85.0)

**Distance par la route** : table `navy_grocer_distances` (épicerie A → épicerie B, km, durée,
source `route` ou `estimation`, date). Remplie par la fonction serveur `navy-routes` avec l'API
**Matrix d'OpenRouteService** (profil voiture, `api.heigit.org`) : **une seule demande** pour
toutes les épiceries validées et placées. Quand une épicerie est validée, déplacée ou retirée,
un déclencheur SQL efface **ses seules lignes** et demande leur recalcul (appel serveur → serveur,
pg_net + secret en Vault) ; bouton opératrice « **Recalculer les distances** » dans Réglages
(date du dernier calcul, nombre de demandes du mois). Le devis lit la table ; **repli** sur le
vol d'oiseau + 30 % si la paire manque, si une épicerie a bougé depuis ou si le service a
échoué (affiché « distance estimée », sinon « distance par la route » avec l'attribution
OpenRouteService / OpenStreetMap). Le téléphone garde la table (Dexie) : distance par la route
**disponible hors ligne**. La clé OpenRouteService n'existe que comme secret de la fonction
serveur (`ORS_API_KEY`). Offre gratuite : Matrix 500/jour, Directions 2 000/jour ; au-delà le
service refuse (jamais de facture) et l'appli reste sur le repli.

**« Je propose mon prix »** (3ᵉ choix à la commande) : le client saisit un **prix total**
(multiple de 100 Ar) ; minimum accepté = tarifs des deux épiciers + part CyberKELY, arrondi aux
100 Ar supérieurs (refusé en dessous, aussi par le serveur). Le chauffeur gagne total − épiciers
− part, et ne voit que ce montant. Après le dépôt, l'offre part **à tous les chauffeurs éligibles
en même temps**, ouverte pendant le tour (5 min), sans compte à rebours : **le premier qui
accepte l'emporte** (verrou serveur), les autres offres passent à « annulée ». Réglage chauffeur
« **Masquer les offres inférieures à mon tarif** » (désactivé par défaut).

**Contre-proposition** : après un tour complet sans preneur, ou au plus tard 5 min après le
départ de l'offre (et dès la commande si aucun chauffeur ne peut la prendre à ce prix), le
serveur cherche la cause : (a) aucun chauffeur sur la direction → comportement 2A (relance toutes
les 5 min, alerte à 30 min) ; (b) des chauffeurs existent mais leur tarif dépasse ce que le
client a payé pour le transport → le client voit **jusqu'à 3 chauffeurs** (les plus proches du
départ), nom, véhicule, **nouveau prix total** et supplément. Il en choisit un (prix refigés,
journal horodaté) ou refuse (la recherche continue). **Supplément** : avoir d'abord, puis espèces
à l'épicier si le colis n'est pas encore déposé (encaissé au dépôt), sinon Orange Money
(référence validée par l'opératrice). L'offre ne part au chauffeur choisi qu'une fois le
supplément acquis (30 s, puis règles 2A). Une seule contre-proposition par colis.

**Couloir** : quand le chauffeur se déclare disponible ou change de direction, l'appli fait
**une seule lecture GPS** (avec son accord) ; le serveur demande **un** itinéraire à
OpenRouteService (gardé tant que la direction ne change pas). Position et itinéraire expirent
avec la direction (3 h) et sont **effacés** par la tâche planifiée. Éligibilité : chauffeur
validé, disponible, et (destination dans la zone de l'épicier d'arrivée **ou** itinéraire passant
à moins de la **largeur du couloir** de cette épicerie ; 500 m par défaut, réglable). Calcul en
géométrie simple dans le SQL (PostGIS n'est pas installé). Refus du GPS : le chauffeur reste
disponible, seul le critère de zone s'applique. Aucun client ne lit la position ni l'itinéraire.

**Avoir NAVY** : solde par client tenu par un **journal de mouvements**
(`navy_credit_movements`, crédit : chauffeur moins cher, colis annulé après paiement ; débit :
utilisation) — jamais un solde écrit directement. **Déduit automatiquement** à la commande
suivante et sur un supplément (« Avoir utilisé : −400 Ar »), le reste est gardé ; s'il couvre
tout, le paiement est acquis immédiatement. Jamais remboursé en espèces, jamais transférable.
Visible par le client dans « Mes colis » ; aucun partenaire ne le voit ; l'épicier n'encaisse que
le reste à payer.

### 🤝 Phase 2B2 — remise directe au chauffeur, retour payé d'avance (v3.86.0)

**Remise directe** (« Je remets le colis au chauffeur », à l'étape Départ, **Orange Money
uniquement**) : pas d'épicier de départ, donc pas de tarif de dépôt ; la part CyberKELY se répartit
sur les deux lignes restantes (transport, épicier d'arrivée). Le client **pose le lieu de remise
sur la carte** (une lecture GPS ponctuelle propose le point, l'épingle se déplace au doigt), ajoute
un repère (120 caractères) et le téléphone que le chauffeur appellera. Distance lieu → épicier
d'arrivée : **une** demande OpenRouteService par la fonction serveur `navy-routes` (action
`handover`, appelée par la base seulement), repli vol d'oiseau + majoration. Aucune offre avant la
validation du paiement par l'opératrice ; le colis passe alors à « Chauffeur à trouver » et les
offres partent comme en 2B1 (zone ou couloir de l'épicier d'arrivée). Après acceptation : le
client voit nom, **photo du véhicule**, véhicule et **plaque** du chauffeur + « Appeler » ; le
chauffeur voit le lieu (lien carte), le repère et « Appeler le client ». **Preuve sans épicier** :
(1) **photo du contenu ouvert** prise dans l'appli (stockage privé `navy-documents`, chemin
`{client}/parcels/{colis}/contenu.jpg`, lisible par le client, le chauffeur de la course et
l'opératrice seulement ; **verrouillée après la remise** ; supprimée **30 jours après la fin du
colis** sauf litige ouvert par l'opératrice) ; (2) **droit de refus motivé** du chauffeur → le
client choisit « chercher un autre chauffeur » (le chauffeur qui a refusé ne reçoit plus ce colis)
ou « annuler » (avoir) ; (3) **double confirmation** : le client confirme « remis au chauffeur »
(ou scanne le QR du chauffeur), puis le chauffeur « j'ai le colis ». La suite est celle de 2A.
Hors ligne : commande et photo gardées puis envoyées avec le même identifiant ; confirmations,
refus et paiement exigent le réseau.

**Retour d'un colis non retiré** : « Retour à organiser » (après 7 jours) crée **tout seul un colis
retour** lié à l'original : expéditeur = destinataire, départ = épicier d'arrivée d'origine,
arrivée = épicier de départ d'origine (remise directe : l'expéditeur choisit l'épicerie de retour,
la plus proche du lieu de remise proposée par défaut). **Prix** = celui d'un colis en sens inverse
aux **tarifs actuels**, arrondi aux 100 Ar, **figé** à la création (ou au choix de l'épicerie).
**Payé d'avance** : avoir d'abord, puis Orange Money validé par l'opératrice ; notification avec un
lien vers le paiement (sans montant) ; tant que ce n'est pas payé, aucune offre ne part et le colis
reste chez l'épicier ; rappel au client après 24 h, alerte opératrice après 3 jours. Une fois payé :
dépôt confirmé d'office, circuit 2A, nouveau code de retrait donné à l'expéditeur. Quand le retour
quitte l'épicerie, le colis d'origine passe à « Renvoyé à l'expéditeur ». Si le destinataire vient
finalement retirer l'original avant le départ du retour, le retour est annulé (avoir). Écran
opératrice : filtre « Retours », état de paiement, lien vers le colis d'origine.

**Réglage « Majoration de la distance estimée »** (Réglages, aide ⓘ) : pourcentage ajouté au vol
d'oiseau quand la distance par la route manque (30 % par défaut, 0 à 150 %), lu par le devis
serveur et par l'estimation du téléphone ; un colis déjà commandé garde sa distance et son prix.

**Téléphone** : la copie locale des épiceries est remplacée à chaque réponse du serveur (une
épicerie supprimée ou fermée n'est plus proposée) ; les gestes gardés sur le téléphone pour un colis
terminé ou annulé sont retirés d'office (trace dans la console). **Sécurité** :
`delete_user_admin` n'est plus exécutable par `anon` et vérifie l'administrateur sur `auth.users`
(comme `navy_is_admin()`).

### 🗺️ Phase 2C1 — nouvelle carte vectorielle de Nosy Be (v3.87.0)

**Toutes les cartes NAVY** (Chauffeurs, Zones ×2, choix de l'épicerie, lieu de remise dans
Envoyer, Direction du chauffeur ×2, position de la boutique) passent par le même composant
`components/map/NavyMap.tsx`, **mêmes props qu'avant** : aucun écran n'a changé. Le décor devient
une **carte vectorielle** (MapLibre) dessinée à partir d'un **fichier de l'île entière**
(`/navy-ay/map/nosybe-<date>.pmtiles`, ~1,5 Mo, OpenStreetMap par Protomaps), servi par Cloudflare
avec l'appli. **Charte** (maquette validée) : mer vert-de-gris `#C7D9D2`, terre `#F1EEE6`, routes
blanches bordées `#CFC7B2`, petites rues dès que le fichier les contient (zoom 12), pistes et
sentiers en tirets fins, villages en capitales espacées, Hell-Ville plus gros ; jaune et anthracite
réservés aux zones, épingles et épiceries. Nord toujours en haut (ni rotation ni inclinaison), deux
doigts pour zoomer, un doigt déplace la carte et jamais la page ; « Ma position » = **une** lecture
GPS par appui. Attribution « © OpenStreetMap · Protomaps ».

**Hors ligne** : à la première carte NAVY ouverte en ligne, le téléphone **garde le fichier entier
une fois** (+ polices des noms) dans le cache `navy-map-<date>`. Cloudflare Pages ignore les
demandes par morceaux (`Range`) et renvoie le fichier entier : ce téléchargement unique (1,5 Mo)
sert à la fois à l'affichage et au hors-ligne (v3.87.1) ; un serveur qui accepte les morceaux est
lu par morceaux, avec le téléchargement complet en arrière-plan ; ensuite elle s'affiche **sans réseau**. `map-version.json` donne la date :
une nouvelle date remplace le fichier (anciens caches supprimés) ; l'ancien cache de morceaux
`navy-osm-tiles-v1` est supprimé ; le service worker ne purge jamais `navy-map-*` lors d'une mise à
jour de l'appli. Hors ligne sans fichier gardé : message clair, zones et points restent affichés,
la carte se rouvre seule au retour du réseau. **Secours** : sans WebGL (vieux téléphone) ou si le
moteur échoue au démarrage, bascule automatique sur l'ancienne carte Leaflet (`NavyMapLeaflet`,
inchangée) ; si aucun moteur ne se charge, un message remplace la carte sans casser la page.
Test manuel de la bascule : `sessionStorage.navy_map_force_leaflet = '1'` puis recharger.
Régénérer le fichier : `PROCEDURES-OUTILS.md` P28.

### 🧭 Phase 2C2 — accueil sur la carte et nouveau parcours client (v3.88.0)

**Rôle Client** : l'accueil `/navy` est la **carte plein cadre** (entre l'en-tête inchangé et la
barre du bas). **Une seule** lecture GPS à l'ouverture (jamais de suivi) ; refusée → Hell-Ville.
Point jaune « Vous », épiceries ouvertes en carrés, chauffeurs **disponibles** posés sur leur
**destination déclarée** (arrondie ~100 m ; la position en direct viendra en 2C3), compteur
« N chauffeurs disponibles sur l'île ». En bas : « Un colis / Un taxi / Mes courses » (les deux
derniers « Bientôt », une phrase d'explication) et le gros bouton « J'envoie un colis à… ». Les
autres rôles gardent leur accueil. « Envoyer » (`/navy/envoyer`) ouvre le même parcours ; l'ancien
formulaire en 6 étapes est retiré, **sa logique est reprise telle quelle** (mêmes fonctions serveur).

**Parcours** (panneaux en fondu par-dessus la carte, `prefers-reduced-motion` respecté) :
destinataire (sélecteur de contacts de Chrome Android, sinon saisie ; numéro remis au format
0XX XX XXX XX ; « Mes destinataires récents » tirés des colis envoyés) → reconnaissance
`navy_lookup_recipient` (**seulement le téléphone d'un partenaire validé** tant que la vérification
SMS 1C n'existe pas ; répond prénom + épicerie habituelle, jamais de nom de famille ni de
domicile ; 30 appels/heure/compte) → épicerie habituelle comme arrivée, sinon choix sur la carte →
**route** jaune bordée d'anthracite (fonction serveur `navy-routes`, action `path`, gardée par
paire ; trait droit pointillé sinon) et distance en grand ; toucher « Vous » déplace le départ,
toucher l'arrivée la change ; départ « dans la rue » (remise directe 2B2) ou « chez un épicier »
(le plus proche, distance à pied) → chauffeurs qui peuvent prendre le colis avec **leur prix** au
dessus de l'icône (part CyberKELY comprise), les autres grisés ; « Le moins cher » = mode
automatique ; **fiche du véhicule** (type, plaque, photo du véhicule, prénom, destination et trait
pointillé, prix détaillé, jamais le téléphone) → « Lui proposer mon colis » = « Je choisis mon
chauffeur » (30 s) ; « Je propose mon prix » dans « Autres façons de commander » → contenu (5
icônes, valeur, photo si remise dans la rue) → paiement → suivi. Le suivi (`/navy/colis/:id`,
mêmes liens) s'affiche par-dessus la carte avec le trajet, panneau repliable, **compte à rebours
circulaire de 30 s** pendant une offre.

**Mon épicerie de retrait** (`/navy/mon-epicerie`, menu en haut à droite, proposée après un
premier retrait) : table `navy_client_profiles` (chacun sa ligne seulement, RLS forcée).
**Hors ligne** : carte, épiceries, chauffeurs et destinataires récents gardés sur le téléphone ;
une commande préparée sans réseau part au retour avec le même id. **Secours Leaflet** : mêmes
éléments en rendu simple (route en trait, carrés, véhicules avec prix).

**Partager NAVY ay** (NAVY-CC-02, menu du compte, tous les comptes, site et appli) : partage du téléphone sinon panneau WhatsApp, SMS, copie, QR ; lien `/navy/p/<id>` pour un partenaire validé (parrainage), sinon `/navy`.

**Le jeu « La course »** (NAVY-CC-05, v3.162.0) : page publique `/jeu/`, sans compte, fichiers statiques de `frontend/public/jeu/` (pas de construction ; `jeu.js` se modifie directement), service worker propre (`jeu-<version>`, liste de fichiers et version contrôlées par `gameFiles.test.ts`, version posée par `npm run version:*`). Aucune table, aucune requête Supabase : circuits, photos, morceaux et records restent sur le téléphone. Deux entrées : « Jouer » dans le menu du compte, et la carte « En attendant votre colis » du suivi (expéditeur ou destinataire, jamais si un geste est attendu). Règles dans `utils/gameRules.ts` : jamais proposé à un chauffeur validé disponible, en course ou dans un état inconnu, car ouvrir `/jeu/` ferme la page qui envoie sa position. Commandes de test `window.__k` sur `localhost` seulement.

### 🛵 Phase 2C3 — la carte vivante (v3.89.0)

**Positions des chauffeurs (décisions 49, 50)** : tant qu'un chauffeur est « Disponible » (non
expiré) **ou** a une course acceptée (jusqu'à la remise à l'épicerie d'arrivée), **et** que NAVY ay
est ouverte à l'écran, son téléphone envoie sa position toutes les **30 s**
(`NavyDriverLiveSync`, monté sur toutes les pages NAVY) ; arrêt immédiat sur « Pas disponible », à
l'expiration, en arrière-plan ou sur refus du serveur. Table `navy_driver_positions` : **une ligne
par chauffeur, écrasée**, sans historique, aucune règle ni droit client (écriture par
`navy_report_position`, réservée au chauffeur lui-même ; appel à moins de 10 s ignoré ; lignes
effacées sur « Pas disponible » et par la tâche `navy-positions-purge` toutes les 5 min).
Lecture : `navy_live_drivers()` (tout compte connecté) = chauffeurs disponibles, position de moins
de **2 min** **arrondie à ~200 m** (grille 0,0018°), **jamais à moins de 800 m** (rayon de 800 à 1 200 m, variable à chaque disponibilité) du point où il s'est
déclaré disponible (il apparaît alors sur sa destination) ; **position exacte** seulement pour
l'expéditeur et les deux épiciers d'une course qu'il a acceptée. Sans position récente : icône
blanche à bord pointillé sur la destination déclarée (« position non suivie »). Le téléphone du
client relit toutes les 30 s pendant que la carte est affichée.

**Mouvement simulé (`utils/liveMotion.ts`, testé)** : entre deux positions, l'icône avance le long
de l'itinéraire du chauffeur à la vitesse mesurée (sinon 15 km/h), rejoint le vrai point en 2,5 s
sans saut, s'arrête 30 s après la dernière position, devient **grise** (« position incertaine »)
après 2 min, disparaît après 5 min. Les véhicules sont une **couche de points** de la carte
(images dessinées une fois, source GeoJSON mise à jour ~20 fois/s), avec une liste de boutons
cachée pour le clavier. Fiche : **Vitesse** et **De vous** en plus.

**Suivi d'une course (`ParcelMapFrame`)** : position exacte du chauffeur, **caméra qui suit**
(approche : véhicule + départ ; trajet : véhicule + arrivée ; zoom jusqu'à 17), pause au geste
(glisser, pincer, molette, boutons de zoom), bouton **« Recentrer »**, reprise seule **6 s** après le
dernier geste ; remise dans la rue : bandeau **« Sortez maintenant »** sous 300 m (vibration).

**Obstacles (décisions 52 (2), 55 (2))** : table `navy_map_obstacles` (travaux, route inondée,
passage fermé, autre ; point ou passage ; début, fin). Chauffeur : « Signaler un obstacle » sur
« Ma direction » (proposé, notification à l'opératrice, invisible des autres avant validation).
Opératrice : **Zones → onglet « Obstacles »** (`?onglet=obstacles`) : tracer un passage ou poser un
point, motif, durée (1 h … 1 semaine ou date précise, 90 jours au plus), valider / refuser les
signalements, modifier, supprimer. Affichage sur **toutes** les cartes NAVY (trait hachuré rouge +
pictogramme), disparition automatique à la fin ; alerte sur le panneau route si un obstacle est sur
le trajet. Itinéraires calculés ensuite par `navy-routes` : `avoid_polygons` (30 m autour d'un
point, 15 m de part et d'autre d'un passage), nouvel essai sans eux si aucune route ne contourne.
Oubli 7 jours après la fin (`navy-obstacles-purge`).

### 📱 Phase 3B — l'appli Android en arrière-plan (v3.91.0, appli 1.1.0)

**Position écran éteint (décisions 25, 48 (5), 49, 50)** : dans l'appli Android **1.1.0 et plus**,
pour un **chauffeur validé**, un **service Android au premier plan** (`LocationService`, code natif
de `navy-android/`) envoie la position **toutes les 30 s** (**60 s** si la batterie est sous 20 % et
ne charge pas) directement à `navy_report_position`, en HTTPS, avec la session du compte : rien ne
dépend du JavaScript de la page, qu'Android fige écran éteint. Il tourne **seulement** quand le
chauffeur est « Disponible » (non expiré) ou a une course en cours, et s'arrête **aussitôt** quand
le serveur refuse une position (« Pas disponible », expiration, fin de course, immobilité) ou
quand la page l'arrête (déconnexion, « Pas disponible » à l'écran). **Notification permanente** :
« NAVY ay : votre position est partagée » + « Disponible » / « Course en cours », bouton
**« Pas disponible »** (appel direct de `navy_set_driver_status`). **Un seul émetteur à la fois**
(`positionEmitter`) : le service natif dans l'appli 1.1.0+, la page elle-même sur le site et dans
l'appli 1.0.0 (écran allumé seulement, comme en 2C3). `NavyDriverLiveSync` reste le point
d'entrée commun. Serveur inchangé pour l'arrondi 200 m, la zone protégée et l'absence d'historique.

**Session partagée page / appli** : le service natif peut renouveler lui-même la session (5 min
avant l'expiration d'une heure) ; la page la relit alors dans l'appli (relais de stockage de
`lib/supabase.ts`, actif **uniquement** dans l'appli 1.1.0+) : un seul jeton de
renouvellement en circulation, jamais rejoué (Supabase révoquerait la session).

**Arrêt après immobilité (décision 56 (7))** : `navy_driver_positions.still_since` (+ point
d'immobilité) ; bouger de plus de **150 m** (ou redevenir disponible, « Toujours disponible ? »)
relance le compteur. `navy_tick` → `navy_stop_idle_drivers()` passe « Pas disponible » un chauffeur
disponible **sans course** immobile depuis **`navy_settings.idle_stop_minutes`** (60 par défaut,
15 à 480, **Réglages** de l'opératrice), efface position et trajet, et le notifie
(« Vous étiez immobile depuis 1 h : vous n'êtes plus disponible. » → « Ma direction »). **Jamais
pendant une course.** L'expiration de 3 h reste en place.

**Notifications Firebase (décision 25)** : projet Firebase `navy-ay` (plan gratuit Spark). Jetons
dans **`push_fcm_tokens`** (un par appareil ; RLS forcée ; écriture par `push_fcm_register` /
`push_fcm_forget`, le compte lui-même, `anon` sans droit), enregistrés à la connexion et à chaque
renouvellement, oubliés à la déconnexion. `send-push` envoie **aussi** par **FCM HTTP v1** (secret
de fonction `FCM_SERVICE_ACCOUNT`) ; jeton invalide effacé. `notify_users` / `navy_notify` :
mêmes signatures ; une offre porte désormais son colis (`/navy/offres?colis=<id>`). Dans l'appli,
**pas d'abonnement Web Push** (aucun doublon).

**Course façon appel entrant (décision 56 (2))** : pour une offre, `send-push` vérifie que le
destinataire détient **vraiment** une offre vivante pour ce colis (jamais un client), puis l'appli
affiche une **alerte plein écran** (écran allumé même verrouillé), **sonnerie en boucle + vibration**
jusqu'à l'échéance, **30 s au plus**, boutons **« Accepter »** (ouvre `/navy/offres?colis=…&reponse=accepter`,
même chemin que le bouton de l'écran Offres) et **« Refuser »** (`navy_refuse_offer`). Offre prise
par un autre, annulée ou expirée : vérification toutes les 3 s, sonnerie arrêtée, alerte fermée.

**Écran guidé (décision 56 (6))** : `/navy/reglages-appli`, ouvert **seul** au premier lancement
d'un chauffeur validé (et si une autorisation est retirée plus tard), accessible par le menu du
haut à droite (« Réglages de l'appli »). Cinq étapes, une par écran, cochées une fois faites :
notifications, position **« Toujours »**, alerte plein écran, **économie de batterie** (consignes
Tecno, Infinix, Itel, Samsung, Xiaomi + bouton « Lancement automatique »), **test final** (écran
éteint 2 min → « Nous avons reçu X positions sur Y »).

**Site** : bandeau **« Installez l'appli NAVY ay pour recevoir les courses écran éteint »** pour un
chauffeur validé hors de l'appli, masquable 7 jours (l'appli reste conseillée, pas obligatoire).

**Finitions** : barre du bas NAVY, un libellé **sur une ligne** de 360 à 430 px (« Envoyés »,
« À retirer » ; 10,5 px pour la barre à 6 boutons de l'opératrice) ; menu du haut à droite NAVY
dédié (une ligne par entrée, sans « Sauvegarde Cloud » ni installation PWA ; « Installer l'appli
NAVY ay » vers `/navy/app` sur le site) ; pages Version et Paramètres ouvertes depuis NAVY aux
couleurs NAVY. Autres modules inchangés. Appli : `android.minWebViewVersion` = 87 (page
« Mettez à jour Android System WebView » sur un vieux téléphone).

---

## MODULE — SCAN DE TICKET DE CAISSE (flux Transactions, Phases 1 + 2) — v3.26.0

### 📍 Pages / composants concernés
- `AddTransactionPage` — bouton **« Scanner un ticket »** (dépenses ponctuelles uniquement)
- `components/Receipt/ReceiptScanButton` — flux capture → OCR → décision
- `components/Receipt/ReviewReceipt` — écran de relecture/correction (« correction si doute »)
- `components/Receipt/ReceiptItemsCard` — carte « Articles du ticket » sur `TransactionDetailPage`
- `netlify/functions/ocr-receipt.ts` — **Phase 2** : OCR cloud Google Vision (clé serveur cachée)

### 🎯 Objectif
Photographier un ticket de caisse pour créer **automatiquement** une dépense (montant = total du
ticket) avec le détail des articles, **sans rien retaper**.

### 🔀 Deux moteurs OCR + bascule automatique (Phase 2, v3.26.0)
- **En ligne → Google Cloud Vision** (haute précision), via la **Netlify Function**
  `/.netlify/functions/ocr-receipt`. La **clé `GOOGLE_VISION_API_KEY` reste CÔTÉ SERVEUR**
  (jamais dans le bundle client ni le dépôt).
- **Hors-ligne** (ou **échec / timeout / quota** Vision) → **repli automatique Tesseract.js**
  (Phase 1, 100 % local, gratuit, assets précachés). **Jamais de blocage** utilisateur.
- Point d'entrée unique `ocrService.recognize()` ; le moteur réellement utilisé est tracé dans
  `transaction_receipts.ocr_engine` (`google_vision` | `tesseract`).

### 🔄 Flux complet
1. `/add-transaction` (dépense) → **« Scanner un ticket »** ouvre la caméra arrière
   (`<input type="file" accept="image/*" capture="environment">`, repli galerie).
2. **Pré-traitement** en mémoire (downscale ~1500 px + niveaux de gris) — **aucune image stockée**.
3. **OCR** (`ocrService.recognize`) : en ligne → `recognizeOnline` (Netlify Function Vision,
   `withTimeout` 12 s) ; hors-ligne ou échec → `recognizeOffline` (Tesseract `fra`, cœur WASM
   `simd-lstm` + `fra.traineddata.gz` servis depuis `/public/tesseract`, **précachés par le SW**).
4. **Parsing** pur (`receiptParser.parseReceipt`, **commun aux deux moteurs**) : fournisseur, lignes
   (libellé/quantité/prix), total (TOTAL/NET/À PAYER sinon Σ lignes), exclusions (TVA, rendu, dates,
   paiement), confiance.
5. **Décision** : confiance ≥ **seuil propre au moteur** (`confidenceThresholdFor` :
   Tesseract `0,75` prudent, Vision `0,60` car texte propre) **ET** cohérent (Σ lignes ≈ total) →
   **insertion directe** ; sinon **écran de relecture/correction**.
6. **Création** : `transactionService.createTransaction` (type `expense`, montant = total) puis
   `receiptService.saveReceipt` (en-tête + lignes + `receipt_md`, `ocr_engine` réel). Navigation vers le détail.

### 🗄️ Tables Supabase (miroir Dexie v17)
- `transaction_receipts` (en-tête : supplier, **receipt_md** = seule trace, ocr_engine, ocr_confidence)
- `transaction_items` (lignes : label, quantity, unit_price, line_total, sort_order)
- RLS : `user_id = auth.uid()` (select/insert/update/delete). Offline-first : Dexie d'abord, sync
  Supabase **idempotente** (id client, `upsert onConflict:'id'`, rejeu `ignoreDuplicates`).

### ✏️ Édition (TransactionDetailPage → carte « Articles du ticket »)
Corriger un prix, modifier/supprimer/ajouter une ligne → `receiptService` **recalcule le total ET
ajuste le solde du compte**. « Voir le ticket » affiche le markdown conservé.

### ❌ Ce qui N'est PAS le comportement attendu
- ❌ Aucune **image** n'est conservée (ni base, ni Dexie) — seule la trace markdown `receipt_md`.
- ❌ Pas de nouveau module ni d'entrée switcher : c'est une **brique du flux Transactions**.
- ❌ La catégorie suggérée n'est **jamais bloquante** (toujours modifiable).

---

## MODULE BUDGET (cœur) · DICTÉE VOCALE · Phase 1, v3.112.0 (DICTEE-CC-01)

**Ce que ça fait.** On appuie, on parle (« Taxi de Hell-Ville à Ambatoloaka, 5 000 ariary »), la
transaction est enregistrée. C'est une **brique du module budget** (`bazarkely`) : aucune entrée de
sélecteur, aucun onglet de navigation. Code : `frontend/src/modules/dictee/`.

**Entrées.** Appui long sur l'icône de l'appli, raccourci « Dicter une dépense » (`/dicter?auto=1`,
premier des `shortcuts` du manifeste : l'enregistrement démarre seul si le micro est déjà autorisé) ;
bouton micro flottant sur `/dashboard` et `/transactions` ; bouton « Dicter » à côté de « Scanner » dans
`AddTransactionPage`. La route `/dicter` est dans `BudgetAccessRoute` et chargée à la demande.

**Décisions de Joël (ne pas rouvrir).** Français, malgache ou mélange : **l'audio lui-même part à l'IA**
(pas de reconnaissance vocale du téléphone). Plusieurs opérations dans une dictée = plusieurs
transactions. Dépenses, revenus et transferts entre comptes. Catégorie choisie **uniquement** parmi les
11 `TransactionCategory`, sinon la ligne est « en doute ». Pas de réponse parlée, un message à l'écran.

**Décision sûr / doute** (`utils/decision.ts`). Une ligne est **sûre** si confiance ≥ 0,85, montant > 0,
aucun doute, catégorie présente (dépense et revenu) et comptes reconnus (transfert : les deux).
- Tout est sûr : **enregistré directement**, message « Taxi, 5 000 Ar, Espèces : enregistré » (ou « 3
  transactions enregistrées, 8 000 Ar ») avec **« Annuler » pendant 8 s** (suppression, solde rétabli).
- Seul le compte manque : **feuille « Sur quel compte ? »**, une seule fois pour toutes les lignes ; le
  compte le plus utilisé pour la catégorie sur 90 jours de transactions locales est en tête et
  présélectionné (repli : compte par défaut, puis premier). Un toucher choisit et enregistre.
- Sinon : **un seul écran récapitulatif** (texte entendu en haut, chaque ligne modifiable, doutes en
  français simple, « Tout enregistrer », « Supprimer la ligne »). Rien n'est enregistré avant ce toucher ;
  quitter l'écran garde la dictée.

**File locale** (Dexie `pendingDictations`, base v19, jamais synchronisée, jamais dans `syncQueue`).
Tout enregistrement y passe d'abord : `waiting → processing → needs_review → done`, ou `failed`
(tentatives + 1, attente croissante, 5 au plus), ou retour `waiting` sur 401 (reprise au prochain
`SIGNED_IN`). Une dictée à la fois (verrou). Déclencheurs : juste après l'enregistrement, démarrage
(+8 s), `SIGNED_IN`, retour du réseau (`modules/dictee/demarrage.ts`, même style que l'écriture
automatique des SMS). Sans réseau : « Pas de réseau. Dictée gardée, elle sera traitée dès le retour du
réseau. » et compteur « 1 dictée en attente » (page et bouton flottant) ; une dictée à vérifier s'ouvre
depuis ce compteur. **La voix est effacée dès qu'elle est comprise** ; une dictée enregistrée ne garde que
son id, son statut et ses identifiants de transactions pendant 7 jours.

**Enregistrement rejouable.** Les identifiants de toutes les transactions prévues et des lignes
`transaction_dictations` sont **écrits dans la file avant toute création** : une coupure au milieu rejoue
les mêmes identifiants, jamais de doublon. Dépense / revenu : `createTransaction(userId, data, { id })`
(chemin multi-devise d'`AddTransactionPage`, note `Dictée : « … »`). Transfert : `createTransfer` avec
identifiants imposés (option additive, upsert) puis frais exactement comme `TransferPage`. Dates :
une dépense dite à 01 h à Antananarivo reste sur le bon jour (`utils/dates.ts`).

**Serveur.**
- Fonction Cloudflare Pages `frontend/functions/api/dictee-depense.ts` (`POST`, jeton Supabase
  **obligatoire**, vérifié par `/auth/v1/user`). Erreurs : 401, 413 (> 60 s ou > 4 Mo), 415 (format
  refusé : le téléphone convertit en WAV 16 kHz mono et réessaie), 503 (`ai_not_configured`), 504
  (25 s), 502 (erreur, quota ou réponse mal formée). Le téléphone **garde l'enregistrement** dans tous
  les cas non-200. Consigne en français (ariary, nombres malgaches, francs/fmg = doute, dates relatives
  dans `Indian/Antananarivo`, compte seulement s'il est nommé). Sortie validée côté serveur. `rules` et
  `examples` déjà acceptés (vides en phase 1, remplis en phase 3).
- Variables du projet Cloudflare Pages (noms seulement) : `GEMINI_API_KEY` (secret), `GEMINI_MODEL`
  (défaut `gemini-3.5-flash-lite`), `SUPABASE_URL`, `SUPABASE_ANON_KEY` (repli sur les valeurs publiques
  du dépôt).
- Table `transaction_dictations` (migration `20261028213000_transaction_dictations.sql`) : une ligne par
  transaction dictée (texte entendu, ligne de l'IA avant modification, modèle, heure). RLS activée et
  forcée, chacun ne voit et n'écrit que ses lignes, `anon` sans aucun droit, `TRUNCATE` retiré.
  Effacée avec sa transaction (cascade). Rejeu hors ligne par `syncQueue` (`transaction_dictations`).

**Doutes typés (v3.112.2, DICTEE-CC-02).** Chaque doute est `{ kind, text }` avec `kind` parmi `compte`,
`montant`, `categorie`, `type`, `date`, `autre` (schéma de sortie imposé à Gemini). Une ligne dont les
seuls doutes sont de type `compte` est traitée **comme un compte manquant** : feuille « Sur quel
compte ? », jamais le récapitulatif. Les résultats déjà gardés au format phase 1 (simples phrases) restent
lus : une phrase qui ne parle que du compte compte comme `compte` (`utils/doutes.ts`). Compte ambigu (deux
comptes espèces pour « en espèces ») : aucun compte deviné, l'IA renvoie `accountCandidates` et la feuille
les met **en tête** (« Correspond à ce que vous avez dit »). Un compte dit une seule fois en début ou en fin
de liste vaut pour **toutes** les lignes sans compte propre. Un compte proposé qui n'existe plus au moment
de vérifier est traité comme manquant (feuille).

**Dictées en attente (v3.112.2).** Badge sur le bouton micro flottant, sur le bouton « Dicter »
d'`AddTransactionPage` et en haut de `/dicter` : nombre de dictées `waiting + processing + needs_review +
failed` (hook `usePendingDictations`, Dexie `liveQuery`, utilisateur courant seulement). Neutre tant
qu'elles attendent, **ambre** dès qu'une est « À vérifier » ou en échec, masqué à zéro. Lecteur d'écran :
« 2 dictées en attente, dont 1 à vérifier ». Le badge ouvre la liste.
- Liste `/dicter/attente` (dans `BudgetAccessRoute`), atteinte par le badge, par `/dicter` et par le menu
  utilisateur (« Dictées en attente »), **pas** par la barre du bas. Une carte par dictée, la plus récente
  en haut : *En attente du réseau* (date, durée, « Écouter », « Supprimer » avec confirmation) ;
  *En cours…* ; *À vérifier* (texte entendu, lignes proposées, « Vérifier et enregistrer » qui ouvre la
  feuille ou le récapitulatif) ; *échec* (raison en français simple, nombre d'essais, « Réessayer » qui
  relance tout de suite sans attendre le délai, « Supprimer »). Les dictées terminées ne sont pas listées.
  « Tout réessayer » en haut quand le téléphone est en ligne et qu'au moins une attend ou a échoué. Aide ⓘ
  repliée. Liste vide : « Aucune dictée en attente ».
- Robustesse : dictée faite sans personne connectée gardée et **adoptée uniquement par la dernière personne
  connectée sur ce téléphone** (identifiant gardé en local à chaque connexion, clé
  `bazarkely_dictee_dernier_utilisateur`, `utils/proprietaire.ts`). Si quelqu'un d'autre se connecte, elle
  reste en attente, n'est **jamais** traitée et apparaît à part (« Dictées d'une autre session ») avec
  « Supprimer » seulement, sans lecture de l'audio. Dictée d'un autre compte jamais traitée ni montrée ;
  `processing` depuis plus de 2 min remis en `waiting` (même hors ligne, à l'ouverture de la liste) ; un
  enregistrement commencé reprend avec ses identifiants figés ; audio de plus de 30 jours signalé, **jamais**
  supprimé automatiquement.

### ❌ Ce qui N'est PAS le comportement attendu
- ❌ Aucune dictée jamais comprise supprimée sans le toucher « Supprimer » confirmé.
- ❌ Aucune voix gardée après compréhension, ni sur le téléphone ni sur le serveur.
- ❌ Aucune catégorie inventée hors des 11 ; aucun compte deviné s'il n'a pas été nommé.
- ❌ Jamais d'enregistrement d'une ligne en doute sans le toucher « Tout enregistrer ».
- ❌ Pas d'entrée de sélecteur de module ni d'onglet : c'est une **brique du module budget**.

---

## 🔁 TRANSVERSE — SYNCHRO DESCENDANTE (suppressions serveur) — v3.77.0

**S'applique à tous les modules ci-dessus qui lisent en offline-first.** Le cache local ne se
contentait plus d'être en retard : il gardait indéfiniment des lignes que le serveur n'avait plus.

- **Comportement attendu** : après chaque rafraîchissement **en ligne** d'un store, ce qui a disparu
  côté serveur disparaît aussi de l'appareil, sans action de l'utilisateur et sans écran dédié.
- **Jamais de suppression sèche** : la ligne est déplacée dans le store `syncQuarantine`
  (base Dexie v18) avec sa copie complète. `restoreFromQuarantine('<store>:<id>')` la remet en place
  (console uniquement, `window.bazarkelyRestoreFromQuarantine`).
- **Portée** : `transactions`, `accounts`, `budgets`, `goals`, `recurringTransactions`,
  `personalLoans`, `loanRepayments`, `loanInterestPeriods`.
  **Hors périmètre** : module Gestion Eau (qui a son propre mécanisme de *tombstones*, voir
  `modules/gestion-eau/services/eauSync.ts`), tables famille, reçus, notifications.
- **Point d'entrée unique** : `lib/syncReconcile.ts` → `reconcileStore()`. **Ne jamais dupliquer**
  la logique de comparaison dans un service.
- **Cinq protections** (P1 file d'envoi tout statut, P2 création < 60 s, P3 réponse incomplète,
  P4 réponse serveur vide, P5 cascade prêts → remboursements/périodes) : détail et raison d'être
  dans `CLAUDE.md`, section « Synchro descendante : les suppressions serveur ».
- **Lectures paginées** (`.range()` par 1000) : sans cela Supabase s'arrête silencieusement à 1000
  lignes et une absence n'est plus interprétable.

### Extension v3.78.0 — comptes et budgets enfin concernés

Jusque-là, `accountService.getAccounts` et `budgetService.getBudgets`/`getUserBudgets` rendaient la
copie locale **sans jamais relire Supabase** : la réconciliation y était branchée mais **dormante**
(preuve mesurée : 8 comptes locaux contre 7 côté serveur). Ces trois lectures suivent désormais le
motif `transactionService` — retour local immédiat, puis `refreshAccountsFromSupabase` /
`refreshBudgetsFromSupabase` en arrière-plan, **dédoublonné** (un seul rafraîchissement en vol).
La réconciliation des stores `accounts` et `budgets` est donc **active**.

---

## 🔁 TRANSVERSE — SOLDES PAR MOUVEMENTS — v3.78.0

**Qui touche à un solde de compte ?** Un seul point d'entrée :
`accountService.applyBalanceMovement(accountId, userId, delta, { kind, sourceTransactionId })`.

| Appelant | Ce qu'il envoie |
|---|---|
| `transactionService` (création, restitution à la suppression, transfert ×2) | le montant de l'opération |
| `TransactionDetailPage` (changement de compte + annulations) | l'écart, et son inverse en cas d'échec |
| `AccountDetailPage` (saisie manuelle) | `saisi − affiché au début de l'édition`, `kind: 'ajustement'` |
| `receiptService` (recalcul du total d'un ticket) | le delta du recalcul |
| `accountService.createAccount` | **seul** endroit qui envoie encore un solde : la valeur initiale |

Côté serveur : table `account_balance_movements` + fonction `apply_balance_movement`, idempotente
par id de mouvement. Détail du mécanisme, garanties RLS et règles pour tout futur code : `CLAUDE.md`,
section « Soldes : toujours un MOUVEMENT, jamais une valeur absolue ».

`syncManager` rejoue les mouvements avec **l'id d'origine**, ne réessaie pas les refus définitifs
(compte d'autrui, compte inexistant) et **retire le solde** des anciennes opérations
`accounts`/UPDATE qui en portaient encore un.

---

## NAVY ay — Phase 3C : mise à jour de l'appli Android (v3.92.0, appli 1.2.0)

Décision 59 : une appli déjà installée ne ressemble **jamais** à une première installation.

- **Vérification** (`services/navyAppUpdate.ts`, appli seulement) : au lancement et au retour au premier plan (6 h au plus entre deux vérifications automatiques), plus « Vérifier maintenant ». `version.json` lu sans cache, comparé au `versionCode` Android de l'appli (`App.getInfo().build`).
- **Affichage** : bandeau NAVY en haut (« Mise à jour disponible : X (vous avez Y) », « Ce qui change », « Mettre à jour », ⓘ, masquable 24 h), pastille rouge sur le bouton du menu et sur l'entrée « Mise à jour ». Jamais sur le site web ni pour une appli à jour. `minimum_version` plus récent que l'appli = écran bloquant (inactif tant que `1.0.0`).
- **Appli 1.2.0+** (`NavyUpdater.java`) : téléchargement dans le dossier privé de l'appli avec progression et « Annuler », contrôles (adresse = Release `navy-android-vX.Y.Z` du dépôt, redirections GitHub seulement ; SHA-256 de `version.json` ; paquet `com.cyberkely.navyay` ; `versionCode` supérieur ; même certificat quand Android le dit), puis écran de mise à jour d'Android par `FileProvider`. Première fois : écran NAVY qui explique l'autorisation, page Android « applis inconnues », reprise automatique au retour. Après : `PackageReplacedReceiver` efface le fichier, notification « NAVY ay est à jour », et la page affiche une fois « NAVY ay est à jour (X) ».
- **Appli 1.1.0** : même bandeau (affiché par le site), écran d'explication puis ouverture du fichier de la Release dans Chrome. Sert une seule fois, pour passer à 1.2.0.
- **Page `/navy/app`** : dans l'appli, mise à jour seulement ; dans Chrome Android, carte « Vous avez déjà NAVY ay ? » (lien `intent://auth-callback?navy_open=update…`, repli `?appli=absente`) avant « Première installation » ; ordinateur et iPhone : « L'appli NAVY ay existe pour Android ».
- **Page « Mise à jour »** (partagée) : depuis NAVY ou dans l'appli, « Site : 3.92.0 » et « Appli Android : X » ; dans l'appli, l'état de l'appli remplace « Mode navigateur ». Budget, Eau, Construction : inchangés.
- **Rapport automatique** : échantillons toutes les 5 min pendant le partage de position (batterie, charge, écran, économie de batterie, positions acceptées ; jamais de coordonnées), gardés 48 h. « Envoyer mon rapport » (Réglages de l'appli) et envoi seul à « Pas disponible » si 20 min écran éteint ou plus. Table `navy_app_reports` (RLS forcée, écriture par `navy_app_report_submit` pour soi seul, lecture par le compte et les opératrices, purge 90 jours).
- **Carte vivante** : une position de précision > 100 m ne met à jour que l'heure du dernier signal (`at`) ; position, vitesse et mouvement simulé restent ceux de la dernière position utilisable (`fix_at`, `fix_age_s`). Même règle dans `liveMotion.ts` (`isImpreciseFix`) et dans le service natif (pas de vitesse transmise).
- ⚠️ `REQUEST_INSTALL_PACKAGES` : à retirer d'une future version Play Store (mise à jour par le Store).
- **Correctifs vus sur le téléphone de Joël** :
  - v3.92.1 : juste après une mise à jour, l'écran guidé s'ouvre sur le réglage qu'Android a remis à zéro (`stepAfterUpdate`) ;
  - v3.92.2 : « Vérifier maintenant » et chaque retour au premier plan relisent `version.json` (lectures automatiques à moins de 20 s fusionnées), avec l'heure de la dernière vérification et « Vérification impossible » sans réseau ;
  - v3.92.3 : la mise à jour est aussi reconnue par le `versionCode` Android gardé sur le téléphone (`navy-app-last-version-code`, `wasUpdatedSince`), et un **bandeau de rappel** (`NavyFullScreenReminder`) reste sur tous les écrans NAVY d'un chauffeur validé tant que l'alerte plein écran est désactivée.
- ⚠️ **L'alerte plein écran est remise à zéro par Android à chaque mise à jour hors Play Store** (constaté deux fois sur le téléphone de Joël). **Play Protect** peut bloquer une nouvelle version jamais vue (« n'a jamais vu d'appli de ce développeur ») : réessayer passe en général ; voies durables dans `RAPPORT-PHASE-3C.md`.

## MODULE PUDi (priorisation du PUDi de Nosy Be 2026-2040) · Phase 1, v3.93.0

Consultation publique des parties prenantes du PIC3 (GIHTNB facilitateur) : 52 programmes, 11 secteurs. Ouverture
jeudi 22/10/2026, clôture lundi 26/10/2026 20 h (heure de Madagascar, réglage serveur `pudi_settings.cloture_at`).

**Entrée légère séparée** (même dépôt, même déploiement, même domaine, même projet Supabase, même session Google) :
- `frontend/pudi/index.html` → `dist/pudi/index.html` (2ᵉ entrée de `build.rollupOptions.input`). N'importe **rien** de
  l'hôte : ni bundle principal, ni `registerSW.js`, ni `sw-custom` (le greffon `pudiEntry()` de `vite.config.ts` retire
  manifeste et enregistrement du SW injectés par vite-plugin-pwa ; il réécrit aussi /pudi/* en dev et en preview).
- Code : `frontend/src/modules/pudi/` (imports permis : fichiers PUDi, react, react-dom, react-router-dom,
  `@supabase/supabase-js` en import **dynamique** seulement ; icônes lucide recopiées dans `composants/Icones.tsx`).
  Dossiers internes `composants/` et `appels/` (et non components/services) pour que le contrôle d'isolation par grep reste vide.
- Tailwind dédié : `src/modules/pudi/pudi.css` (`@config "../../../tailwind.pudi.config.js"`), charte PIC.
- SW propre `public/pudi/sw.js` (portée `/pudi/`, écrit à la main) : coquille en cache à l'installation, navigations
  réseau d'abord (3 s) puis coquille, `/assets/*` et `/pudi/*` en « périmé puis revalidé », Supabase jamais en cache.
  Le SW de l'hôte exclut `/pudi` de sa navigation (`denylist`) et `pudi/**` de son précache (`globIgnores`).
- Routage production : `functions/pudi/_middleware.ts` (Cloudflare) sert `/pudi/` en 200 pour toute route sans
  extension ; filets `_redirects` et `netlify.toml` avant le repli `/*`.
- `manualChunks` en forme fonction (mêmes groupes) : React, son runtime JSX et l'aide de préchargement de Vite restent
  dans `vendor` ; sinon /pudi chargeait `state` et `vendor-supabase`.

**Serveur** (migration `supabase/migrations/20261021000000_pudi_phase1.sql`) : 10 tables `pudi_*`, RLS activée et
forcée, **aucune** règle ni droit de table pour `anon` / `authenticated` : tout passe par des fonctions SECURITY DEFINER
(`pudi_etat`, `pudi_ping`, `pudi_mon_vote`, `pudi_soumettre_vote`, `pudi_resultats`). Téléphone jamais stocké en clair
(HMAC avec le secret Vault `pudi_phone_pepper`). Un vote par compte Google, modifiable jusqu'à la clôture ; un numéro déjà
utilisé par un AUTRE compte est refusé (renvoyé `{erreur: 'PUDI_NUMERO_DEJA_UTILISE'}` et journalisé dans `pudi_refus`).
Avant publication (`publie = false`) : découverte et préparation ouvertes, envoi fermé sauf admin (`est_test = true`,
effacé à la publication, phase 2).

**Côté client** : brouillon `localStorage pudi_brouillon_v1`, provenance `?c=` dans `pudi_canal` (gardée à travers la
connexion Google, envoyée en `p_canal`), `pudi_etat` lu par simple `fetch` (jeton de la session partagée s'il existe),
les autres appels par le client Supabase chargé à la demande (page Envoyer, Résultats). Règles pures testées :
`utils/regles.ts`, correspondance des erreurs : `utils/erreurs.ts`.

**Hôte** (ajouts conditionnés à l'id `pudi`) : entrée « PUDi » du sélecteur pour tout compte connecté jusqu'au
28/01/2027 (`PUDI_VISIBLE_UNTIL`, `moduleAccess.ts`) ; ouverture en navigation pleine page (`window.location.assign('/pudi/')`) ;
`pudi` n'est **jamais** module actif ni `lastModule` (local ou compte : gardes dans `writeLocalLastModule`,
`queuePreferencesPatch`, `pickStartModule`).

### PUDi · Phase 2, v3.94.0 : administration

**Serveur** (migration `supabase/migrations/20261021100000_pudi_phase2.sql`) : 17 fonctions `pudi_admin_*`
SECURITY DEFINER, chacune vérifie l'appelant (`pudi_exiger_admin()` → `PUDI_ADMIN_REQUIS`) ; aides
`pudi_exiger_admin` et `pudi_journaliser` non exécutables par `anon` / `authenticated`. **Seul Joël** (`is_joel()`)
nomme les organisateurs (`pudi_admin_set_admin`), publie (`pudi_admin_set_publie`, qui supprime les votes de test) et
purge (`pudi_purger`). Toute action est inscrite dans `pudi_journal`. Purge planifiée par pg_cron (tâche `pudi-purge`,
28/01/2027 00 h 05 heure de Madagascar). Listes de numéros des partenaires : transformées en empreintes à l'arrivée,
jamais stockées en clair. Libérer un numéro masque le vote qui le détenait (motif obligatoire).

**Client** (toujours dans `frontend/src/modules/pudi/`, aucun fichier hôte importé) :
- `/admin` (Suivi, Votes, Refus, Canaux, Paramètres, Journal) : chunk chargé à la demande (`pages/admin/`), jamais
  téléchargé par un visiteur ; garde = `pudi_etat().est_admin` lu avec la session, indicateur tant que non résolu.
- `jspdf` (synthèse PDF, `appels/pdf.ts`) et `qrcode` (QR 1024 px, `appels/qr.ts`) en imports dynamiques, chunks séparés.
- Exports CSV (`utils/exports.ts`) : UTF-8 avec BOM, `;`, heure de Madagascar, jamais d'e-mail ni de numéro (textes libres
  nettoyés, cellules « formule » neutralisées). Synthèse (`utils/synthese.ts`, pure) partagée par le PDF et le CSV.
- Résultats : aperçu « avec les votes de test » pour les organisateurs (`pudi_admin_resultats_apercu`) ; « Synthèse
  provisoire (PDF) » avant la clôture (organisateurs), « Télécharger la synthèse (PDF) » pour tous après.
- **Logo PUDi = sélecteur de modules** (comme le logo de l'hôte) : bascule la barre du bas en rangée des autres modules
  du compte (`utils/modulesCompte.ts`, réécriture pure de `resolveAccessibleModules`, testée), navigation pleine page ;
  code et client Supabase chargés au premier toucher.
- **Menu en haut à droite** (`composants/MenuCompte.tsx` + panneau `MenuPanneau.tsx` chargé à l'ouverture) : compte,
  mon vote, résultats, partager (code `?c=` conservé), aide, `/donnees` (notice publique), installer, administration
  (pastille des refus non vus), aperçu, mise à jour, déconnexion (prévient qu'elle vaut pour tout 1sakely.org).
  Connecté ou non se lit dans `localStorage` (clé de session), sans charger Supabase.
- Toute connexion Google depuis PUDi revient sur la page en cours et inscrit le compte dans `pudi_connexions` (`pudi_ping`).

### PUDi · Phase 3, v3.95.0 : propositions, « Trouver un projet », documents

**Serveur** (migration `supabase/migrations/20261021200000_pudi_phase3.sql`) : table `pudi_propositions` (P1, P2…,
RLS activée et forcée, aucun droit de table) pour les projets demandés **hors de la liste du PIC** ; ids de choix
valides = 52 programmes + propositions non retirées (`pudi_ids_valides`, privée). Propositions comptées **à part**
dans les résultats (`propositions`), jamais dans les deux classements des programmes. `pudi_settings.publie_at` =
heure de la **première** publication (gardée). `pudi_propositions_publiques()` (anon) ; administration :
`pudi_admin_propositions`, `_proposition_enregistrer` (id null = numéro suivant, refusé après la clôture),
`_proposition_retirer` (motif ; supprimée si aucun vote ne la cite, sinon masquée, votes gardés), `_retablir`,
`pudi_admin_transformer_manquant` (texte libre d'un votant → proposition, vote d'origine gardé).

**Client** :
- `/propositions`, `/proposition/:id` : liste lue par simple `fetch` (pas de client Supabase), gardée dans
  `localStorage` `pudi_propositions_v1`, relue à chaque visite en ligne ; une proposition retirée quitte le brouillon
  avec un message. 12ᵉ carte crème à bord pointillé sur la page des secteurs ; filtre « Propositions » du choix.
- `/recherche` « Trouver un projet » : recherche sur l'appareil (`utils/recherche.ts`, pure et testée, index construit
  à l'ouverture de la page, chunk à part) : sans accents, ET entre les mots, préfixes, synonymes du fichier de données
  (« Correspondance directe »), graphies PUDi des fokontany (`variantesPUDi`).
  **v3.103.0 (PUDI-CC-15)** : cherche aussi dans le texte des deux PDF (`utils/rechercheDocuments.ts`, index des mots
  `data/index-documents-pudi.json` en pages FICHIER, chunk à part gardé hors ligne, régénération `scripts/pudi/genere-index-documents.py`) :
  0 projet → « ne figure dans aucun des 52 programmes (137 projets) du PUDi » (v3.106.2, nombres calculés) + pages PUDi / règlement ; projets trouvés → `<details>` replié
  « Aussi dans les documents du PUDi » ; 12 liens par document au plus ; simple citation, sans IA.
- Fiches : libellé officiel complet de chaque code, liens « PUDi p. X » vers le PDF (`#page=` page imprimée + 8,
  `utils/documents.ts`), encadrés « Précision » et « Pour en savoir plus ».
- `/documents` : le PUDi complet (14,6 Mo) et ses règlements, servis depuis `public/pudi/documents/`
  (`_headers` : `application/pdf`) et **jamais mis en cache** par le service worker PUDi (réseau seulement, cache v3).
- Contact GIHTNB sur `/donnees` (info.gihtnb@gmail.com) ; date d'ouverture de la synthèse lue dans `publie_at`
  (« Consultation non encore publiée » avant) ; section « Propositions hors liste du PIC » dans les résultats et le PDF.
- Administration : 7ᵉ onglet « Propositions » (chunk à part) et « Transformer en proposition » sur les textes libres.

### PUDi · Lot PUDI-CC-16, v3.104.0 → v3.106.2

- **Vote visible partout** (`PudiContexte` + `appels/monVote.ts`, `utils/monVote.ts`) : session connue + « a voté » →
  `pudi_mon_vote` lu une fois (simple `fetch`), recopié dans `pudi_brouillon_v1` **seulement s'il est vide** ; copie
  `pudi_mon_vote_cache` (priorités, urgences, date, compte) pour le hors connexion, effacée à la déconnexion, jamais en
  « Voir comme ». Rappel « Vous avez voté le … » + « Modifier mon vote » (barre, « Mon choix », `RappelVote.tsx`).
  **Jeton expiré** (accueil et découverte ne chargent pas supabase-js) : renouvelé une fois par `renouvelerSessionExpiree`.
- **Textes des pages secondaires** dans `i18n/frPages.ts` (chunk à part) : `fr.groupe/recherche/resultats/propositions/
  documents/merci/navigateurInterne` → `frPages.x`. Nouveau texte d'une page chargée à part : le mettre là.
- **Appareil** : `pudi_visiteur` aussi en cookie `pudi_v` (400 j, `/pudi`) et IndexedDB `pudi_appareil`
  (`visiteurPret()`). Choix noté anonymement (`appels/choixAppareil.ts`, chunk à part) → `pudi_choix_noter`
  (3 s, 1 appel / 5 s), lié au vote par `pudi_choix_lier_vote` ; organisateurs : `pudi_admin_choix_non_envoyes`
  (carte du Suivi, chiffres non vérifiés, jamais dans les résultats). Table `pudi_choix_appareils` purgée le 28/01/2027.
- **Navigateurs de WhatsApp / Facebook / Instagram / Messenger** (`utils/navigateurInterne.ts`) : bandeau « ouvrez cette
  page dans Chrome » sur « Envoyer » (lien `intent://` sur Android, copie ailleurs), choix dans `?b=` (lu au démarrage par
  `capturerBrouillonAdresse`, retiré de l'adresse, ne remplace jamais un choix présent). Jamais dans l'appli NAVY ay.
- **Discussion** : citation = bouton vers le message d'origine (pages plus anciennes chargées, 10 au plus) ;
  `pudi_discussion_modifier` (auteur, 10 min contrôlées sur le serveur, 5 fois), versions pour les organisateurs
  (`pudi_admin_discussion_versions`, table `pudi_discussion_versions` purgée) ; `pudi_discussion_lire` renvoie
  `modifie` et `modifiable_jusqu_a` (auteur seulement).
- **Cartes de choix** : propriété `etiquette` de `CarteChoix` (badge principal), colonne badge + « Détails » en haut à
  droite, flottante avec un espace réservé de sa taille (le titre s'enroule, les lignes du dessous prennent toute la largeur).
- **Projet manquant** : 1 000 caractères (`MAX_MANQUANT`, contrainte `pudi_votes_manquant_check`, `pudi_soumettre_vote`).

### PUDi · PUDI-CC-17, v3.107.0 : 12 voix à répartir (règle B, cahier des charges v9)

- **Règle** : chaque votant a **12 voix** (`VOIX = 12`, `utils/regles.ts`) à répartir sur les 52 programmes et les
  propositions, plusieurs sur un même programme, jusqu'à 12 sur un seul ; de 1 à 12 voix. Nom interne inchangé :
  `priorites` = **multiset** (un élément par voix, le même id répété), stocké trié côté serveur. Fonctions pures :
  `voixUtilisees`, `voixPour`, `peutAjouterVoix`, `ajouterVoix`, `retirerVoix`, `regrouperVoix`, `texteVoix` (« A4 ×5, T3 ×4 »).
- **Serveur** (migration `20261025000000_pudi_douze_voix_cumul.sql`) : contrainte `pudi_votes_priorites_check` =
  `cardinality between 1 and 12` ; `pudi_soumettre_vote` et `pudi_choix_noter` réécrites par remplacement exact de leur
  définition en ligne (tous les autres contrôles inchangés ; `complet` = 1 voix ou plus) ; `pudi_calculer_resultats` :
  par programme et proposition `voix` (occurrences), `votants` (personnes différentes), `pct_voix`, `pct_votants`,
  `concentration` (votes à 6 voix ou plus sur le programme), tri voix puis votants puis ordre du PUDi, anciennes clés
  `n`/`pct` = votants ; en plus `voix_placees`, `repartition` (1 à 12), `concentration` totale, `nb_votes_3_voix`
  (votes de 3 programmes non modifiés depuis `pudi_settings.regle_voix_at`). Propositions toujours comptées à part.
- **Anciens votes** (3 programmes) : valables tels quels (3 voix sur 12). Bandeau `BandeauDouzeVoix` (chunk à part)
  « Vous pouvez maintenant placer jusqu'à 9 voix de plus » tant que l'auteur n'a pas renvoyé (`voteAvantRegle`), fermable
  pour la visite.
- **Parcours** : « Mon choix » = Question 1 sur 3 « Répartissez vos 12 voix », Question 2 « Lesquels sont urgents
  (2026-2030) ? », Question 3 « Un projet manque au PUDi ? » (facultatives, « Passer cette question »), puis résumé. La
  barre « Envoyer mon vote · X/12 voix » (jauge 12 points) : à 0 voix, retour à la question 1 « Placez au moins 1 voix » ;
  ensuite questions 2 et 3 **une fois chacune** (`appels/questions.ts`, sessionStorage `pudi_questions_vues`) puis
  résumé ; `/envoyer` renvoie vers la question non vue. Cartes et fiches : compteur « − n + » (`composants/Voix.tsx`,
  boutons 44 px), toucher la carte ajoute une voix ; 13ᵉ voix refusée avec message.
- **Organisateurs** : Votes = voix par vote (« 12/12 · A4 ×5… »), filtre « Votes à 3 voix », « Numéro connu »
  (`pudi_admin_votes_numeros` : numéro en clair **seulement** s'il figure dans une liste de groupe `pudi_membres`,
  journalisé `consulter_numeros_votes`, jamais exporté) ; CSV votes : `nb_voix`, `voix`.
- **Clôture reportable sans nouvelle version** : `pudi_etat` renvoie aussi `gel_listes_at` et `regle_voix_at` ; le
  client garde les dernières dates reçues (`pudi_cloture_cache`, `lireDatesCache`) et n'utilise `CLOTURE_PAR_DEFAUT`
  qu'à défaut ; aucun texte ne contient la date en clair. Paramètres : `pudi_admin_set_cloture_gel(p_at, p_deplacer_gel)`
  décale le gel des listes du même écart (case cochée par défaut), journalisé.
- **Cartes** : « Détails » sous le badge à une ligne normale (`leading-snug`, sans marge), zone tactile invisible de
  46 px de haut (`before:h-[46px]`) qui ne couvre jamais le badge ni le compteur ; ligne du compteur avec le coût ou la
  date (`pied`) pour garder les cartes courtes.

### PUDi · PUDI-CC-18, v3.108.0 : plus de question sur l'urgence, anciens votes convertis 4 + 4 + 4

- **Parcours en 2 questions** : « Question 1 sur 2 : Répartissez vos 12 voix », « Question 2 sur 2 : Un projet manque au
  PUDi ? » (facultative, « Passer »), puis résumé et « Envoyer mon vote ». Plus aucun bouton « Marquer urgent », badge,
  filtre, compteur ni étape « urgent ». `Brouillon` = `{ priorites, manquant }` (un ancien brouillon se lit sans erreur, ses
  urgents sont ignorés) ; `?etape=3` d'une ancienne adresse ouvre la question 2 ; `?b=` ne transporte plus que les voix.
  La question 2 est notée vue sous le numéro 3 dans `pudi_questions_vues` (une visite qui n'avait vu que l'ancienne
  question 2 voit quand même la question du projet manquant). Le client envoie `p_urgents: null` (vote et choix d'appareil).
- **Comment l'urgence est déterminée** (à dire en clair partout où ça compte) : il n'y a pas de question séparée sur
  l'urgence. L'ordre du classement, établi par le nombre de voix reçues, indique les programmes que les votants veulent
  voir réalisés en premier. La colonne « Écart avec le PUDi » signale les programmes classés parmi les 15 premiers alors
  que le PUDi les prévoit en 2031-2035 ou 2036-2040 : les votants souhaitent les avancer (« Avancé par les votants (PUDi :
  2031-2035) »). Résultats : ligne toujours visible sous le titre « Classement des programmes par voix reçues (ordre de
  priorité) » : « L'urgence n'est pas demandée à part : elle se déduit des voix. Plus un programme reçoit de voix, plus
  les votants le jugent prioritaire. » ; CSV : ligne `note` juste sous l'en-tête ; PDF : paragraphe « Comment l'urgence
  est déterminée » avant le classement. Un seul classement public (plus de classement « Urgent 2026-2030 »).
- **Serveur** (migration `20261025010000_pudi_sans_urgents_conversion.sql`) :
  - sauvegarde `pudi_votes_sauvegarde_20261024` (copie de tous les votes avant conversion, RLS activée et forcée, aucune
    règle, aucun droit pour `public`/`anon`/`authenticated`), supprimée par `pudi_purger` le 28/01/2027 ;
  - colonne `pudi_votes.converti_4x` ; conversion **unique** des votes de 3 programmes distincts non modifiés depuis
    `regle_voix_at` : chaque programme répété 4 fois (12 voix), `updated_at` / `nb_modifications` / `masque` inchangés,
    une ligne `vote_converti_4x` au journal par vote (avant / après) ;
  - `pudi_soumettre_vote` : `p_urgents` nul = urgents enregistrés **gardés** ; un nouvel envoi remet `converti_4x` à faux ;
  - `pudi_calculer_resultats` : plus de clé `urgents` ni `n_urgent` ; `ecart_pudi` et `tranche_pudi` par programme,
    `top_ecart: 15`, `nb_votes_convertis` (remplace `nb_votes_3_voix`) ; `pudi_mon_vote` renvoie `converti_4x` ;
  - `pudi_choix_noter` : `p_urgents` accepté et ignoré (signature gardée).
- **Votant converti** : bandeau `BandeauDouzeVoix` « Vos 3 programmes ont reçu 4 voix chacun. Vous pouvez les répartir
  autrement jusqu'à la clôture. » tant que `converti_4x` est vrai (copie d'appareil `pudi_mon_vote_cache.converti`). Un
  brouillon vide **ou égal aux 3 programmes à 1 voix** est remplacé par le vote du serveur (`brouillonAncien111`,
  `doitRemplirDepuisServeur`) : la personne voit 12/12.
- **Organisateurs** : Votes = badge « converti 4 + 4 + 4 » (`voteConverti` : 12 voix, 3 programmes × 4, non modifié depuis
  la règle), filtre « Votes convertis 4 + 4 + 4 » ; carte « Urgences de l'ancienne question, non comptées »
  (`classementUrgentsArchive`, votes non masqués et non test) ; CSV votes : colonne `urgents_ancienne_question`. Les
  urgents enregistrés ne figurent jamais dans les résultats publics, le CSV de synthèse ni le PDF.

### PUDi · PUDI-CC-19, v3.109.0 : vote enregistré tout seul, cartes, transfert rapide, nombre de votants réservé

- **Enregistrement automatique (règle)** : le premier vote ne change pas (voix, connexion Google, fokontany, profil,
  téléphone, résidence, « Envoyer mon vote »). Ensuite, pour une personne **connectée dont le vote est sur le serveur**
  (`a_vote`), vote ouvert, **hors « Voir comme »** (`conditionsAuto` dans `appels/autoEnregistrement.ts`) :
  - tout geste (+, −, toucher d'une carte, transfert, texte du projet manquant) appelle `signalerGeste` ; l'envoi part
    après **1,2 s** de calme (**2 s** pour le texte), **une requête à la fois**, le dernier état gagne ;
  - rien n'est envoyé si le brouillon est égal au vote du serveur (+1 puis −1 = aucune requête), ni à **0 voix**
    (« Gardez au moins 1 voix pour que votre vote reste enregistré. Votre dernier vote (n voix) est conservé. ») ;
  - l'envoi reprend fokontany, profil et résidence déjà sur le serveur, **sans téléphone** (`p_telephone` nul : le
    serveur garde le numéro enregistré) ; même fonction `pudi_soumettre_vote`, aucune modification serveur ;
  - barre du bas : « Enregistré ✓ n/12 voix » (heure au toucher), « Enregistrement… », « Pas de réseau : enregistré dès
    le retour de la connexion » (envoi au retour du réseau), messages d'erreur du serveur, « Reconnectez-vous pour
    enregistrer vos changements » + bouton Google si le jeton ne se renouvelle pas (brouillon gardé) ;
  - un brouillon **déjà différent** à l'ouverture de la page n'est jamais envoyé tout seul : bouton « Enregistrer mes
    changements » ;
  - « Mon choix » : questions 1 et 2 gardées, plus d'étape « Envoyer » ; le résumé dit « Vos changements sont enregistrés
    automatiquement. » et propose **« Modifier mes renseignements »** (fokontany, profil, téléphone, résidence, un bouton
    « Enregistrer » explicite : seul endroit où ces champs reviennent). `/envoyer` ouvert directement mène au résumé.
- **Cartes** (`CarteChoix`) : badge et « Détails » sur la ligne du compteur « − n + », alignés à droite (badge avant
  « Détails » s'il y a la place, sinon au-dessus, la petite colonne remontant dans l'espace libre sous le titre) ; le titre
  prend toute la largeur ; la ligne « coût / date / pourquoi » suit le titre dans le même paragraphe. « Détails » garde une
  zone de toucher d'au moins 44 × 44 px (agrandie surtout vers le bas), jamais sur le badge ni sur le compteur. Aucune
  carte plus haute qu'avant (162 mesurées en A et A++).
- **12 voix placées** : « + » ouvre sous la carte le panneau « Vos 12 voix sont placées. Prenez-en une ici : » (programmes et
  propositions qui ont des voix, triés, « ×n », boutons « − » et « Déplacer 1 voix ici »), un seul panneau ouvert à la
  fois sur la page, fermé après un transfert ou par « Fermer ». Le transfert s'enregistre comme tout changement.
- **Nombre de votants réservé aux organisateurs** (avant **et** après la clôture) : `pudi_resultats` renvoie aux
  non-organisateurs un contenu réduit (`complet: false`, fonction interne `pudi_resultats_reduits`) : voix et part des voix
  seulement ; aucun `nb_votants`, `votants`, `pct_votants`, `repartition`, `concentration`, `nb_votes_convertis`, `n`,
  `n_priorite` ; profil, fokontany et réseaux **en pourcentages**. Les organisateurs (`pudi_is_admin()`) reçoivent tout
  (`complet: true`) ; `pudi_calculer_resultats` et l'aperçu admin sont inchangés. Écran, accueil après clôture et PDF
  public suivent la même règle ; PDF et CSV des organisateurs restent complets.
- **Interrupteur « Afficher tous les chiffres au public »** (Paramètres, super administrateur seulement, **éteint** par
  défaut) : `pudi_settings.chiffres_publics`, modifiable uniquement par `pudi_admin_set_chiffres_publics(p)` (réservée à
  `is_joel()`, refus `PUDI_SUPER_ADMIN_REQUIS` code 42501, journal `changer_chiffres_publics` avant / après) ; lu par
  `pudi_etat.chiffres_publics`. Allumé : tout le monde reçoit le contenu complet.

### PUDi · PUDI-CC-20, v3.110.0 : réactions, champ de la discussion, derniers chiffres de votants, mouvements du vote

- **Réactions** (cahier v11, 4.15) : 6 émoticônes (👍 ❤️ 😂 😮 😢 🙏) sous chaque message, **une par personne et par
  message** ; en choisir une autre la remplace, toucher la sienne la retire. Ouverture par « 😊+ » (zone de toucher de
  44 px au moins) ou par l'appui long (la rangée se place au-dessus du menu d'actions). Réservé aux personnes connectées,
  jamais en « Voir comme », jamais sur un message supprimé (ses réactions sont cachées). Compteurs visibles de tous, la
  sienne en surbrillance.
  - Serveur : table `pudi_reactions (message_id → pudi_messages on delete cascade, user_id, emoji, at, clé (message_id,
    user_id))`, RLS activée et forcée, **aucune** règle, aucun droit client. Seule écriture : `pudi_reagir(p_message,
    p_emoji)` (null retire), `security definer`, mêmes contrôles que l'écriture (connecté, non suspendu), message existant
    et non supprimé, **1 réaction par seconde** et par personne (journal `message_reagir`, index partiel), journalisée
    avant / après. Lecture par `pudi_discussion_lire` (champs `reactions` = compte par émoticône et `ma_reaction`).
  - **Qui a réagi** : organisateurs seulement, `pudi_admin_discussion_reactions(p_message)`, menu du message « Qui a
    réagi ». `pudi_admin_discussion_suivi` donne `nb_reactions`. Effacé par `pudi_purger` (28/01/2027).
- **Champ de la discussion** : plus aucune ligne réservée sous le champ ; l'erreur s'affiche au-dessus, le compteur
  « n / 500 » dans le coin du champ. Le champ part d'une ligne (48 px, comme le bouton : centres égaux) et grandit avec le
  texte jusqu'à 128 px ; le bouton d'envoi reste en bas.
- **Résultats réduits** (non-organisateurs, interrupteur éteint) : `pudi_resultats_reduits` ne renvoie plus
  `voix_placees` et arrondit **tous** les pourcentages à l'unité ; la liste des projets manquants reste, sans compte.
  L'écran, l'accueil après clôture et la synthèse PDF publique ne montrent plus de total des voix (même face à l'ancien
  serveur). Le contenu complet des organisateurs est inchangé. ⚠️ Les nombres de voix par programme restent publics
  (règle « voix seulement ») : leur somme redonne le total.
- **Mouvements du vote** (`utils/defilement.ts`, `composants/Transfert.tsx`) :
  - le panneau « Déplacer 1 voix » se **déplie** sous sa carte (hauteur 0 → naturelle, `cubic-bezier(0.32, 0.72, 0, 1)`,
    400 ms, léger fondu ; repli inverse), les cartes suivantes bougent avec lui ; à l'ouverture la page défile pour le
    montrer en entier (son haut d'abord s'il est trop grand) ;
  - il **reste ouvert** pendant « Déplacer 1 voix ici », « − », « Placer 1 voix libre ici » et tout toucher dans sa carte
    (ou dans le bloc des voix de la fiche) ; il se ferme **seulement** par « Fermer » ou un toucher hors de cette carte ;
  - « Mon choix » : toucher une ligne du résumé (`#pudi-priorites`) ou le **nom** d'une ligne d'un panneau amène la carte
    au **centre** de la zone visible (entre l'en-tête et les barres du bas, mesurées à chaque fois), défilement doux
    (ease-in-out, 600 ms, `requestAnimationFrame`), puis éclairage doré d'environ 1 s. Depuis une autre page : navigation
    vers `/choix` avec `state.centrer`, carte placée avant l'affichage (aucun saut ; `SuiviNavigation` ne remonte pas en
    haut dans ce cas). Une carte cachée par un filtre fait revenir la liste complète ;
  - fiche d'un programme : chaque « + » / « − » qui ouvre ou change le panneau place le haut du bloc des voix juste sous
    l'en-tête ;
  - `prefers-reduced-motion` : aucune animation, mêmes positions finales.

### PUDi · PUDI-CC-21, v3.111.0 : verrouillage à la date de clôture

- **Principe** : la date `cloture_at` reste affichée partout, mais elle ne ferme la consultation que si l'interrupteur
  organisateur `pudi_settings.verrou_cloture` est activé (défaut d'installation : activé ; valeur en production depuis
  le 26/10/2026 22 h 34 : **désactivé**, demande de Thierry relayée par Joël). Clôture effective =
  `public.pudi_est_clos(s)` = `verrou_cloture and now() >= cloture_at`, seule règle utilisée par le serveur (vote,
  propositions, choix des appareils, visibilité des résultats). Le gel des listes (`gel_listes_at`) et la purge ne
  dépendent **pas** de l'interrupteur. Migration `20261026230000_pudi_verrou_cloture.sql`.
- `pudi_etat()` et les résultats renvoient `clos` (clôture effective), `cloture_depassee` (`now() >= cloture_at`) et
  `verrou_cloture`. Le client ne déduit **jamais** la clôture de la date : seul `clos` ferme ; un compte à rebours à zéro
  ne ferme rien.
- Date passée et interrupteur désactivé : le compte à rebours (accueil, barre du vote, Paramètres) est remplacé par
  « Clôture dépassée, votes encore acceptés » ; la ligne « Clôture : mardi 27 octobre 2026 à 8 h » ne change pas.
- **Paramètres > Clôture** : interrupteur « Verrouillage à la date de clôture » (`pudi_admin_set_verrou`, organisateurs,
  journal `changer_verrou` avec avant/après), aide repliée, ligne « État : Consultation ouverte / close »,
  confirmation « La consultation va se fermer immédiatement. » avant d'activer une fois la date passée. Action en ligne
  seulement : hors connexion l'interrupteur est désactivé, rien n'est mis en file.

---

## MODULE VALIDATION CLIENT (consultations de validation des documents de projet) · lot 1a, v3.117.0 à v3.120.0 (VALIDCLIENT-CC-01 à 05)

### 🎯 Objectif
Faire valider par un client de CyberKELY, depuis son téléphone, chaque document de son projet (note de cadrage, cahier des charges, PRD, maquette, recette, avenant) : une consultation = un arbre de questions courtes (valider, valider avec réserve, refuser avec motif, ou choisir entre 3 options), puis une confirmation datée et un reçu. Joël suit tout depuis son pilotage ; l'assistant du projet lit les résultats pour préparer la version suivante.

### 📍 Adresse et construction
- Entrée légère `https://1sakely.org/validation/` (pleine page, jamais `lastModule`), même motif que PUDi : `frontend/validation/index.html`, build séparé `frontend/vite.validation.config.ts` chaîné après le build PUDi dans `npm run build`, sortie `dist/validation/index.html` et `dist/assets/validation/c/*`, Tailwind propre `tailwind.validation.config.js`, service worker `public/validation/sw.js`, middleware Cloudflare `functions/validation/_middleware.ts`.
- Code : `frontend/src/modules/validation/` ; rien n'est importé de l'hôte (client Supabase paresseux, même clé de session que 1sakely.org).
- Serveur : uniquement les fonctions SQL `vc_*` (tables fermées), appelées par `rpc` sous délai de 8 s. Heures de Madagascar partout.
- Le pilotage de Joël est un morceau de code séparé (`pilotage/`), jamais téléchargé par un client.

### 👤 Qui voit quoi
| Qui | Accès |
|---|---|
| Client invité (validant) | Son accueil, ses questions, le document, la confirmation, le reçu, le suivi promis (72 h). Accès ouvert par le lien d'invitation à usage unique (`/validation/i/<jeton>`) puis connexion Google ou e-mail ; `preferences.modules` reçoit `validation` (posé par le serveur). |
| Contributeur | Donne son avis sur les questions, sans jauge ni confirmation (détail au lot 1b). |
| Joël (`is_joel`) | Le pilotage `/validation/pilotage` : tableau de bord, fiche, détail, questionnaire, import, résultats. |
| Personne révoquée | « Votre accès à ce projet a été retiré », aucune donnée du projet ; ses réponses restent. |

### 🖥️ Écrans du lot 1a
- **Client :** 1 invitation et connexion, 2 inscription, 3 accueil (et 3 ter Mes infos, 3 quater menu du compte), 4 question de validation, 5 question à 3 choix (sans réseau), 6 refus avec motif, 7 avant de confirmer (case « J'ai relu mes réponses »), 8 reçu, 8 bis accueil après confirmation, 9 invitation plus valable, page Document.
- **Joël :** 10 tableau de bord (relu toutes les 10 s), 10 bis fiche et invitation WhatsApp, **11 détail d'un client** (`/pilotage/client/<id>` : personnes et leurs actions, suivi promis, historique daté de chaque réponse, relance, clôture, archivage ; `?question=<id>` défile jusqu'à la question), 12 questionnaire (arbre, aperçu, publication), 13 import par l'assistant (ordinateur), **14 résultats pour l'assistant** (`/pilotage/resultats/<questionnaire>`, ordinateur : chiffres, tableau, points à reprendre, « Texte pour l'assistant » au format de l'import, Copier tout, Télécharger .md).

### ⚠️ Règles
- Aucune réponse ne se modifie ni ne s'efface : chaque changement ajoute une ligne datée, l'ancienne reste « remplacée, conservée ».
- Hors ligne : les réponses attendent dans une file du téléphone et partent au retour du réseau (même identifiant, pas de doublon).
- Rien n'est envoyé automatiquement sur WhatsApp : l'appli ouvre WhatsApp avec le message prérempli, Joël l'envoie.
- Restes pour le lot 1b : discussion du projet (écrans 8 ter, 11 bis), équipe du client (3 bis, invitations par le validant), parcours complet du contributeur (9 bis, 9 ter), alertes de délai à 48 h et 66 h.

### 👥 Lot 1b, phase 6 : équipe, contributeurs, présence (v3.122.0, VALIDCLIENT-CC-06)
- **Mon équipe (écran 3 bis, `/validation/equipe`)** : seulement pour la personne qui décide (bouton « Mon équipe (n) » de l'accueil, n = personnes du projet). Liste `vc_equipe` (nom, fonction, « Décide » ou « Donne son avis », invitation « en attente » ou « acceptée »). Formulaire civilité, nom, fonction, numéro WhatsApp (mis au format `+261…`) : « Inviter sur WhatsApp » appelle `vc_equipe_inviter` (Joël est prévenu par notification) puis ouvre WhatsApp sur le téléphone du client avec le message prérempli et le lien `/validation/i/<jeton>` ; « Copier le lien » crée l'invitation et copie le lien. Un geste = une invitation (bouton grisé pendant l'appel) ; réseau en panne : saisie gardée et « Réessayer » ; sans réseau : dernière liste gardée sur le téléphone, formulaire grisé (« L'invitation demande du réseau. »). Maximum 20 personnes par projet (serveur).
- **Contributeur (écrans 9 bis et 9 ter)** : accueil sans jauge ni « Mon équipe », pastille « Votre avis : n sur t », texte sur le rôle de la personne qui décide, bouton « Donner mon avis » puis « Reprendre » ; questions « (votre avis) » avec la ligne « Votre choix est un avis : <prénom> tranche… », bouton « Enregistrer mon avis » ; à la fin, écran de remerciement (`/validation/merci/<questionnaire>`), jamais de confirmation. Après la confirmation par la personne qui décide : carte « Confirmé par … le … », avis en lecture seule, suivi par étapes. Le serveur ne renvoie à un contributeur que ses propres réponses (prouvé en transaction annulée).
- **Avis de l'équipe pour la personne qui décide** : sur chaque question, bloc « Votre équipe » (qui a choisi quoi, commentaires, dates en heure de Madagascar, « C'est à vous de trancher. », sans cette dernière phrase en relecture après confirmation) et, sur chaque choix, « Hery a choisi », « Hery et Lova ont choisi »… Données : partie `equipe` de `vc_questionnaire`. L'aperçu du pilotage (écran 12) n'affiche jamais de noms.
- **Présence en ligne** (`appels/presence.ts`) : chaque écran client signale sa page avec `vc_noter_presence` à chaque changement d'écran puis toutes les 60 s tant que l'écran est visible et en ligne ; rien quand l'onglet est caché, hors ligne, ni sur le pilotage ; échecs silencieux. Pages : « Accueil », « <titre>, question n sur t », « Relecture avant confirmation », « Mes réponses (lecture seule) », « <titre>, avis terminé », « Reçu », « Document : <titre> », « Mon équipe », « Mes informations », « Inscription ». Le tableau de bord et le détail affichent « en ligne : <page> » pendant 2 minutes après le dernier signal, puis « Dernière visite ».
- **Alertes de délai à Joël** : `vc_tick` (tâche `vc-tick`, chaque minute) envoie « La suite promise est attendue dans 24 h » à 48 h et « … dans 6 h » à 66 h après la confirmation (titre = entreprise), une seule fois chacune, jamais pour une consultation « Disponible ».
- **Aperçu WhatsApp du lien d'invitation (VALIDCLIENT-CC-09)** : `og:image` = `https://1sakely.org/validation/og-validation-v1.png` (1200 × 630, logo 1saKELY), dans `frontend/validation/index.html`. Un nouveau logo part sous un nouveau nom (`-v2`), jamais en écrasant `-v1` ; WhatsApp garde un aperçu par adresse : tester avec un NOUVEAU lien.
- Restes du lot 1b : discussion du projet (phase 7), dictée, reçu PDF, installation et notifications au client (phase 8).

### 💬 Lot 1b, phase 7 : discussion du projet et consultation close (v3.123.0, VALIDCLIENT-CC-07)
- **Discussion côté client (écran 8 ter, `/validation/discussion`)** : un seul fil par projet (validant, contributeurs, Joël). En-tête « Discussion : votre projet », ligne fixe (« Joël répond en général dans la journée… y compris son assistant d'intelligence artificielle… »), fil vide « Posez ici vos questions sur le projet : Joël vous répond. ». Bulles : les siennes à droite (bleu), les autres à gauche, avec auteur, fonction, date et heure de Madagascar ; étiquette « À propos de la question n : … » (donnée par le serveur) qui ramène à la question (lecture seule si la consultation est confirmée ou close). « Retour » vers l'écran d'origine ; ouverture directe (notification « CyberKELY vous a répondu… ») : retour à l'accueil.
- **Saisie** : pied fixe (empilement 5), champ qui grandit jusqu'à 5 lignes, compteur dès 1 800 caractères, saisie arrêtée à 2 000 ; place vide à gauche pour le micro de la phase 8 ; identifiant du message créé sur le téléphone (`vc_message_envoyer`) : un double toucher ou un renvoi ne crée jamais de doublon.
- **Hors ligne** : le message est gardé sur le téléphone (même stockage que la file des réponses, clé `messages`), affiché tout de suite avec une petite horloge, envoyé dans l'ordre au retour du réseau ; un refus du serveur (`TROP_LONG`, `MESSAGE_VIDE`) reste affiché sur la bulle (« Effacer ce message » pour l'oublier). Dernier fil lu gardé (`fil:<client>`) pour l'afficher sans réseau.
- **Retirer un message** : appui long (ou clic droit) sur sa propre bulle pendant 5 minutes, « Retirer ce message », confirmation, `vc_message_retirer` ; la bulle devient « Message retiré » en gris. Après 5 minutes, l'action n'est plus proposée ; `DELAI_DEPASSE` est affiché si le serveur refuse.
- **Relecture** : à l'ouverture, puis toutes les 15 s tant que l'écran est visible et en ligne (rien caché ou hors ligne) ; le fil ne redescend en bas que si la personne y était déjà. `vc_marquer_lu` à l'ouverture et à chaque relecture qui apporte des messages.
- **Entrées** (même code visuel vert d'eau `#0f766e`, bulle avant le texte) : bouton « Échanger avec CyberKELY » avec pastille de non-lus (`messages_non_lus` de `vc_mon_espace`) sur l'accueil (validant et contributeur), l'accueil après confirmation et le reçu ; petite pastille « Une question sur ce point ? » (26 px) sur chaque question, qui joint la question au prochain message (étiquette retirable au-dessus du champ) ; ligne « Un changement d'avis ? Écrivez-le dans la discussion du projet… » sur la carte confirmée.
- **Consultation close (RM4)** : la carte de l'accueil dit « Cette consultation est close. Vos réponses sont conservées. », avec « Voir mes réponses (lecture seule) » et « Écrire à Joël » (discussion) ; ses questions s'ouvrent en lecture seule avec le même message et le même bouton. Une réponse restée dans la file et refusée par le serveur parce que la consultation est close n'est jamais perdue en silence : elle reste affichée avec son texte (clé `refusees` du téléphone) pour être recopiée dans la discussion.
- **Côté Joël (écran 11 bis, `/validation/pilotage/discussion/<client>`)** : en-tête de pilotage, « Retour » vers le détail du client, même fil ; ses messages à droite, signés « Joël SOATRA, CyberKELY » ; une étiquette ouvre le détail à la question (`?question=<id>`). Chaque message de Joël prévient les personnes du projet (serveur). Détail du client : bouton « Discussion du projet (n non lus) » (nombre lu dans `vc_admin_tableau`) ; tableau de bord : la pastille « n messages non lus » ouvre la discussion. Les nouveaux messages des clients sont regroupés par séance pour Joël (`vc_tick`, notification « n nouveaux messages de … » vers cet écran).
- **Présence** : la discussion apparaît comme « Discussion du projet ». **Texte pour l'assistant** : lignes `DISCUSSION` réelles (date, auteur, question, « Message retiré »).

### 🎙️ Lot 1b, phase 8 : dictée, reçu en PDF, installation, notifications du client (v3.124.0, VALIDCLIENT-CC-08)
- **Dictée (VC-13)** : micro de 44 px en bas à droite du commentaire, du motif de réserve et du motif de refus (validant et contributeur), et à gauche du champ dans la barre de la discussion (même composant, aussi côté Joël). Moteur du navigateur (`SpeechRecognition`, `fr-FR`), texte écrit au fur et à mesure et **ajouté** après ce qui est déjà écrit (une espace entre les deux), limite de 2 000 caractères comprise ; le champ reste modifiable au clavier. Gestes : appui maintenu (300 ms) = dictée (micro rouge qui pulse, sans animation si la personne a demandé moins de mouvement), relâcher = arrêt ; glisser vers le haut de plus de 40 px = « Mains libres », un toucher arrête ; simple toucher = « Maintenez pour parler » 2 s. Sans réseau : micro gris, « Dictée indisponible sans réseau : vous pouvez écrire au clavier. ». Micro refusé : « Le micro est bloqué. » et le chemin (cadenas à gauche de l'adresse, Autorisations, Micro) ; navigateur de WhatsApp ou sans moteur : « Ouvrez 1saKELY dans Chrome » avec « Ouvrir dans Chrome » (adresse `intent://` sur Android, lien copié ailleurs). Aucun son n'est gardé ni envoyé. Règles : `utils/dictee.ts`.
- **Reçu en PDF (VC-12)** : « Partager le reçu » fabrique le PDF dans le téléphone (jsPDF, morceau à part chargé au premier toucher, jamais avec la page) : titre « Reçu de vos réponses », lignes du reçu, chaque refus et chaque réserve avec numéro, sujet et motif (réponses du chemin seulement), ligne de suite selon l'étape, pied « 1saKELY, CyberKELY SARL, Nosy Be. Heures de Madagascar. », fichier `Recu-<numéro>.pdf`. Menu de partage du téléphone avec le fichier quand il sait partager des fichiers, sinon téléchargement. Contenu : `utils/recu.ts` ; mise en page : `appels/recuPdf.ts`.
- **Installation (VC-42)** : sous le suivi du reçu, carte « Gardez 1saKELY sur votre téléphone » (« Installer 1saKELY », « Plus tard » qui la cache 30 jours sur l'appareil). Cachée une fois l'appli installée (mode application ou `appinstalled`), comme la ligne « Installer l'application » du menu. Navigateur de WhatsApp (ou navigateur Android qui ne propose pas l'installation en 3 s, hors Chrome) : « Ouvrez 1saKELY dans Chrome pour l'installer » et « Ouvrir dans Chrome » ; dans le menu, la ligne ouvre Chrome. Chrome ou ordinateur sans proposition d'installation : pas de carte.
- **Notifications du client** : question « Voulez-vous être prévenu quand la suite de votre projet est prête ? » une seule fois par appareil, juste après la carte d'installation (installée, « Plus tard ») ou seule quand cette carte n'est pas montrée ; jamais dans WhatsApp, jamais sans `Notification` / `PushManager`, jamais si le navigateur a déjà refusé, jamais pour Joël (le serveur est interrogé : `vc_admin_modeles`). « Oui, me prévenir » : autorisation du navigateur puis abonnement sur le service worker `/validation/` (clé publique de l'hôte), enregistré par `push_subscribe` ; renouvelé sans bruit à chaque démarrage sur cet appareil. « Non merci » : rien d'autre, le suivi reste dans l'appli. Le clic sur une notification ouvre l'adresse donnée par le serveur dans la fenêtre du module (`sw.js` v2 ; une adresse d'un autre module s'ouvre dans une nouvelle fenêtre). Limite connue : un client qui utilise aussi un autre module de 1saKELY sur le même téléphone peut recevoir une notification deux fois (deux abonnements).
- **Accueil, carte confirmée** : elle suit l'étape réelle (`etape_suivi`, même règle que le reçu, `utils/suivi.ts`) : « En analyse chez CyberKELY » ou « En préparation » avec l'engagement et le compte à rebours ; « Disponible » sans compte à rebours, avec « La suite de votre projet est prête. ».

### ✏️ Correctif 10 : corriger une personne, « Publier la suite » qui publie vraiment (v3.125.0, VALIDCLIENT-CC-10)
- **Corriger une personne (VC-44)** : sur la fiche (écran 10 bis), chaque personne enregistrée et non retirée a un lien « Modifier » qui rouvre le formulaire de personne prérempli (légende « Modifier <civilité> <nom> ») : civilité, nom, fonction, numéro WhatsApp. Pour une personne qui a rejoint, le numéro est en lecture seule (« Numéro donné par la personne elle-même : il ne se modifie pas ici. »). Pas de rôle dans ce formulaire : le rôle ne change que par « Nommer validant » (VC-29). « Valider » met le changement dans la liste, l'enregistrement passe par « Enregistrer la fiche ».
- **Serveur** : `vc_admin_client_enregistrer`, pour une personne existante non retirée, ne garde le numéro saisi que si elle n'a pas rejoint (`user_id` vide) et écrit une ligne `personne_corrigee` dans `vc_journal` (`changements` : champ, avant, après ; auteur dans `par`) seulement s'il y a un changement. Une personne retirée n'est jamais modifiée. Les réponses, confirmations et messages ne sont jamais touchés : ils pointent la personne par son identifiant, le nom corrigé s'affiche donc partout (reçus déjà émis compris ; le PDF déjà partagé garde l'ancien).
- **Historique** : sous chaque personne (fiche et détail), une ligne grise par champ corrigé, la plus récente d'abord, 3 au plus puis « et <n> autres corrections » : « Nom corrigé le <date> à <heure> par Joël SOATRA, avant : « <ancien> ». » (« (vide) » pour une valeur vide). Texte pour l'assistant : une ligne `CORRECTION : <champ> de <personne> le <date heure seconde>, avant « … », après « … »` après la ligne `CLIENT`, ignorée à l'import comme RÉPONSE, HISTORIQUE, ÉQUIPE et DISCUSSION. Règles : `pilotage/regles.ts` (`lignesCorrections`), `utils/export.ts`.
- **« Publier la suite » (VC-38 modifié)** : dans le bloc « Suivi promis au client » d'une version confirmée pas encore « Disponible », le détail cherche le brouillon le plus récent du même type de document créé après elle. S'il existe : bouton « Publier la version <v> », confirmation, puis `vc_admin_publier` (qui passe l'ancienne version à « Disponible » et prévient les personnes) et WhatsApp vers le validant avec le message de suite. Sinon : « Préparez d'abord la version suivante : importez-la, puis publiez-la ici. » et « Importer la version suivante ». L'écran n'appelle plus `vc_admin_suivi(…, 'disponible')`, et le serveur le refuse (`SUITE_NON_PUBLIEE`) tant que la version n'est pas remplacée (`remplace_par` vide).

### 🔀 Correctif 11 : le logo de l'en-tête ouvre la barre des autres modules (v3.126.0, VALIDCLIENT-CC-11)
- **Sélecteur de modules (VC-45)** : dans l'en-tête connecté (client `bg-ciel` et pilotage `bg-nuit`), le carré blanc « 1saKELY » devient un bouton (« Changer de module ») quand le compte a d'autres modules ; un toucher ouvre en bas une barre de tuiles (copie du commutateur PUDi : NAVY ay, BazarKELY, Construction POC, Gestion Eau, PUDi, dans l'ordre `moduleOrder` du compte) et une tuile ouvre le module en pleine page. Règles (`utils/modulesCompte.ts`, copie adaptée de PUDi) : admin = les cinq ; sinon NAVY ay, PUDi jusqu'au 28/01/2027, BazarKELY / Gestion Eau / Construction s'ils sont dans `preferences.modules` ; une liste exactement `['validation']` (presque tous les clients) donne une liste vide : logo inerte, comme sur les écrans déconnectés. La liste vient de la ligne `users` du compte (`role, preferences`, lecture seule, seule exception à « `vc_*` uniquement », comme PUDi), gardée sur le téléphone (clé `modules` d'IndexedDB) pour un démarrage hors ligne et relue à chaque démarrage en ligne ; tant qu'elle est inconnue, le logo reste inerte (jamais un refus). Une entrée d'historique tant que la barre est ouverte (Retour la ferme), Échap et un toucher dehors aussi ; la barre et le menu du compte ne sont jamais ouverts ensemble (l'un reprend l'entrée d'historique de l'autre). Barre au-dessus de tout élément fixe du module (z 50), tuiles dans leur propre fichier chargé au premier toucher : « Chargement de vos modules… », puis « Réseau indisponible, réessayez » et « Réessayer » si ce fichier ne peut pas être chargé.

### 🪜 Correctif 12 : fil des étapes du projet, étape franchie marquée par Joël, rappel d'enregistrement de la fiche (v3.127.0, VALIDCLIENT-CC-12)
- **Cinq étapes fixes (VC-46, `utils/etapes.ts`)** : 1 `note_cadrage` « le résumé de votre projet (note de cadrage) », 2 `cahier_charges` « le détail de votre application (cahier des charges) », 3 `prd` « le fonctionnement écran par écran (spécifications fonctionnelles) », 4 `maquette` « l'aperçu à essayer sur votre téléphone (maquette) », 5 `recette` « le contrôle avant la mise en ligne (recette) » ; avenant et découverte ne sont pas des étapes. États calculés des consultations publiées (tout sauf brouillon) : **franchie** si une version du type a `porte_franchie_at` ; **en cours** = étape de la dernière publication ; **en vérification** = étape antérieure publiée, non franchie ; **à venir** sinon. Aucune publication des cinq types : rien n'est affiché.
- **Client** : carte « Les étapes de votre projet » en tête de l'accueil (validant et contributeurs), un toucher sur le terme montre sa définition (« La note de cadrage, c'est … »). Pages question, « Avant de confirmer » et reçu : ligne « Étape <n> sur 5 : <Nom simple> (<terme>) » qu'un toucher déplie en carte complète (rien pour un avenant). Calculé des données gardées sur le téléphone : même carte hors ligne.
- **Serveur** : colonnes `vc_questionnaires.porte_franchie_at` / `porte_franchie_par` (jamais écrites par le client) ; `vc_admin_porte(p_questionnaire, p_franchie)` (Joël seul ; `NON_CONFIRME`, `PAS_UNE_ETAPE`, `VC_INCONNU` ; une ligne `porte_franchie` / `porte_annulee` au journal par vrai changement, rien sinon) ; `vc_mon_espace` renvoie en plus `publie_at` et `porte_franchie_at` par document, `vc_admin_client` `porte_franchie_at` par questionnaire.
- **Pilotage** : dans le détail du client, sur chaque version confirmée d'un type d'étape, « Marquer l'étape franchie » (confirmation), puis pastille « Étape franchie le … » et « Annuler » (confirmation) ; lignes grises d'historique sous le bloc. Les messages WhatsApp (invitation, relance, suite) nomment l'étape (« pour valider la 1re étape, le résumé de votre projet (note de cadrage) ») ; sans type d'étape, textes inchangés.
- **Fiche client** : dès qu'un changement n'est pas enregistré, ligne orange « Modifications non enregistrées : touchez « Enregistrer la fiche » pour les garder. » au-dessus du bouton, pastille « À enregistrer » sur la personne corrigée, « Quitter sans enregistrer ? » (Rester / Quitter) sur la ligne Retour, et alerte du navigateur avant de fermer ou recharger.

### 🧭 Correctif 13 : écarts Stay Easy du lot 1a et avertissement de la porte (v3.151.0, VALIDCLIENT-CC-13)
- **Accords (`questionsEtDuree`)** : « 1 question au plus, environ 1 minute », « 4 questions au plus, environ 4 minutes », dans le message d'invitation et la ligne de la fiche. Sans consultation publiée (0 question), le message dit « nous avons besoin de votre avis, en quelques minutes, depuis votre téléphone. » et la ligne sous l'aperçu « Le nombre de questions s'affichera dès qu'une consultation sera publiée. ».
- **Invitation** : sous une personne, « Envoyer l'invitation » tant qu'aucune n'a été envoyée, « Renvoyer l'invitation » ensuite (même action).
- **Confirmations en ligne (`ConfirmationEnLigne`, `pilotage/Commun.tsx`)** : au détail du client et sur la page du questionnaire, chaque confirmation (publier, supprimer, clore, porte, révoquer, nommer, archiver) s'affiche juste sous le bouton qui l'a demandée, défile dans la vue et prend le focus ; le résultat du geste s'affiche au même endroit.
- **Publication (`pilotage/publication.ts`)** : un seul parcours pour les deux écrans. Rien ne change à l'écran tant que `vc_admin_publier` n'a pas répondu oui ; ensuite la fiche est relue (« Disponible » vient du serveur) et le message de suite est proposé : WhatsApp vers le validant, ou message à copier sans numéro. Depuis la page du questionnaire, seulement si le client avait déjà une consultation publiée (une première passe par l'invitation de la fiche).
- **Suivi promis** : avant la confirmation du client, ni « En préparation » ni bouton de publication, seulement « Pas encore confirmée par le client… ».
- **Porte** : la confirmation de « Marquer l'étape franchie » ajoute « Attention : cette version compte N refus et M réserves. La règle de la porte demande un accord complet avant de franchir l'étape. » quand il y a refus, réserve ou accord sous 100 % (cahier métier, Q2) ; le geste reste possible.

---

## MODULE RELEVÉ TERRAIN (relevé topographique au télémètre, projet ITAMPOLO) · phase 2, v3.154.0 (RELEVE-CC-01 à 07)

### 🎯 Objectif
Relever une parcelle d’environ 0,25 ha sans géomètre, avec un télémètre qui donne une distance et une pente : trois bornes principales calées entre elles, puis des stations placées par leurs distances aux bornes, des bornes éphémères quand une borne est cachée, une carte avec les courbes de niveau, et les exports (tableau des points, plan en PDF, sauvegarde).

### 📍 Adresse et construction
- Adresse directe **`https://1sakely.org/releve/`**, entrée légère à part (`frontend/releve/index.html`, `vite.releve.config.ts`), son propre service hors ligne (`/releve/sw.js`, liste `/releve/precache.json`), installable en icône. **Hors du sélecteur de modules** jusqu’à la phase 3.
- Code dans `frontend/src/modules/releve-terrain/` : `calcul/` (règles du PRD, pur et testé), `db/` (données), `etat/` (relevé calculé), `ecrans/` (écrans 2 à 12, trois registres), `exports/` (CSV, PDF chargé au toucher, sauvegarde `.releve.json`).

### 👤 Qui peut l’utiliser
- **Sans compte (D28)** : tout ce qui est saisi reste sur le téléphone. Aucun appel au serveur, aucun Supabase dans ce module pour l’instant (phase 3, RELEVE-CC-08 : compte, partage, envoi au serveur).

### 🗄️ Où vivent les données
- Base IndexedDB **`ReleveTerrainDB`** du téléphone (domaines, chantiers, relevés, objets, clés), écrite par un seul écrivain `db/depot.ts` (numéro de révision, refus d’une écriture d’un autre onglet périmée).
- Rien n’est envoyé : le seul moyen de déplacer un relevé est la sauvegarde exportée puis rouverte (« Remplacer » ou « Garder les deux »).
- Le service hors ligne de l’hôte épargne les caches `releve-` et ne sert jamais la navigation de `/releve/`.

### 🔄 Parcours
Accueil (domaines, chantiers, « Reprendre ») → chantier → « + Nouveau relevé » → étape 1 Bornes (lettres, noms, plan facultatif, ou « Bornes déjà calées » qui saute le calage) → étape 2 Calage (3 lectures et décamètre par côté, cap à la boussole ou à la main, contrôle du plan) → étape 3 Stations (saisie au pavé, résultat en moins d’une seconde, station rouge, bornes éphémères) → étape 4 Résultats (courbes, comparaison au plan, exports, réglages des seuils). Carte : stations, bornes, courbes, zones à éviter pour une borne éphémère.

### ❌ Ce qui N’est PAS le comportement attendu
- Une page vide sur le terrain : une erreur d’écran affiche « Un problème est survenu » avec « Recharger » (les mesures restent sur le téléphone).
- Un relevé perdu en mode avion, téléphone éteint ou navigateur fermé.

## 🔄 PROCÉDURE DE MISE À JOUR DE CE DOCUMENT

**Obligatoire quand :**
- Un nouveau module est créé
- Le comportement d'un module existant change
- Une décision architecturale impacte le flux utilisateur

**Qui met à jour :** AGENT 13 lors de la clôture de session, avec validation de Joël.

**Format de mise à jour :**
1. Ajouter la nouvelle section MODULE N
2. Mettre à jour le tableau récapitulatif
3. Mettre à jour la carte des modules
4. Dater la modification

---

*Dernière mise à jour : 2026-06-06 — Module gestion-eau : **Iconographie systématique (style BazarKELY en charte AHUVI vert/or) + graphiques clés** (niveau bassin, débit pompes, conso/compteur, conso+montant facturé/période) ; briques EauStatCard/EauIconButton/EauEmptyState/EauListIcon ; recolorisation complète bleu/violet → AHUVI ; évolution additive et cosmétique (v3.24.0). Précédemment : aide contextuelle dépliable (v3.23.0), Phase 4 v3.21.0, bassin/débit v3.22.0. Module COMPLET — validé live ADMIN sur 1sakely.org.*
*Validé par : Joël (réponses aux questions interactives)*
