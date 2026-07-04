// Partie 3 — COHÉRENCE : démonstration des read preferences (répartition des lectures).
// À exécuter DIRECTEMENT contre shard1rs (3 membres). Lancer via :  make readpref
//
//   primary            -> toujours le primaire (cohérence forte, lecture à jour)
//   primaryPreferred   -> primaire si dispo, sinon secondaire
//   secondary          -> uniquement secondaires (déleste le primaire, lecture éventuellement en retard)
//   secondaryPreferred -> secondaire si dispo, sinon primaire
//   nearest            -> le membre à plus faible latence (primaire OU secondaire)
//
// Méthode : on lit `explain().serverInfo.host`, qui indique le nœud ayant RÉELLEMENT
// servi la lecture. (La commande `hello` est toujours servie par le primaire et ne
// permet donc pas d'observer le routage — c'est un piège classique.)
const col = db.getSiblingDB("urbanmove").demo_readpref;
col.drop();
col.insertOne({ _id: 1, msg: "hello" }, { writeConcern: { w: "majority" } });

// Hôte du primaire = référence pour étiqueter les résultats.
const primaryHost = col.find().readPref("primary").explain().serverInfo.host;

const whoServed = (mode) => {
  const host = col.find().readPref(mode).explain().serverInfo.host;
  const role = (host === primaryHost) ? "PRIMAIRE  " : "secondaire";
  print(`  readPref:${mode.padEnd(20)} -> ${role}  (${host})`);
};

print("== Read Preference — quel membre sert la lecture ? ==");
["primary", "primaryPreferred", "secondary", "secondaryPreferred", "nearest"].forEach(whoServed);

print("\nLecture : les modes primary* tapent le PRIMAIRE ; secondary* tapent un secondaire ;");
print("          nearest choisit le membre le plus proche (latence) : primaire ou secondaire.");
print("\nUsage typique : reporting/BI en secondary(Preferred) pour ne pas charger le primaire ;");
print("               transactions et lectures critiques en primary + readConcern majority.");
col.drop();
