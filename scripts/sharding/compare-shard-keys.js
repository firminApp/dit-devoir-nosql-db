// Partie 4 — Analyse comparée des stratégies de clé de sharding.
// Exécuté sur mongos, authentifié. À lancer APRÈS la génération des données.
//
// Rappel des choix (justifiés dans docs/RAPPORT.md) :
//   users    : { _id: "hashed" }                -> répartition uniforme
//   trips    : { country: 1, requested_at: 1 } + ZONES -> résidence + requêtes ciblées
//   payments : { user_id: 1, created_at: 1 }     -> ciblage par client
const DB = db.getSiblingDB("urbanmove");

function banner(t) { print("\n" + "=".repeat(70) + "\n" + t + "\n" + "=".repeat(70)); }

// ---------------------------------------------------------------
banner("1. RÉPARTITION PHYSIQUE DES DONNÉES (chunks par shard)");
["users", "trips", "payments"].forEach(c => {
  print(`\n--- ${c} ---`);
  DB[c].getShardDistribution();
});

// ---------------------------------------------------------------
banner("2. ZONE SHARDING (trips) — la donnée d'un pays reste sur son shard");
// Requête CIBLÉE : le préfixe country permet de router vers un seul shard (la zone).
const targeted = DB.trips.find({ country: "BJ" }).explain("queryPlanner");
print("Requête { country:'BJ' } -> shards visés :");
printjson(Object.keys(targeted.queryPlanner.winningPlan.shards
  ? {} : {}) ); // compat : on affiche la section shards ci-dessous
printjson(targeted.queryPlanner.winningPlan.shards
  ? targeted.queryPlanner.winningPlan.shards.map(s => s.shardName)
  : targeted.shards ? Object.keys(targeted.shards) : "voir explain complet");

// ---------------------------------------------------------------
banner("3. REQUÊTE CIBLÉE vs SCATTER-GATHER (broadcast)");
function shardsHit(filter, label) {
  const e = DB.trips.find(filter).explain("executionStats");
  const stats = e.executionStats;
  const nShards = e.queryPlanner.winningPlan.shards
    ? e.queryPlanner.winningPlan.shards.length
    : (stats.executionStages && stats.executionStages.shards
        ? stats.executionStages.shards.length : "?");
  print(`  ${label.padEnd(45)} shards interrogés = ${nShards}, ` +
        `docs examinés = ${stats.totalDocsExamined}, ` +
        `temps = ${stats.executionTimeMillis} ms`);
}
shardsHit({ country: "BJ" },                 "AVEC préfixe de clé (ciblée)");
shardsHit({ trip_type: "moto" },            "SANS préfixe de clé (scatter-gather)");
shardsHit({ country: "TG", trip_type: "car" }, "préfixe + filtre (ciblée)");

// ---------------------------------------------------------------
banner("4. TABLEAU COMPARATIF (voir RAPPORT.md pour l'analyse détaillée)");
print(`
 Stratégie   | Distribution écritures | Requêtes ciblées | Requêtes de plage | Résidence données
 ------------|------------------------|------------------|-------------------|------------------
 hashed      | Excellente (uniforme)  | Sur égalité clé  | NON (broadcast)   | NON
 ranged      | Risque de hot-spot     | Oui              | OUI (efficace)    | Partielle
 ranged+zone | Contrôlée par zone     | Oui (préfixe)    | OUI               | OUI (par pays)
`);
