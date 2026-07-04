// Partie 1 — Shard 3 : replica set à 1 membre.
rs.initiate({ _id: "shard3rs", members: [{ _id: 0, host: "shard3:27017" }] });
print(">> shard3rs initié");
