// Partie 1 + Partie 4 — Activation du sharding et choix des clés par collection.
// Exécuté sur mongos, authentifié en tant que root.
//
// Choix des clés (justifiés en détail dans docs/RAPPORT.md, Partie 4) :
//   - users    : { _id: "hashed" }         -> distribution uniforme, écritures réparties
//   - trips    : { country: 1, requested_at: 1 } + ZONES  -> résidence des données par pays
//   - payments : { user_id: 1, created_at: 1 }            -> requêtes ciblées par client
//
const DB = "urbanmove";

sh.enableSharding(DB);

// ---- users : clé hachée (haut cardinalité, écritures uniformément réparties)
sh.shardCollection(`${DB}.users`, { _id: "hashed" });

// ---- payments : clé composée à préfixe user_id (ciblage des requêtes "mes paiements")
sh.shardCollection(`${DB}.payments`, { user_id: 1, created_at: 1 });

// ---- trips : clé composée ranged (country prefix) pour permettre le ZONE sharding
sh.shardCollection(`${DB}.trips`, { country: 1, requested_at: 1 });

// ------------------------------------------------------------------
// ZONE SHARDING (tag-aware) — résidence des données par pays d'opération
//   Bénin -> shard1rs | Togo -> shard2rs | Côte d'Ivoire -> shard3rs | Gabon -> shard4rs
// ------------------------------------------------------------------
sh.addShardToZone("shard1rs", "BJ");
sh.addShardToZone("shard2rs", "TG");
sh.addShardToZone("shard3rs", "CI");
sh.addShardToZone("shard4rs", "GA");

sh.updateZoneKeyRange(`${DB}.trips`,
  { country: "BJ", requested_at: MinKey }, { country: "BJ", requested_at: MaxKey }, "BJ");
sh.updateZoneKeyRange(`${DB}.trips`,
  { country: "TG", requested_at: MinKey }, { country: "TG", requested_at: MaxKey }, "TG");
sh.updateZoneKeyRange(`${DB}.trips`,
  { country: "CI", requested_at: MinKey }, { country: "CI", requested_at: MaxKey }, "CI");
sh.updateZoneKeyRange(`${DB}.trips`,
  { country: "GA", requested_at: MinKey }, { country: "GA", requested_at: MaxKey }, "GA");

print(">> Sharding activé sur les collections users / payments / trips");
print(">> Zones pays configurées (BJ, TG, CI, GA)");
sh.status();
