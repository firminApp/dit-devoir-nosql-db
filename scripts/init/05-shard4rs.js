// Partie 1 — Shard 4 : replica set à 1 membre.
rs.initiate({ _id: "shard4rs", members: [{ _id: 0, host: "shard4:27017" }] });
print(">> shard4rs initié");
