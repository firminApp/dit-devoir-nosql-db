# Rapport — MongoDB : Sharding, Sécurité et Performances
**Master IA — Bases de données NoSQL — 2025/2026**
**Dakar Institut of Technology**

- **Groupe :** _(noms des 4–5 étudiants)_
- **Domaine applicatif retenu :** plateforme de mobilité & livraison **UrbanMove**
- **Code source :** `mongodb-cluster/` (voir `README.md`)

---

## Introduction — Choix et justification du domaine applicatif

UrbanMove est une entreprise de transport urbain (VTC, moto-taxi et livraison) opérant
dans plusieurs villes réparties sur quatre marchés d'Afrique de l'Ouest et centrale
(Bénin, Togo, Côte d'Ivoire, Gabon). Chaque jour, la
plateforme enregistre un très grand nombre de **courses** (moto, voiture, livraison),
des **paiements**, et des flux de position en continu. Ce contexte réunit précisément
les contraintes que le devoir demande d'illustrer :

- **Fort volume et croissance** : le nombre de courses croît linéairement avec le
  nombre de villes et d'utilisateurs. Une base mono-serveur atteint vite ses limites
  d'écriture et de stockage → **sharding** (scalabilité horizontale).
- **Multi-pays / résidence des données** : plusieurs juridictions imposent que les
  données d'un pays restent physiquement localisées → **zone sharding** (tag-aware).
- **Charge mixte OLTP + analytics** : d'un côté des écritures intensives (création de
  courses, mises à jour de statut), de l'autre des tableaux de bord et du reporting
  → arbitrage via les **read preferences** et les **read/write concerns**.
- **Données sensibles** : informations personnelles des clients et transactions
  financières → **authentification** forte et **autorisations** fines (RBAC).

### Modèle de données

| Collection | Contenu | Volumétrie |
|---|---|---|
| `users` | riders (clients) | ~ 5 000 |
| `providers` | conducteurs (chauffeurs & livreurs) | ~ 1 500 |
| `trips` | courses (collection centrale, la plus volumineuse) | ~ 200 000 |
| `payments` | transactions liées aux courses complétées | ~ 120 000 |

Choix de modélisation : les coordonnées de départ/arrivée sont **embarquées** dans le
document `trips` (accès systématique avec la course, pas de requête indépendante),
tandis que `user_id` et `provider_id` sont des **références** (entités partagées,
mises à jour indépendamment). Ce compromis embedding/referencing suit la règle
« ce qui est lu ensemble est stocké ensemble ».

---

## Partie 1 — Architecture de Sharding

### 1.1 Topologie déployée

Le cluster comprend **quatre shards**, un serveur de configuration et un routeur,
conformément à l'exigence « au moins quatre shards » :

| Composant | Réplica set | Nœuds | Rôle |
|---|---|---|---|
| Config server | `configrs` | cfg1 | catalogue du cluster (shards, chunks, zones) |
| Shard 1 | `shard1rs` | shard1a, shard1b, shard1c | **3 membres** (HA + démo Partie 3) |
| Shard 2 | `shard2rs` | shard2 | 1 membre |
| Shard 3 | `shard3rs` | shard3 | 1 membre |
| Shard 4 | `shard4rs` | shard4 | 1 membre |
| Routeur | — | mongos | point d'entrée applicatif (port 27017) |

Le schéma complet figure dans `docs/ARCHITECTURE.md`.

### 1.2 Rôle de chaque composant

- **mongos** ne stocke aucune donnée : il interroge le config server pour connaître la
  localisation des chunks, puis **route** la requête vers le(s) shard(s) concerné(s).
- **Config server** conserve les métadonnées : liste des shards, découpage en chunks,
  correspondance chunk→shard et définition des zones.
- **Shards** : chaque shard est un **replica set**, ce qui apporte la haute
  disponibilité (basculement automatique) et permet la réplication.

### 1.3 Justification des choix

- **4 shards** : minimum requis ; permet de démontrer une vraie répartition et
  d'attribuer une zone par pays d'opération.
- **Shards en replica set** : sans réplication, une panne de nœud rend une partie des
  données indisponible ; la réplication est aussi le prérequis des démonstrations de
  cohérence (Partie 3).
- **shard1rs à 3 membres** : il faut au moins 3 membres pour que `w:"majority"` et la
  lecture sur secondaire aient un sens réel. Les shards 2-4 sont mono-membres pour
  tenir sur une machine de développement ; le schéma est identique et extensible.

### 1.4 Mise en œuvre et vérification

Le déploiement est entièrement automatisé (`setup.sh`) : génération du keyFile,
démarrage des conteneurs, `rs.initiate()` sur chaque réplica set, création des comptes,
`sh.addShard()` × 4, puis sharding des collections et définition des zones.

> **À insérer :** extrait de `sh.status()` (`make status`) montrant les 4 shards,
> l'état du balancer et la répartition des chunks ; capture de l'exécution de `setup.sh`.

---

## Partie 2 — Sécurité

### 2.1 Authentification

**Authentification interne du cluster (keyFile).** Tous les nœuds partagent un secret
généré par `openssl rand -base64 756`. Ce keyFile sert à l'authentification
membre-à-membre (un nœud non autorisé ne peut pas rejoindre le cluster) et **active
implicitement l'authentification client** : dès lors, aucune connexion anonyme n'est
possible. Le fichier est protégé (`chmod 400`, propriétaire `mongodb`) — MongoDB refuse
de démarrer avec un keyFile trop permissif.

**Authentification client.** Les utilisateurs s'authentifient en SCRAM-SHA-256 avec
`authSource=admin`. Le premier compte (`root`) est créé via l'**exception localhost**,
seul mécanisme permettant de créer le tout premier utilisateur quand l'auth est active.

### 2.2 Autorisation — RBAC et moindre privilège

Quatre profils illustrent le contrôle d'accès basé sur les rôles :

| Utilisateur | Rôle | Périmètre | Usage |
|---|---|---|---|
| `root` | `root` (intégré) | cluster entier | administration |
| `urbanmove_app` | `readWrite` | base `urbanmove` | back-end applicatif |
| `urbanmove_analyst` | `read` | base `urbanmove` | BI / reporting (lecture seule) |
| `urbanmove_dispatch` | `dispatchOperator` **(personnalisé)** | collection `trips` : `find/insert/update` | poste de dispatch |

Le rôle **personnalisé** `dispatchOperator` illustre le principe du moindre privilège :
un opérateur de dispatch peut consulter et mettre à jour les courses, mais ne peut ni
lire les données clients (`users`), ni supprimer une course.

### 2.3 Démonstration du cloisonnement

`make authtest` se connecte en tant que `urbanmove_dispatch` et vérifie que :
1. la lecture de `trips` est **autorisée** ;
2. la lecture de `users` est **refusée** (hors périmètre) ;
3. la suppression dans `trips` est **refusée** (action non accordée).

> **À insérer :** sortie de `make authtest`.

### 2.4 Pistes de renforcement (production)
Authentification **x.509** à la place du keyFile, **TLS** sur toutes les connexions,
chiffrement **au repos** (WiredTiger encryption), audit, rotation des secrets.

---

## Partie 3 — Types de cohérence

MongoDB offre un modèle de cohérence **ajustable** : on choisit, requête par requête,
le compromis entre latence, débit et garanties.

### 3.1 Write Concern (`w`, `j`, `wtimeout`)

Le write concern définit le niveau d'accusé de réception d'une écriture.

| Niveau | Confirmé quand… | Durabilité | Latence |
|---|---|---|---|
| `w:1` | le primaire a écrit | faible (rollback possible) | la plus faible |
| `w:1, j:true` | + journalisé sur disque | moyenne | + |
| `w:"majority"` | la majorité des membres a répliqué | forte (pas de rollback) | + élevée |
| `w:"majority", j:true` | majorité + journal | maximale | la plus forte |

`wtimeout` protège l'application d'un blocage si la majorité n'est pas atteignable.

> **À insérer :** tableau des temps mesurés par `scripts/consistency/01-write-concern.js`.

### 3.2 Read Concern

Le read concern définit quelles données une lecture est autorisée à voir.

| Niveau | Garantie |
|---|---|
| `local` | données du nœud interrogé, potentiellement non répliquées (rollback possible) |
| `majority` | uniquement les données confirmées par la majorité — pas de *dirty read* |
| `linearizable` | reflète toutes les écritures `majority` terminées avant la lecture |
| `snapshot` | vue cohérente d'un instantané (utilisé par les transactions) |

`majority` garantit qu'on ne lit jamais une donnée susceptible d'être annulée lors d'un
basculement de primaire.

> **À insérer :** sortie de `scripts/consistency/02-read-concern.js`.

### 3.3 Read Preference

La read preference indique **quel membre** du réplica set sert la lecture.

| Mode | Comportement | Cas d'usage |
|---|---|---|
| `primary` | toujours le primaire | lectures critiques, à jour |
| `primaryPreferred` | primaire sinon secondaire | disponibilité |
| `secondary` | uniquement secondaires | délestage du primaire |
| `secondaryPreferred` | secondaire sinon primaire | **BI / reporting** |
| `nearest` | latence la plus faible | multi-région |

Démonstration réelle sur `shard1rs` (3 membres) via `make readpref` : on observe quel
hôte répond selon le mode. Compromis clé : BI en `secondaryPreferred` pour ne pas
charger le primaire, lectures critiques en `primary` + `readConcern:majority`.

> **À insérer :** sortie de `scripts/consistency/03-read-preference.js`.

### 3.4 Positionnement CAP

En cas de **partition réseau** (P), MongoDB privilégie la **cohérence** (C) au
détriment de la disponibilité (A) : si le primaire est isolé, il se rétrograde et les
écritures sont refusées jusqu'à l'élection d'un nouveau primaire. MongoDB est donc un
système **CP**. Les read/write concerns permettent de moduler finement ce curseur
cohérence ↔ latence selon les besoins de chaque requête.

---

## Partie 4 — Types de clés de sharding

### 4.1 Comparaison des stratégies

| Stratégie | Distribution des écritures | Requêtes ciblées | Requêtes de plage | Résidence | Risque principal |
|---|---|---|---|---|---|
| **Hashed** | Excellente (uniforme) | sur égalité de clé | Non → *broadcast* | Non | perte de localité |
| **Ranged** | Inégale possible | Oui | Oui (efficace) | Partielle | *hot-spot* si clé monotone |
| **Ranged + Zones** | Contrôlée par zone | Oui (via préfixe) | Oui | **Oui (par pays)** | complexité de configuration |

Rappel : une **requête ciblée** n'interroge qu'un shard (rapide) ; une requête sans le
préfixe de clé déclenche un **scatter-gather** (tous les shards → coûteux).

### 4.2 Choix retenus et justification

- **`users` → `{ _id: "hashed" }`.** Les `_id` (ObjectId) sont quasi-monotones : une clé
  *ranged* créerait un hot-spot sur le dernier shard. Le hachage répartit les écritures
  uniformément. On accepte de perdre les requêtes de plage sur `_id` (non pertinentes).

- **`trips` → `{ country: 1, requested_at: 1 }` + zones.** Le préfixe `country` permet
  (a) le **zone sharding** : les courses d'un pays restent sur le shard de ce pays
  (résidence des données), et (b) le **ciblage** : toute requête filtrée par pays ne
  frappe qu'un shard. Le suffixe `requested_at` assure une bonne cardinalité à
  l'intérieur d'un pays et sert les requêtes temporelles.

- **`payments` → `{ user_id: 1, created_at: 1 }`.** La requête dominante est « les
  paiements d'un client » : le préfixe `user_id` la rend ciblée sur un seul shard.

**Zones configurées :** `BJ→shard1rs`, `TG→shard2rs`, `CI→shard3rs`, `GA→shard4rs`.

### 4.3 Démonstration (`make shardkeys`)

Le script montre :
- `getShardDistribution()` : répartition physique réelle par collection ;
- que les courses `country:'BJ'` résident bien sur `shard1rs` (zone) ;
- une requête **ciblée** (`{country:'BJ'}`, 1 shard) vs **scatter-gather**
  (`{trip_type:'moto'}`, 4 shards), avec le nombre de shards interrogés et le temps.

> **À insérer :** sorties de `getShardDistribution()` et du comparatif ciblée/broadcast.

---

## Partie 5 — Performances de requêtes

### 5.1 Indexation

Les index créés (`scripts/performance/01-indexes.js`) correspondent aux requêtes
applicatives fréquentes :

| Index | Collection | Requête servie |
|---|---|---|
| `{city:1, requested_at:-1}` | trips | dashboard : courses d'une ville sur une période |
| `{status:1, trip_type:1}` | trips | analytics par statut / type |
| `{pickup:"2dsphere"}` | trips | recherche géospatiale (points de départ) |
| `{user_id:1, requested_at:-1}` | trips | historique d'un client |
| `{method:1, created_at:-1}` | payments | réconciliation par moyen de paiement |
| `{country:1, active:1}` | providers | chauffeurs actifs par pays |

### 5.2 Plans d'exécution (`make explain`)

`explain("executionStats")` permet de comparer un balayage complet **COLLSCAN** (sans
index) à un parcours d'index **IXSCAN**. Indicateurs à commenter :
`totalDocsExamined`, `totalKeysExamined`, `executionTimeMillis`, et le ratio
**documents examinés / retournés** (proche de 1 = optimal).

> **À insérer :** captures montrant COLLSCAN vs IXSCAN et l'écart de docs examinés.

### 5.3 Pipelines d'agrégation (`make agg`)

Cinq analyses métier : CA & volume par pays/type, top 5 villes, taux d'annulation par
pays, CA mensuel (série temporelle) et jointure `$lookup` sur les chauffeurs les plus
actifs. `allowDiskUse:true` autorise le tri sur disque pour les gros groupes.

> **À insérer :** résultats et temps de chaque pipeline.

### 5.4 Benchmarks (`make perf`)

**Machine de test :** _(CPU / RAM / OS)_ — **Jeu :** _(NB_TRIPS)_ courses.

| Benchmark | Sans optimisation | Avec optimisation | Gain |
|---|---|---|---|
| Filtre `city + date` | ___ ms (COLLSCAN) | ___ ms (IXSCAN) | ×___ |
| Ciblée vs broadcast | ___ ms (1 shard) | ___ ms (4 shards) | — |
| Agrégation CA / pays | ___ ms | — | — |

> **À insérer :** valeurs de `scripts/performance/04-benchmark.js` + graphique.

---

## Partie 6 — Use case intégrateur

### Scénario : tableau de bord opérationnel multi-pays UrbanMove

Un **dispatcher** basé au Bénin supervise en temps réel les courses de son pays ;
en parallèle, l'équipe **BI** du siège calcule chaque nuit le chiffre d'affaires
consolidé par pays. Ce use case a été choisi parce qu'il mobilise **toutes** les
parties précédentes en un seul flux cohérent :

| Étape du scénario | Mécanisme mobilisé | Partie |
|---|---|---|
| Création massive de courses | écritures réparties par clé de sharding | 1, 4 |
| Le dispatcher n'accède qu'aux courses | rôle personnalisé `dispatchOperator` | 2 |
| Courses d'un pays servies par un seul shard | zone sharding + requête ciblée | 4, 5 |
| Confirmation d'un paiement critique | `writeConcern:"majority"` | 3 |
| Reporting BI sans charger la production | read preference `secondaryPreferred` | 3 |
| Dashboard « top villes / CA mensuel » | index + pipeline d'agrégation | 5 |

**Argumentaire.** La complexité vient de la coexistence de deux profils de charge
opposés (opérationnel temps réel vs analytique lourd) sur les mêmes données, avec une
contrainte de résidence par pays. L'architecture y répond en isolant les pays par zones,
en dirigeant l'analytique vers les secondaires, et en réservant la cohérence forte aux
opérations financières.

> **En soutenance :** dérouler le scénario en direct, une commande `make` par étape.

---

## Conclusion

L'architecture proposée démontre comment MongoDB adresse conjointement la
**scalabilité** (sharding horizontal), la **résidence des données** (zones par pays),
la **sécurité** (authentification interne + RBAC) et la **performance** (indexation,
requêtes ciblées, agrégations). Le modèle de cohérence ajustable permet d'arbitrer
finement entre latence et garanties selon chaque requête.

**Limites de la maquette :** shards 2-4 mono-membres et config server unique (choix de
ressources). En production, chaque shard serait un replica set à 3 membres, le config
server répliqué, avec plusieurs `mongos` derrière un load-balancer, TLS et
authentification x.509.

**Répartition du travail :** _(à compléter par le groupe)._

---

## Annexes
- Extraits de configuration : `docker-compose.yml`, `scripts/init/`.
- Sorties complètes des commandes `make` (status, authtest, consistency, shardkeys, perf).
- Diagramme du modèle de données.
