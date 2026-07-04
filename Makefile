# ============================================================
#  Makefile — pilotage du cluster MongoDB shardé (UrbanMove)
# ============================================================
include .env
export

MONGOS_ADMIN = docker compose exec -T mongos mongosh --quiet -u $(ROOT_USER) -p $(ROOT_PWD) --authenticationDatabase admin
SHARD1_URI   = "mongodb://$(ROOT_USER):$(ROOT_PWD)@shard1a:27017,shard1b:27017,shard1c:27017/?replicaSet=shard1rs&authSource=admin"

.PHONY: help up down destroy setup data indexes perf explain agg consistency readpref shardkeys authtest status logs shell

help:
	@echo "Cibles disponibles :"
	@echo "  make setup        Déploiement complet (keyfile+cluster+sécurité+shards)"
	@echo "  make data         Génère le jeu de données ($(NB_TRIPS) trips)"
	@echo "  make indexes      Crée les index (Partie 5)"
	@echo "  make explain      Plans d'exécution (Partie 5)"
	@echo "  make agg          Pipelines d'agrégation (Partie 5)"
	@echo "  make perf         Benchmarks (Partie 5)"
	@echo "  make consistency  Write & Read concern (Partie 3)"
	@echo "  make readpref     Read preference sur shard1rs (Partie 3)"
	@echo "  make shardkeys    Analyse des clés de sharding (Partie 4)"
	@echo "  make authtest     Test du cloisonnement RBAC (Partie 2)"
	@echo "  make status       sh.status()"
	@echo "  make down         Arrête les conteneurs"
	@echo "  make destroy      Supprime conteneurs + volumes (RAZ totale)"

up:
	docker compose up -d

setup:
	./setup.sh

data:
	docker compose exec -T -e NB_USERS=$(NB_USERS) -e NB_PROVIDERS=$(NB_PROVIDERS) -e NB_TRIPS=$(NB_TRIPS) \
	  mongos mongosh --quiet -u $(ROOT_USER) -p $(ROOT_PWD) --authenticationDatabase admin < scripts/data/generate-data.js

indexes:
	$(MONGOS_ADMIN) < scripts/performance/01-indexes.js

explain:
	$(MONGOS_ADMIN) < scripts/performance/02-explain-plans.js

agg:
	$(MONGOS_ADMIN) < scripts/performance/03-aggregations.js

perf:
	$(MONGOS_ADMIN) < scripts/performance/04-benchmark.js

consistency:
	$(MONGOS_ADMIN) < scripts/consistency/01-write-concern.js
	$(MONGOS_ADMIN) < scripts/consistency/02-read-concern.js

readpref:
	docker compose exec -T mongos mongosh --quiet $(SHARD1_URI) < scripts/consistency/03-read-preference.js

shardkeys:
	$(MONGOS_ADMIN) < scripts/sharding/compare-shard-keys.js

authtest:
	docker compose exec -T mongos mongosh --quiet "mongodb://$(DISPATCH_USER):$(DISPATCH_PWD)@localhost:27017/urbanmove?authSource=admin" < scripts/security/03-test-authorizations.js

status:
	$(MONGOS_ADMIN) --eval "sh.status()"

logs:
	docker compose logs -f --tail=50

shell:
	docker compose exec mongos mongosh -u $(ROOT_USER) -p $(ROOT_PWD) --authenticationDatabase admin

down:
	docker compose down

destroy:
	docker compose down -v
	rm -f security/keyfile
