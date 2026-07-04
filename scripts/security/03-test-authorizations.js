// Partie 2 — Vérification du cloisonnement des autorisations (à lancer manuellement).
// Montre que le rôle personnalisé bloque bien les actions non autorisées.
//
// Usage (depuis l'hôte) :
//   mongosh "mongodb://urbanmove_dispatch:Dispatch_2026!@localhost:27017/urbanmove?authSource=admin" \
//           scripts/security/03-test-authorizations.js
print("== Connecté en tant que urbanmove_dispatch ==");

// 1) Autorisé : lire trips
try {
  const n = db.getSiblingDB("urbanmove").trips.countDocuments({}, { limit: 1 });
  print(`[OK]  find sur trips autorisé (count=${n})`);
} catch (e) { print(`[KO]  find trips: ${e.codeName}`); }

// 2) Interdit : lire users (hors périmètre du rôle)
try {
  db.getSiblingDB("urbanmove").users.findOne();
  print("[!!]  find sur users NE DEVRAIT PAS être autorisé");
} catch (e) { print(`[OK]  find users refusé -> ${e.codeName}`); }

// 3) Interdit : supprimer un trip (action 'remove' non accordée)
try {
  db.getSiblingDB("urbanmove").trips.deleteOne({ _id: "inexistant" });
  print("[!!]  delete sur trips NE DEVRAIT PAS être autorisé");
} catch (e) { print(`[OK]  delete trips refusé -> ${e.codeName}`); }
