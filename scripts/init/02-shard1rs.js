// Partie 1 — Shard 1 : replica set à 3 membres.
// Ce shard "complet" sert aussi la Partie 3 (démonstration des niveaux de cohérence,
// read preference vers un secondaire, writeConcern majority réel).
rs.initiate({
  _id: "shard1rs",
  members: [
    { _id: 0, host: "shard1a:27017", priority: 2 }, // primaire préféré
    { _id: 1, host: "shard1b:27017", priority: 1 },
    { _id: 2, host: "shard1c:27017", priority: 1 }
  ]
});
print(">> shard1rs initié (3 membres)");
