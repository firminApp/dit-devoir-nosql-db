// Partie 2 — Rôles et utilisateurs applicatifs (moindre privilège / RBAC).
// Exécuté sur mongos, AUTHENTIFIÉ en tant que root.
//
// Démonstration du modèle d'autorisation MongoDB :
//   1. Rôles intégrés (readWrite, read)
//   2. Rôle PERSONNALISÉ limité à une seule collection et à certaines actions
const DB = "urbanmove";
const admin  = db.getSiblingDB("admin");
const appdb  = db.getSiblingDB(DB);

// --- Rôle métier personnalisé : opérateur de dispatch ---
// Peut lire/insérer/mettre à jour uniquement la collection trips. Rien d'autre.
appdb.createRole({
  role: "dispatchOperator",
  privileges: [{
    resource: { db: DB, collection: "trips" },
    actions: ["find", "insert", "update"]
  }],
  roles: []
});

// --- Utilisateur applicatif : lecture/écriture sur toute la base urbanmove ---
admin.createUser({
  user: process.env.APP_USER || "urbanmove_app",
  pwd:  process.env.APP_PWD  || "AppPass_2026!",
  roles: [{ role: "readWrite", db: DB }]
});

// --- Analyste BI : lecture seule (reporting / agrégations) ---
admin.createUser({
  user: process.env.ANALYST_USER || "urbanmove_analyst",
  pwd:  process.env.ANALYST_PWD  || "Analyst_2026!",
  roles: [{ role: "read", db: DB }]
});

// --- Opérateur dispatch : rôle personnalisé (trips uniquement) ---
admin.createUser({
  user: process.env.DISPATCH_USER || "urbanmove_dispatch",
  pwd:  process.env.DISPATCH_PWD  || "Dispatch_2026!",
  roles: [{ role: "dispatchOperator", db: DB }]
});

print(">> Rôle personnalisé 'dispatchOperator' créé");
print(">> Utilisateurs créés : app (readWrite), analyst (read), dispatch (custom)");
