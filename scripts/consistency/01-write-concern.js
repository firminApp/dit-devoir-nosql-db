// Partie 3 — COHÉRENCE : démonstration des write concerns.
// À exécuter contre mongos (authentifié) : la collection demo_consistency est
// placée sur shard1rs (3 membres) pour que "majority" ait un sens réel.
//
//   w:1         -> confirmé dès l'écriture sur le primaire (rapide, durabilité faible)
//   w:"majority"-> confirmé quand la majorité des membres a répliqué (durable)
//   j:true      -> confirmé après écriture dans le journal sur disque
const c = db.getSiblingDB("urbanmove").demo_consistency;
c.drop();

function timeit(label, wc) {
  const t0 = Date.now();
  const N = 200;
  for (let i = 0; i < N; i++) c.insertOne({ i, ts: new Date() }, { writeConcern: wc });
  const dt = Date.now() - t0;
  print(`  ${label.padEnd(28)} ${N} écritures en ${dt} ms  (${(dt / N).toFixed(2)} ms/op)`);
}

print("== Write Concern — impact latence vs durabilité ==");
timeit("w:1",                 { w: 1 });
timeit("w:1, j:true",         { w: 1, j: true });
timeit('w:"majority"',        { w: "majority" });
timeit('w:"majority", j:true',{ w: "majority", j: true });

// wtimeout : évite le blocage si la majorité n'est pas atteignable
print("\n== w:majority avec wtimeout (protection contre le blocage) ==");
try {
  c.insertOne({ demo: "wtimeout" }, { writeConcern: { w: "majority", wtimeout: 2000 } });
  print("  [OK] écriture confirmée par la majorité sous 2s");
} catch (e) {
  print(`  [!] writeConcernError : ${e.message}`);
}
c.drop();
