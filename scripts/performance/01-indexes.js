// Partie 5 — Indexation. Exécuté sur mongos, authentifié.
// On crée les index correspondant aux requêtes applicatives fréquentes.
const DB = db.getSiblingDB("urbanmove");

print(">> Création des index...");

// trips : recherches par ville + période (dashboard opérationnel)
DB.trips.createIndex({ city: 1, requested_at: -1 }, { name: "city_date" });
// trips : filtre par statut + type (analytics)
DB.trips.createIndex({ status: 1, trip_type: 1 }, { name: "status_type" });
// trips : recherche géospatiale (chauffeurs proches d'un point)
DB.trips.createIndex({ pickup: "2dsphere" }, { name: "pickup_geo" });
// trips : historique d'un client
DB.trips.createIndex({ user_id: 1, requested_at: -1 }, { name: "user_history" });

// payments : réconciliation par méthode et date
DB.payments.createIndex({ method: 1, created_at: -1 }, { name: "method_date" });

// providers : chauffeurs actifs par pays
DB.providers.createIndex({ country: 1, active: 1 }, { name: "country_active" });

print(">> Index de la collection trips :");
printjson(DB.trips.getIndexes().map(i => i.name));
print(">> Index payments :");
printjson(DB.payments.getIndexes().map(i => i.name));
