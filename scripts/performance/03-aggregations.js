// Partie 5 — Pipelines d'agrégation (analytics métier UrbanMove). mongos, authentifié.
const DB = db.getSiblingDB("urbanmove");
function run(title, pipeline) {
  print("\n" + "=".repeat(60) + "\n" + title + "\n" + "=".repeat(60));
  const t0 = Date.now();
  const res = DB.trips.aggregate(pipeline, { allowDiskUse: true }).toArray();
  print(`(${Date.now() - t0} ms, ${res.length} lignes)`);
  printjson(res.slice(0, 10));
}

// 1) Chiffre d'affaires et volume par pays et type de course
run("CA & volume par pays / type de course", [
  { $match: { status: "completed" } },
  { $group: {
      _id: { country: "$country", type: "$trip_type" },
      courses: { $sum: 1 },
      ca: { $sum: "$fare" },
      distance_moy: { $avg: "$distance_km" } } },
  { $sort: { ca: -1 } }
]);

// 2) Top 5 villes par nombre de courses complétées
run("Top 5 villes (courses complétées)", [
  { $match: { status: "completed" } },
  { $group: { _id: "$city", courses: { $sum: 1 }, ca: { $sum: "$fare" } } },
  { $sort: { courses: -1 } },
  { $limit: 5 }
]);

// 3) Taux d'annulation par pays
run("Taux d'annulation par pays", [
  { $group: {
      _id: "$country",
      total: { $sum: 1 },
      annulees: { $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] } } } },
  { $project: { total: 1, annulees: 1,
      taux_annulation: { $round: [{ $multiply: [{ $divide: ["$annulees", "$total"] }, 100] }, 2] } } },
  { $sort: { taux_annulation: -1 } }
]);

// 4) Évolution mensuelle du CA (séries temporelles)
run("CA mensuel (12 derniers mois)", [
  { $match: { status: "completed" } },
  { $group: {
      _id: { y: { $year: "$requested_at" }, m: { $month: "$requested_at" } },
      ca: { $sum: "$fare" }, courses: { $sum: 1 } } },
  { $sort: { "_id.y": -1, "_id.m": -1 } },
  { $limit: 12 }
]);

// 5) Jointure trips -> providers (note moyenne des chauffeurs les plus actifs)
run("Chauffeurs les plus actifs (jointure $lookup)", [
  { $match: { status: "completed" } },
  { $group: { _id: "$provider_id", courses: { $sum: 1 } } },
  { $sort: { courses: -1 } },
  { $limit: 5 },
  { $lookup: { from: "providers", localField: "_id", foreignField: "_id", as: "chauffeur" } },
  { $unwind: "$chauffeur" },
  { $project: { courses: 1, nom: "$chauffeur.name", note: "$chauffeur.rating", pays: "$chauffeur.country" } }
]);
