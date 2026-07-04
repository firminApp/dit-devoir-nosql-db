// Partie 2 — Création du compte administrateur "root" (cluster admin).
// Exécuté sur cfg1 via l'exception localhost (avant qu'aucun compte n'existe).
// Ce compte, stocké sur les config servers, est le compte d'admin du cluster via mongos.
db.getSiblingDB("admin").createUser({
  user: process.env.ROOT_USER || "root",
  pwd:  process.env.ROOT_PWD  || "RootPass_2026!",
  roles: [{ role: "root", db: "admin" }]
});
print(">> Compte root créé sur configrs (cluster admin)");
