// Partie 1 — Shard 2 : replica set à 1 membre.
rs.initiate({ _id: "shard2rs", members: [{ _id: 0, host: "shard2:27017" }] });
print(">> shard2rs initié");
