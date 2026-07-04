# Devoir MongoDB — Sharding, Sécurité & Performances
### Master IA · Bases de données NoSQL · Domaine applicatif : **Mobilité / Livraison (UrbanMove)**

Cluster MongoDB shardé complet, déployé avec Docker, couvrant les 6 parties du devoir.

---

## 1. Prérequis
- Docker + Docker Compose v2
- `openssl` (génération du keyFile)
- ~5 Go de RAM libre (8 conteneurs `mongod`)

## 2. Déploiement en une commande
```bash
cd mongodb-cluster
make setup      # keyfile + cluster + replica sets + sécurité + shards + zones
make data       # jeu de données (par défaut 200 000 courses)
make indexes    # index de la Partie 5
```

## 3. Exécuter les démonstrations (une par partie)
```bash
make status        # Partie 1 — sh.status(), topologie du cluster
make authtest      # Partie 2 — cloisonnement des autorisations (RBAC)
make consistency   # Partie 3 — write concern & read concern
make readpref      # Partie 3 — read preference (shard1rs, 3 membres)
make shardkeys     # Partie 4 — comparaison hashed / ranged / zones
make explain       # Partie 5 — plans d'exécution (COLLSCAN vs IXSCAN)
make agg           # Partie 5 — pipelines d'agrégation métier
make perf          # Partie 5 — benchmarks chiffrés
```

## 4. Arrêt / réinitialisation
```bash
make down          # arrête les conteneurs (données conservées)
make destroy       # supprime conteneurs + volumes + keyfile (RAZ totale)
```

---

## 5. Topologie du cluster (Partie 1)

| Composant | Réplica set | Conteneurs | Port hôte | Rôle |
|-----------|-------------|------------|-----------|------|
| Config server | `configrs` | cfg1 | 27019 | métadonnées du cluster |
| Shard 1 | `shard1rs` | shard1a/b/c | 27111-27113 | **3 membres** (sert la Partie 3) |
| Shard 2 | `shard2rs` | shard2 | 27121 | 1 membre |
| Shard 3 | `shard3rs` | shard3 | 27131 | 1 membre |
| Shard 4 | `shard4rs` | shard4 | 27141 | 1 membre |
| Routeur | — | mongos | **27017** | point d'entrée applicatif |

> Le shard 1 possède 3 membres pour démontrer read preference / writeConcern *majority*.
> En production, **tous** les shards seraient des replica sets à 3 membres (voir `docs/ARCHITECTURE.md`).

## 6. Modèle de données (domaine UrbanMove)

| Collection | Clé de sharding | Stratégie | Justification |
|------------|-----------------|-----------|---------------|
| `users` | `{ _id: "hashed" }` | Hashed | écritures uniformes, forte cardinalité |
| `trips` | `{ country: 1, requested_at: 1 }` | Ranged + **Zones** | résidence des données par pays + requêtes ciblées |
| `payments` | `{ user_id: 1, created_at: 1 }` | Ranged composé | historique de paiement d'un client (ciblé) |
| `providers` | non shardée | — | petite collection de référence |

**Zones (data residency) :** `BJ→shard1rs`, `TG→shard2rs`, `CI→shard3rs`, `GA→shard4rs`.

## 7. Comptes (Partie 2 — Sécurité)

| Utilisateur | Rôle | Périmètre |
|-------------|------|-----------|
| `root` | `root` | administration du cluster |
| `urbanmove_app` | `readWrite` | base `urbanmove` (application) |
| `urbanmove_analyst` | `read` | base `urbanmove` (BI, lecture seule) |
| `urbanmove_dispatch` | `dispatchOperator` *(custom)* | `trips` uniquement, actions `find/insert/update` |

Authentification interne du cluster : **keyFile** partagé (active de facto `--auth`).

## 8. Arborescence
```
mongodb-cluster/
├── docker-compose.yml        # topologie du cluster
├── .env                      # paramètres (mots de passe, volumes de données)
├── setup.sh                  # déploiement orchestré
├── Makefile                  # raccourcis (make setup / data / perf ...)
├── security/keyfile          # généré — NE PAS committer en réel
├── scripts/
│   ├── init/                 # replica sets, addShard, sharding, zones
│   ├── security/             # keyfile, root, rôles/users, test RBAC
│   ├── data/                 # générateur de jeu de données
│   ├── consistency/          # write/read concern, read preference
│   ├── sharding/             # comparaison des clés de sharding
│   └── performance/          # index, explain, agrégations, benchmark
└── docs/
    ├── ARCHITECTURE.md       # schéma & justification de l'architecture
    └── RAPPORT.md            # squelette du rapport à rendre (6 parties)
```

## 9. Correspondance parties du devoir → livrables

| Partie | Sujet | Où |
|--------|-------|----|
| 1 | Architecture de sharding | `docker-compose.yml`, `scripts/init/`, `make status` |
| 2 | Sécurité | `scripts/security/`, `make authtest` |
| 3 | Types de cohérence | `scripts/consistency/`, `make consistency readpref` |
| 4 | Clés de sharding | `scripts/init/07`, `scripts/sharding/`, `make shardkeys` |
| 5 | Performances | `scripts/performance/`, `make indexes explain agg perf` |
| 6 | Use case | `docs/RAPPORT.md` §6 (fil rouge de la soutenance) |
