import express from "express";
import bcrypt from "bcrypt";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { rateLimit } from "express-rate-limit";
import db from "../db.js";
import { dbPromise } from "../db.js";

// 10 cadastros por hora por IP
const cadastroLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Muitas requisições. Tente novamente em 1 hora." },
});

const router = express.Router();

// 🧭 Garante caminhos corretos mesmo em Windows/Linux
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 📁 Caminho absoluto da pasta de uploads
const uploadDir = path.join(__dirname, "../uploads/fotos");

// 🧩 Cria a pasta se não existir (evita erro ENOENT)
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// ⚙️ Configuração do Multer (salva fisicamente o arquivo)
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const name = file.originalname.split(".")[0].replace(/\s+/g, "_");
    cb(null, `${name}_${Date.now()}${ext}`);
  },
});
const upload = multer({ storage });

// Helper: mescla permissões de setor (base) + cargo (override) em user_module_permissions
async function applyCargoPermissions(idUser, idCargo) {
  // Busca o setor do cargo
  const [[cargoRow]] = await dbPromise.query(
    "SELECT id_setor FROM cargos WHERE id = ? LIMIT 1",
    [idCargo]
  );
  const idSetor = cargoRow?.id_setor ?? null;

  // Permissões do setor (base)
  const [setorPerms] = idSetor
    ? await dbPromise.query(
        "SELECT module_key, allowed, can_edit, can_approve FROM setor_module_permissions WHERE id_setor = ?",
        [idSetor]
      )
    : [[]];

  // Permissões do cargo (override)
  const [cargoPerms] = await dbPromise.query(
    "SELECT module_key, allowed, can_edit, can_approve FROM cargo_module_permissions WHERE id_cargo = ?",
    [idCargo]
  );

  // Monta mapa mesclado: setor como base, cargo sobrescreve onde existir
  const merged = new Map();
  for (const p of setorPerms)  merged.set(p.module_key, { ...p });
  for (const p of cargoPerms)  merged.set(p.module_key, { ...p }); // cargo ganha

  await dbPromise.query("DELETE FROM user_module_permissions WHERE id_user = ?", [idUser]);
  for (const [module_key, p] of merged) {
    await dbPromise.query(
      "INSERT INTO user_module_permissions (id_user, module_key, allowed, can_edit, can_approve) VALUES (?, ?, ?, ?, ?)",
      [idUser, module_key, p.allowed, p.can_edit, p.can_approve]
    );
  }
}

// 🧩 Listar usuários
router.get("/", (req, res) => {
  const sql = `
    SELECT u.id_user, u.nome, u.email, u.foto, u.cargo, u.id_cargo,
           c.nome AS cargo_nome, s.nome AS setor_nome,
           u.sap_slp_code, u.sap_slp_name, u.ativo, u.criado_em
    FROM users u
    LEFT JOIN cargos c ON c.id = u.id_cargo
    LEFT JOIN setores s ON s.id = c.id_setor
  `;
  db.query(sql, (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(results);
  });
});

// 🧩 Cadastrar usuário (com upload físico)
router.post("/", cadastroLimiter, upload.single("foto"), async (req, res) => {
  try {
    const { nome, email, senha, id_cargo, ativo, sap_slp_code, sap_slp_name } = req.body;
    const foto = req.file ? `/uploads/fotos/${req.file.filename}` : null;

    if (!nome || !email || !senha) {
      return res.status(400).json({ success: false, message: "Campos obrigatórios ausentes." });
    }

    // Resolve slug do cargo a partir do id_cargo
    let cargoSlug = "vendedor";
    const idCargoNum = id_cargo ? Number(id_cargo) : null;
    if (idCargoNum) {
      const [[cargo]] = await dbPromise.query("SELECT slug FROM cargos WHERE id = ? LIMIT 1", [idCargoNum]);
      if (cargo) cargoSlug = cargo.slug;
    }

    const hashed = await bcrypt.hash(senha, 10);

    const [result] = await dbPromise.query(
      `INSERT INTO users (nome, email, senha, foto, cargo, id_cargo, sap_slp_code, sap_slp_name, ativo, criado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [nome, email, hashed, foto, cargoSlug, idCargoNum, sap_slp_code || null, sap_slp_name || null, ativo ? 1 : 0]
    );

    const idUser = result.insertId;

    // Aplica permissões do cargo automaticamente
    if (idCargoNum) {
      await applyCargoPermissions(idUser, idCargoNum);
    }

    res.json({ success: true, id_user: idUser, foto, message: "Usuário cadastrado com sucesso!" });
  } catch (error) {
    console.error("Erro interno:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// 🧩 Atualizar status (ativo/inativo)
router.put("/status/:id", (req, res) => {
  const { id } = req.params;
  const { ativo } = req.body;

  if (typeof ativo !== "boolean") {
    return res.status(400).json({ success: false, message: "Campo 'ativo' inválido" });
  }

  const sql = "UPDATE users SET ativo = ?, atualizado_em = NOW() WHERE id_user = ?";
  db.query(sql, [ativo ? 1 : 0, Number(id)], (err) => {
    if (err) {
      console.error("Erro ao atualizar status:", err);
      return res.status(500).json({ success: false, error: err.message });
    }

    res.json({
      success: true,
      message: `Usuário ${ativo ? "ativado" : "desativado"} com sucesso.`,
    });
  });
});


router.put("/:id", async (req, res) => {
  const { id } = req.params;
  const { nome, email, id_cargo, ativo, sap_slp_code, sap_slp_name } = req.body;

  try {
    const idCargoNum = id_cargo ? Number(id_cargo) : null;

    // Resolve slug do cargo
    let cargoSlug = "vendedor";
    if (idCargoNum) {
      const [[cargo]] = await dbPromise.query("SELECT slug FROM cargos WHERE id = ? LIMIT 1", [idCargoNum]);
      if (!cargo) return res.status(400).json({ error: "Cargo não encontrado." });
      cargoSlug = cargo.slug;
    }

    // Verifica se o cargo mudou
    const [[currentUser]] = await dbPromise.query("SELECT id_cargo FROM users WHERE id_user = ? LIMIT 1", [id]);
    const cargoMudou = currentUser && Number(currentUser.id_cargo) !== idCargoNum;

    await dbPromise.query(
      `UPDATE users SET nome=?, email=?, cargo=?, id_cargo=?, ativo=?, sap_slp_code=?, sap_slp_name=? WHERE id_user=?`,
      [nome, email, cargoSlug, idCargoNum, ativo ? 1 : 0, sap_slp_code || null, sap_slp_name || null, id]
    );

    // Re-aplica permissões se o cargo mudou
    if (idCargoNum && cargoMudou) {
      await applyCargoPermissions(Number(id), idCargoNum);
    }

    const [[updated]] = await dbPromise.query(
      "SELECT id_user, nome, email, cargo, id_cargo, sap_slp_code, sap_slp_name, ativo, foto FROM users WHERE id_user = ?",
      [id]
    );

    res.json(updated);
  } catch (err) {
    console.error("Erro ao atualizar usuário:", err);
    res.status(500).json({ error: "Erro ao atualizar usuário" });
  }
});




// Atualizar foto de um usuário (usado pelo painel TI)
router.patch("/:id/foto", upload.single("foto"), (req, res) => {
  const idUser = Number(req.params.id);

  if (!req.file) {
    return res.status(400).json({ success: false, message: "Nenhuma imagem enviada." });
  }

  const novaFoto = `/uploads/fotos/${req.file.filename}`;

  db.query("SELECT foto FROM users WHERE id_user = ? LIMIT 1", [idUser], (err, results) => {
    if (err) return res.status(500).json({ success: false, error: err.message });

    const fotoAntiga = results[0]?.foto;

    db.query("UPDATE users SET foto = ? WHERE id_user = ?", [novaFoto, idUser], (err) => {
      if (err) return res.status(500).json({ success: false, error: err.message });

      if (fotoAntiga && fotoAntiga !== novaFoto) {
        const caminhoAntigo = path.join(__dirname, "..", fotoAntiga);
        fs.unlink(caminhoAntigo, () => {});
      }

      return res.json({ success: true, foto: novaFoto });
    });
  });
});

export default router;
