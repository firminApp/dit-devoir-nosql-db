// Partie 5 — Génération d'un jeu de données significatif (domaine UrbanMove).
// Exécuté sur mongos, authentifié (root ou urbanmove_app).
// Collections : users (hashed) / providers / trips (zones pays) / payments (compound).
//
// Volumes pilotés par variables d'environnement (voir .env) :
//   NB_USERS, NB_PROVIDERS, NB_TRIPS
const DB = db.getSiblingDB("urbanmove");
const NB_USERS     = parseInt(process.env.NB_USERS     || "5000", 10);
const NB_PROVIDERS = parseInt(process.env.NB_PROVIDERS || "1500", 10);
const NB_TRIPS     = parseInt(process.env.NB_TRIPS     || "200000", 10);
const BATCH = 5000;

// Marchés UrbanMove : pays -> villes + coordonnées approx [lng, lat]
const MARKETS = {
  BJ: { weight: 0.35, cities: { "Cotonou":[2.42,6.37], "Porto-Novo":[2.62,6.49], "Parakou":[2.63,9.34] } },
  TG: { weight: 0.30, cities: { "Lomé":[1.22,6.13], "Sokodé":[1.14,8.98], "Kara":[1.19,9.55] } },
  CI: { weight: 0.25, cities: { "Abidjan":[-4.02,5.35], "Bouaké":[-5.03,7.69], "Yamoussoukro":[-5.28,6.82] } },
  GA: { weight: 0.10, cities: { "Libreville":[9.45,0.42], "Port-Gentil":[8.78,-0.72], "Franceville":[13.58,-1.63] } }
};
const COUNTRIES = Object.keys(MARKETS);
const TRIP_TYPES  = ["moto", "car", "delivery"];
const STATUSES    = ["completed", "completed", "completed", "cancelled", "ongoing"]; // ~60% completed
const PAYMENTS    = ["cash", "wallet", "card"];

const rnd  = (a, b) => a + Math.random() * (b - a);
const rint = (a, b) => Math.floor(rnd(a, b + 1));
const pick = (arr) => arr[rint(0, arr.length - 1)];
function pickCountry() {
  let r = Math.random();
  for (const c of COUNTRIES) { r -= MARKETS[c].weight; if (r <= 0) return c; }
  return "BJ";
}
const NOW = Date.now();
const DAY = 86400000;

print(`>> Purge des collections...`);
DB.users.deleteMany({}); DB.providers.deleteMany({}); DB.trips.deleteMany({}); DB.payments.deleteMany({});

// ---------------------- USERS ----------------------
print(`>> Insertion de ${NB_USERS} users...`);
const userIds = [];
let buf = [];
for (let i = 0; i < NB_USERS; i++) {
  const c = pickCountry();
  const id = new ObjectId();
  userIds.push(id);
  buf.push({ _id: id, name: `user_${i}`, phone: `+229${rint(60000000, 69999999)}`,
             country: c, wallet_balance: NumberDecimal(rnd(0, 50000).toFixed(2)),
             created_at: new Date(NOW - rint(0, 720) * DAY) });
  if (buf.length >= BATCH) { DB.users.insertMany(buf, { ordered: false }); buf = []; }
}
if (buf.length) DB.users.insertMany(buf, { ordered: false });

// ---------------------- PROVIDERS (chauffeurs) ----------------------
print(`>> Insertion de ${NB_PROVIDERS} providers...`);
const provIds = []; buf = [];
for (let i = 0; i < NB_PROVIDERS; i++) {
  const id = new ObjectId(); provIds.push(id);
  buf.push({ _id: id, name: `chauffeur_${i}`, country: pickCountry(),
             vehicle: pick(TRIP_TYPES), rating: +rnd(3.5, 5).toFixed(2),
             active: Math.random() > 0.2 });
  if (buf.length >= BATCH) { DB.providers.insertMany(buf, { ordered: false }); buf = []; }
}
if (buf.length) DB.providers.insertMany(buf, { ordered: false });

// ---------------------- TRIPS + PAYMENTS ----------------------
print(`>> Insertion de ${NB_TRIPS} trips (+ paiements associés)...`);
let tBuf = [], pBuf = [], inserted = 0;
for (let i = 0; i < NB_TRIPS; i++) {
  const country = pickCountry();
  const cityName = pick(Object.keys(MARKETS[country].cities));
  const base = MARKETS[country].cities[cityName];
  const requested_at = new Date(NOW - rint(0, 180) * DAY - rint(0, DAY));
  const status = pick(STATUSES);
  const type = pick(TRIP_TYPES);
  const dist = +rnd(0.5, 25).toFixed(2);
  const fare = Math.round(300 + dist * rnd(80, 150));
  const uid = pick(userIds), pid = pick(provIds);
  const method = pick(PAYMENTS);

  const trip = {
    _id: new ObjectId(),
    country, city: cityName, trip_type: type, status,
    user_id: uid, provider_id: pid,
    requested_at,
    completed_at: status === "completed" ? new Date(+requested_at + rint(300, 3600) * 1000) : null,
    distance_km: dist, duration_min: +(dist * rnd(2, 4)).toFixed(1),
    fare: NumberInt(fare), payment_method: method,
    pickup:  { type: "Point", coordinates: [base[0] + rnd(-0.05, 0.05), base[1] + rnd(-0.05, 0.05)] },
    dropoff: { type: "Point", coordinates: [base[0] + rnd(-0.08, 0.08), base[1] + rnd(-0.08, 0.08)] }
  };
  tBuf.push(trip);

  if (status === "completed") {
    pBuf.push({ _id: new ObjectId(), user_id: uid, trip_id: trip._id,
                created_at: trip.completed_at, amount: NumberInt(fare),
                method, status: "success", country });
  }
  if (tBuf.length >= BATCH) {
    DB.trips.insertMany(tBuf, { ordered: false }); tBuf = [];
    if (pBuf.length) { DB.payments.insertMany(pBuf, { ordered: false }); pBuf = []; }
    inserted += BATCH;
    if (inserted % 50000 === 0) print(`   ... ${inserted}/${NB_TRIPS} trips`);
  }
}
if (tBuf.length) DB.trips.insertMany(tBuf, { ordered: false });
if (pBuf.length) DB.payments.insertMany(pBuf, { ordered: false });

print("\n>> Terminé. Comptages :");
print(`   users    : ${DB.users.estimatedDocumentCount()}`);
print(`   providers: ${DB.providers.estimatedDocumentCount()}`);
print(`   trips    : ${DB.trips.estimatedDocumentCount()}`);
print(`   payments : ${DB.payments.estimatedDocumentCount()}`);
