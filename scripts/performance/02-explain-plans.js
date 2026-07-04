// Partie 5 — Plans d'exécution (explain). Exécuté sur mongos, authentifié.
// Compare COLLSCAN (sans index) vs IXSCAN (avec index) et lit les métriques clés.
const DB = db.getSiblingDB("urbanmove");

function analyze(label, cursor) {
  const e = cursor.explain("executionStats");
  const st = e.executionStats;
  // Récupère le nom de stage dominant (mono ou multi-shard)
  const wp = e.queryPlanner.winningPlan;
  const stageStr = JSON.stringify(wp).match(/"stage":"(\w+)"/g);
  print(`\n== ${label} ==`);
  print(`  stages          : ${stageStr ? [...new Set(stageStr)].join(", ") : "n/a"}`);
  print(`  nReturned       : ${st.nReturned}`);
  print(`  totalKeysExamined : ${st.totalKeysExamined}`);
  print(`  totalDocsExamined : ${st.totalDocsExamined}`);
  print(`  executionTimeMs : ${st.executionTimeMillis}`);
  const ratio = st.nReturned ? (st.totalDocsExamined / st.nReturned).toFixed(1) : "-";
  print(`  docs examinés / retournés : ${ratio}  (1.0 = optimal)`);
}

print("Comparaison de plans d'exécution sur la collection trips\n");

// 1) Requête sur un champ indexé (city_date) -> IXSCAN
analyze("city + période  (index city_date)",
  DB.trips.find({ city: "Cotonou", requested_at: { $gte: new Date(Date.now() - 30 * 86400000) } }));

// 2) Requête sur un champ NON indexé -> COLLSCAN
analyze("payment_method (AUCUN index) -> COLLSCAN",
  DB.trips.find({ payment_method: "wallet" }));

// 3) Requête couverte partielle status_type
analyze("status + type (index status_type)",
  DB.trips.find({ status: "completed", trip_type: "moto" }));

// 4) Historique client (index user_history) — clé ciblée
const someUser = DB.trips.findOne();
analyze("historique d'un client (index user_history)",
  DB.trips.find({ user_id: someUser.user_id }).sort({ requested_at: -1 }));

print("\nAstuce : ré-exécuter après avoir supprimé un index pour visualiser le COLLSCAN.");
