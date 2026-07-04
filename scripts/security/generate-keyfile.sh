#!/usr/bin/env bash
# Partie 2 — Génère le keyFile partagé pour l'authentification INTERNE du cluster.
# Tous les nœuds (config, shards, mongos) partagent ce secret : il sert à la fois
# à l'authentification membre-à-membre et active de facto l'authentification client.
set -euo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)/../security"
mkdir -p "$DIR"
KEYFILE="$DIR/keyfile"
if [[ -f "$KEYFILE" ]]; then
  echo ">> keyfile déjà présent : $KEYFILE"
else
  openssl rand -base64 756 > "$KEYFILE"
  chmod 600 "$KEYFILE"
  echo ">> keyfile généré : $KEYFILE"
fi
