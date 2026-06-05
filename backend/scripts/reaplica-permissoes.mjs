import mysql from "mysql2/promise";

const db = await mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "",
  database: "hub_vendas",
  port: 3306,
});

const [usuarios] = await db.query(
  "SELECT id_user, id_cargo, nome FROM users WHERE ativo = 1 AND id_cargo IS NOT NULL"
);

console.log(`Reaplicando permissões para ${usuarios.length} usuários...`);

let ok = 0;
let erros = 0;

for (const u of usuarios) {
  try {
    const [[cargoRow]] = await db.query(
      "SELECT id_setor FROM cargos WHERE id = ? LIMIT 1",
      [u.id_cargo]
    );
    const idSetor = cargoRow?.id_setor ?? null;

    const [setorPerms] = idSetor
      ? await db.query(
          "SELECT module_key, allowed, can_edit, can_approve FROM setor_module_permissions WHERE id_setor = ?",
          [idSetor]
        )
      : [[]];

    const [cargoPerms] = await db.query(
      "SELECT module_key, allowed, can_edit, can_approve FROM cargo_module_permissions WHERE id_cargo = ?",
      [u.id_cargo]
    );

    const merged = new Map();
    for (const p of setorPerms) merged.set(p.module_key, { ...p });
    for (const p of cargoPerms) merged.set(p.module_key, { ...p });

    await db.query("DELETE FROM user_module_permissions WHERE id_user = ?", [u.id_user]);
    for (const [module_key, p] of merged) {
      await db.query(
        "INSERT INTO user_module_permissions (id_user, module_key, allowed, can_edit, can_approve) VALUES (?, ?, ?, ?, ?)",
        [u.id_user, module_key, p.allowed, p.can_edit, p.can_approve]
      );
    }

    console.log(`  ✓ ${u.nome} — ${merged.size} módulos`);
    ok++;
  } catch (err) {
    console.error(`  ✗ ${u.nome}: ${err.message}`);
    erros++;
  }
}

await db.end();
console.log(`\nConcluído: ${ok} atualizados, ${erros} erros.`);
