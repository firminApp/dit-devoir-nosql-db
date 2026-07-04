# Architecture du cluster — Partie 1

## 1. Schéma logique

```
                        ┌─────────────────────────┐
        Application ───▶ │        mongos           │  (routeur, port 27017)
                        │   (aucune donnée stockée) │
                        └────────────┬────────────┘
                                     │  métadonnées / routage
                        ┌────────────▼────────────┐
                        │   Config Server (configrs) │  cfg1
                        │   catalogue, chunks, zones  │
                        └────────────┬────────────┘
             ┌───────────────┬───────┴───────┬───────────────┐
      ┌──────▼──────┐ ┌──────▼──────┐ ┌──────▼──────┐ ┌──────▼──────┐
      │  shard1rs   │ │  shard2rs   │ │  shard3rs   │ │  shard4rs   │
      │ 3 membres   │ │  1 membre   │ │  1 membre   │ │  1 membre   │
      │ (a,b,c)     │ │  (shard2)   │ │  (shard3)   │ │  (shard4)   │
      │  Zone BJ    │ │  Zone TG    │ │  Zone CI    │ │  Zone GA    │
      └─────────────┘ └─────────────┘ └─────────────┘ └─────────────┘
```

## 2. Rôle de chaque composant

- **mongos** — routeur de requêtes. Ne stocke aucune donnée ; interroge les config
  servers pour savoir quel(s) shard(s) contien(nen)t les données visées, puis route
  (requête *ciblée*) ou diffuse (*scatter-gather*).
- **Config server (`configrs`)** — stocke le catalogue du cluster : liste des shards,
  découpage en *chunks*, association chunk→shard, définition des *zones*.
- **Shards** — chaque shard est un **replica set** (haute disponibilité). Il détient
  un sous-ensemble des données déterminé par la clé de sharding.

## 3. Pourquoi cette topologie ?

| Choix | Justification |
|-------|---------------|
| ≥ 4 shards | Exigence du devoir ; permet une distribution réelle et le zone-sharding par pays. |
| Shards = replica sets | Tolérance de panne + supports read preference / write concern *majority*. |
| shard1rs à 3 membres | Nécessaire pour **démontrer** la Partie 3 (majority réel, lecture sur secondaire). |
| shards 2-4 à 1 membre | Compromis ressources (laptop). Même schéma extensible à 3 membres. |
| Config server répliqué | En production 3 membres ; ici 1 pour la démo. |
| keyFile | Authentification interne obligatoire dès qu'on shard + active l'auth client. |

### Passage en production
Chaque shard passerait à 3 membres (12 `mongod`), le config server à 3 membres, et
l'on ajouterait ≥ 2 `mongos` derrière un load-balancer. Le keyFile serait remplacé
par de l'authentification **x.509** et TLS activé sur tous les liens.

## 4. Flux de démarrage (orchestré par `setup.sh`)

1. Génération du keyFile partagé (`openssl rand`).
2. `docker compose up` — tous les `mongod`/`mongos` démarrent avec `--keyFile`.
3. `rs.initiate()` sur le config RS puis sur chaque shard RS (exception localhost).
4. Création du compte `root` (exception localhost, avant que tout compte n'existe).
5. `sh.addShard()` × 4 via mongos (authentifié).
6. `sh.enableSharding()` + `sh.shardCollection()` + définition des **zones**.
7. Création des rôles et utilisateurs applicatifs (RBAC).

## 5. Vérification
```bash
make status     # sh.status() : shards, chunks, zones, balancer
```
Points à vérifier dans la sortie :
- 4 shards listés (`shard1rs … shard4rs`) ;
- collections `urbanmove.users`, `urbanmove.trips`, `urbanmove.payments` shardées ;
- 4 zones (`BJ, TG, CI, GA`) et leurs plages sur `urbanmove.trips` ;
- balancer actif et chunks répartis.
```
