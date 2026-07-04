#!/usr/bin/env bash
# ============================================================================
#  setup.sh — Déploiement complet du cluster MongoDB shardé (UrbanMove)
#  Ordre : keyfile -> up -> replica sets -> comptes -> shards -> collections/zones
# ============================================================================
set -euo pipefail
cd "$(dirname "$0")"

# Charge les variables (.env)
set -a; source .env; set +a

DC="docker compose"
say()  { printf "\n\033[1;36m>>> %s\033[0m\n" "$*"; }
ok()   { printf "    \033[0;32m✓ %s\033[0m\n" "$*"; }

# mongosh via stdin dans un conteneur donné
msh()  { local svc="$1"; shift; $DC exec -T "$svc" mongosh --quiet "$@"; }

wait_ping() {
  local svc="$1"
  printf "    attente démarrage %s" "$svc"
  for _ in $(seq 1 60); do
    if $DC exec -T "$svc" mongosh --quiet --eval 'db.adminCommand("ping").ok' >/dev/null 2>&1; then
      echo " ok"; return 0; fi
    printf "."; sleep 2
  done
  echo " ÉCHEC"; return 1
}

wait_primary() {
  local svc="$1"
  printf "    attente élection primaire (%s)" "$svc"
  for _ in $(seq 1 60); do
    if $DC exec -T "$svc" mongosh --quiet --eval 'quit(db.hello().isWritablePrimary ? 0 : 1)' >/dev/null 2>&1; then
      echo " ok"; return 0; fi
    printf "."; sleep 2
  done
  echo " ÉCHEC"; return 1
}

# ---------------------------------------------------------------------------
say "1/8  Génération du keyFile (auth interne du cluster)"
bash scripts/security/generate-keyfile.sh

say "2/8  Démarrage des conteneurs"
$DC up -d
for s in cfg1 shard1a shard1b shard1c shard2 shard3 shard4; do wait_ping "$s"; done

say "3/8  Initialisation des replica sets"
msh cfg1    < scripts/init/01-configrs.js
msh shard1a < scripts/init/02-shard1rs.js
msh shard2  < scripts/init/03-shard2rs.js
msh shard3  < scripts/init/04-shard3rs.js
msh shard4  < scripts/init/05-shard4rs.js
wait_primary cfg1
wait_primary shard1a
wait_primary shard2
wait_primary shard3
wait_primary shard4
ok "replica sets prêts"

say "4/8  Création du compte root (exception localhost)"
$DC exec -T -e ROOT_USER -e ROOT_PWD cfg1    mongosh --quiet < scripts/security/01-create-root.js
# Compte root sur shard1rs pour la démo read-preference (connexion directe)
$DC exec -T -e ROOT_USER -e ROOT_PWD shard1a mongosh --quiet < scripts/security/01-create-root.js
ok "compte root créé"

say "5/8  Attente du routeur mongos"
wait_ping mongos

say "6/8  Enregistrement des 4 shards"
$DC exec -T mongos mongosh --quiet -u "$ROOT_USER" -p "$ROOT_PWD" --authenticationDatabase admin \
  < scripts/init/06-add-shards.js

say "7/8  Sharding des collections + zones pays"
$DC exec -T mongos mongosh --quiet -u "$ROOT_USER" -p "$ROOT_PWD" --authenticationDatabase admin \
  < scripts/init/07-shard-collections.js

say "8/8  Rôles et utilisateurs applicatifs (RBAC)"
$DC exec -T -e APP_USER -e APP_PWD -e ANALYST_USER -e ANALYST_PWD -e DISPATCH_USER -e DISPATCH_PWD \
  mongos mongosh --quiet -u "$ROOT_USER" -p "$ROOT_PWD" --authenticationDatabase admin \
  < scripts/security/02-roles-users.js

say "CLUSTER PRÊT ✅"
cat <<EOF

  Connexion admin (mongos)  :
    mongosh "mongodb://$ROOT_USER:$ROOT_PWD@localhost:27017/?authSource=admin"

  Connexion applicative      :
    mongosh "mongodb://$APP_USER:$APP_PWD@localhost:27017/urbanmove?authSource=admin"

  Étapes suivantes :
    make data        # générer le jeu de données ($NB_TRIPS trips)
    make indexes     # créer les index
    make perf        # benchmarks
    make consistency # démos de cohérence
    make shardkeys   # analyse des clés de sharding
    make status      # sh.status()
EOF
