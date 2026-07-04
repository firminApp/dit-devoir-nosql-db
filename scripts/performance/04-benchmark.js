// Partie 5 — Benchmark : impact de l'indexation et du ciblage de shard.
// Exécuté sur mongos, authentifié. Produit un tableau de mesures reproductibles.
const DB = db.getSiblingDB("urbanmove");
const REPEAT = 5;

function bench(label, fn) {
  fn(); // warm-up
  const times = [];
  for (let i = 0; i < REPEAT; i++) { const t = Date.now(); fn(); times.push(Date.now() - t); }
  times.sort((a, b) => a - b);
  const median = times[Math.floor(REPEAT / 2)];
  const avg = (times.reduce((a, b) => a + b, 0) / REPEAT).toFixed(1);
  print(`  ${label.padEnd(48)} médiane=${String(median).padStart(5)} ms  moy=${avg} ms`);
  return median;
}

print("=".repeat(72));
print("BENCHMARK 1 — Avec index vs sans index (champ city)");
print("=".repeat(72));
const filterCity = { city: "Cotonou", requested_at: { $gte: new Date(Date.now() - 30 * 86400000) } };
try { DB.trips.dropIndex("city_date"); } catch (e) { /* index déjà absent */ }
const noIdx = bench("SANS index (COLLSCAN)", () => DB.trips.find(filterCity).toArray());
DB.trips.createIndex({ city: 1, requested_at: -1 }, { name: "city_date" });
const withIdx = bench("AVEC index city_date (IXSCAN)", () => DB.trips.find(filterCity).toArray());
if (withIdx > 0) print(`  >> Gain : x${(noIdx / Math.max(withIdx, 1)).toFixed(1)}\n`);

print("=".repeat(72));
print("BENCHMARK 2 — Requête ciblée (1 shard) vs scatter-gather (4 shards)");
print("=".repeat(72));
bench("Ciblée   { country:'BJ' }   (routée vers la zone)", () => DB.trips.find({ country: "BJ" }).limit(1000).toArray());
bench("Broadcast { trip_type:'moto' } (tous les shards)", () => DB.trips.find({ trip_type: "moto" }).limit(1000).toArray());

print("\n" + "=".repeat(72));
print("BENCHMARK 3 — Agrégation : CA par pays (avec allowDiskUse)");
print("=".repeat(72));
bench("group CA par pays", () => DB.trips.aggregate([
  { $match: { status: "completed" } },
  { $group: { _id: "$country", ca: { $sum: "$fare" } } }
], { allowDiskUse: true }).toArray());

print("\n>> Reporter ces chiffres dans docs/RAPPORT.md (Partie 5), avec la config machine.");
