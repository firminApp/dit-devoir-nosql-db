// Partie 1 — Enregistrement des 4 shards auprès du routeur mongos.
// Exécuté sur mongos, AUTHENTIFIÉ en tant que root (voir setup.sh).
sh.addShard("shard1rs/shard1a:27017,shard1b:27017,shard1c:27017");
sh.addShard("shard2rs/shard2:27017");
sh.addShard("shard3rs/shard3:27017");
sh.addShard("shard4rs/shard4:27017");

print(">> Shards enregistrés :");
printjson(db.adminCommand({ listShards: 1 }).shards.map(s => s._id));
