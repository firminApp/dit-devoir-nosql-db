// Partie 3 — COHÉRENCE : démonstration des read concerns.
// À exécuter contre mongos (authentifié).
//
//   "local"       -> données du nœud interrogé, éventuellement non répliquées (rollback possible)
//   "majority"    -> uniquement les données confirmées par la majorité (pas de rollback)
//   "linearizable"-> lecture linéarisable (voit toutes les écritures majority terminées avant)
//   "snapshot"    -> lecture cohérente d'un instantané (transactions)
const c = db.getSiblingDB("urbanmove").demo_consistency;
c.drop();
c.insertOne({ _id: 1, v: "valeur-initiale" }, { writeConcern: { w: "majority" } });

function readWith(rc) {
  const t0 = Date.now();
  const doc = c.find({ _id: 1 }).readConcern(rc).next();
  print(`  readConcern:${rc.padEnd(13)} -> v="${doc.v}"  (${Date.now() - t0} ms)`);
}

print("== Read Concern — niveaux de garantie de lecture ==");
readWith("local");
readWith("majority");
readWith("linearizable"); // nécessite readPreference primary

print("\nNote : 'majority' garantit qu'on ne lit jamais une donnée susceptible d'être annulée");
print("       lors d'un basculement de primaire (pas de dirty read).");
c.drop();
