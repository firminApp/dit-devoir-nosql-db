// Partie 1 — Initialisation du replica set des CONFIG SERVERS
// Exécuté sur le conteneur cfg1 (localhost exception : autorisé avant tout compte).
rs.initiate({
  _id: "configrs",
  configsvr: true,
  members: [
    { _id: 0, host: "cfg1:27017" }
    // En production : 3 membres. Un seul suffit ici pour la démonstration.
  ]
});
print(">> configrs initié");
