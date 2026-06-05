import { dbPromise } from "../db.js";

export function checkModulePermission(moduleKey) {
  return async (req, res, next) => {
    try {
      const idUser = req.user?.id_user;
      if (!idUser) return res.status(401).json({ ok: false, error: "Usuário não autenticado." });

      // TI sempre tem acesso total
      if (req.user?.cargo === "ti") return next();

      // Hierarquia: usuário > cargo > setor
      const [[row]] = await dbPromise.query(
        `SELECT
          COALESCE(
            (SELECT allowed FROM user_module_permissions
             WHERE id_user = ? AND module_key = ? LIMIT 1),
            (SELECT cmp.allowed FROM cargo_module_permissions cmp
             JOIN users u ON u.id_cargo = cmp.id_cargo
             WHERE u.id_user = ? AND cmp.module_key = ? LIMIT 1),
            (SELECT smp.allowed FROM setor_module_permissions smp
             JOIN cargos c ON c.id_setor = smp.id_setor
             JOIN users u ON u.id_cargo = c.id
             WHERE u.id_user = ? AND smp.module_key = ? LIMIT 1)
          ) AS allowed`,
        [idUser, moduleKey, idUser, moduleKey, idUser, moduleKey]
      );

      // NULL = nenhuma regra encontrada → permite (comportamento padrão aberto)
      // 0 = explicitamente negado → bloqueia
      if (row && Number(row.allowed) === 0) {
        return res.status(403).json({ ok: false, error: "Sem permissão para acessar este módulo." });
      }

      next();
    } catch (err) {
      console.error("Erro no middleware de permissão:", err);
      return res.status(500).json({ ok: false, error: "Erro interno no middleware de permissão." });
    }
  };
}
