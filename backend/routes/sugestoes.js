// backend/routes/sugestoes.js
import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import pool from "../db.js";
import { verifyToken } from "./auth.js";
import { notificar, notificarVarios } from "../services/notificar.js";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();
const db = pool.promise();

const uploadDir = path.join(__dirname, "..", "uploads", "sugestoes");

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    cb(null, uniqueName);
  },
});

const fileFilter = (_req, file, cb) => {
  const allowed = ["image/png", "image/jpeg", "image/jpg"];

  if (!allowed.includes(file.mimetype)) {
    return cb(new Error("Tipo de arquivo inválido. Envie PNG, JPG ou JPEG."));
  }

  cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 5,
  },
});

router.post("/", verifyToken, upload.array("anexos", 5), async (req, res) => {
  try {
    const idUsuario = req.user?.id_user;
    const { tipo, titulo, descricao } = req.body;

    if (!idUsuario) {
      return res.status(401).json({ error: "Usuário não autenticado." });
    }

    if (!titulo?.trim() || !descricao?.trim()) {
      return res.status(400).json({
        error: "Título e descrição são obrigatórios.",
      });
    }

    const tipoNormalizado = ["melhoria", "bug", "duvida", "outro"].includes(
      tipo
    )
      ? tipo
      : "melhoria";

    const [result] = await db.query(
      `
        INSERT INTO sugestoes (
          id_usuario,
          tipo,
          titulo,
          descricao,
          status,
          prioridade
        )
        VALUES (?, ?, ?, ?, 'nova', 'media')
      `,
      [idUsuario, tipoNormalizado, titulo.trim(), descricao.trim()]
    );

    const idSugestao = result.insertId;
    const files = req.files || [];

    for (const file of files) {
      const caminhoArquivo = `/uploads/sugestoes/${file.filename}`;

      await db.query(
        `
          INSERT INTO sugestao_anexos (
            id_sugestao,
            caminho_arquivo,
            nome_original,
            mime_type,
            tamanho_bytes
          )
          VALUES (?, ?, ?, ?, ?)
        `,
        [
          idSugestao,
          caminhoArquivo,
          file.originalname,
          file.mimetype,
          file.size,
        ]
      );
    }

    // Notifica todos os usuários de TI sobre a nova sugestão
    const [[criador]] = await db.query(
      "SELECT nome FROM users WHERE id_user = ?", [idUsuario]
    );
    const nomeCriador = criador?.nome ?? "Um usuário";
    const [tiUsers] = await db.query(
      "SELECT id_user FROM users WHERE cargo IN ('ti', 'admin') AND ativo = 1 AND id_user != ?",
      [idUsuario]
    );
    if (tiUsers.length) {
      await notificarVarios(tiUsers.map((u) => u.id_user), {
        titulo: "Nova sugestão recebida",
        mensagem: `${nomeCriador} enviou uma sugestão: "${titulo.trim()}"`,
        link: "/ti/sugestoes",
      });
    }

    return res.status(201).json({
      message: "Sugestão enviada com sucesso.",
      id_sugestao: idSugestao,
    });
  } catch (error) {
    if (req.files?.length) {
      for (const file of req.files) {
        try {
          fs.unlinkSync(file.path);
        } catch {
          // evita quebrar o catch principal
        }
      }
    }

    console.error("Erro ao criar sugestão:", error);

    return res.status(500).json({
      error: "Erro ao criar sugestão.",
      details: error.message,
    });
  }
});

router.get("/minhas", verifyToken, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT id_sugestao, tipo, titulo, status, criada_em, atualizada_em
       FROM sugestoes
       WHERE id_usuario = ?
       ORDER BY criada_em DESC`,
      [req.user.id_user]
    );
    return res.json({ ok: true, sugestoes: rows });
  } catch (error) {
    return res.status(500).json({ ok: false, error: error.message });
  }
});

router.get("/", verifyToken, async (_req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT
        s.id_sugestao,
        s.tipo,
        s.titulo,
        s.descricao,
        s.status,
        s.prioridade,
        s.criada_em,
        s.atualizada_em,
        u.id_user,
        u.nome AS nome_usuario,
        u.email AS email_usuario,
        (SELECT COUNT(*) FROM sugestao_anexos WHERE id_sugestao = s.id_sugestao) AS total_anexos
      FROM sugestoes s
      INNER JOIN users u ON u.id_user = s.id_usuario
      ORDER BY s.criada_em DESC
    `);

    return res.json(rows);
  } catch (error) {
    console.error("Erro ao listar sugestões:", error);

    return res.status(500).json({
      error: "Erro ao listar sugestões.",
      details: error.message,
    });
  }
});

router.get("/:id", verifyToken, async (req, res) => {
  try {
    const id = Number(req.params.id);

    const [[sugestao]] = await db.query(
      `
        SELECT
          s.id_sugestao,
          s.tipo,
          s.titulo,
          s.descricao,
          s.status,
          s.prioridade,
          s.criada_em,
          s.atualizada_em,
          u.id_user,
          u.nome AS nome_usuario,
          u.email AS email_usuario
        FROM sugestoes s
        INNER JOIN users u ON u.id_user = s.id_usuario
        WHERE s.id_sugestao = ?
      `,
      [id]
    );

    if (!sugestao) {
      return res.status(404).json({ error: "Sugestão não encontrada." });
    }

    const [anexos] = await db.query(
      `
        SELECT
          id_anexo,
          caminho_arquivo,
          nome_original,
          mime_type,
          tamanho_bytes,
          criado_em
        FROM sugestao_anexos
        WHERE id_sugestao = ?
        ORDER BY criado_em ASC
      `,
      [id]
    );

    return res.json({
      ...sugestao,
      anexos,
    });
  } catch (error) {
    console.error("Erro ao buscar sugestão:", error);

    return res.status(500).json({
      error: "Erro ao buscar sugestão.",
      details: error.message,
    });
  }
});

const STATUS_LABELS = {
  nova:              "Nova",
  em_analise:        "Em análise",
  em_desenvolvimento:"Em desenvolvimento",
  resolvida:         "Resolvida",
  recusada:          "Recusada",
};

router.patch("/:id/status", verifyToken, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status, prioridade } = req.body;

    const statusValidos = Object.keys(STATUS_LABELS);
    const prioridadesValidas = ["baixa", "media", "alta"];

    if (status && !statusValidos.includes(status)) {
      return res.status(400).json({ error: "Status inválido." });
    }

    if (prioridade && !prioridadesValidas.includes(prioridade)) {
      return res.status(400).json({ error: "Prioridade inválida." });
    }

    // Busca o dono e título antes de atualizar
    const [[sugestao]] = await db.query(
      "SELECT id_usuario, titulo FROM sugestoes WHERE id_sugestao = ?", [id]
    );
    if (!sugestao) {
      return res.status(404).json({ error: "Sugestão não encontrada." });
    }

    await db.query(
      `UPDATE sugestoes
       SET status = COALESCE(?, status), prioridade = COALESCE(?, prioridade)
       WHERE id_sugestao = ?`,
      [status || null, prioridade || null, id]
    );

    // Notifica o criador quando o status muda
    if (status) {
      const label = STATUS_LABELS[status];
      await notificar(sugestao.id_usuario, {
        titulo: "Sugestão atualizada",
        mensagem: `Sua sugestão "${sugestao.titulo}" foi movida para: ${label}`,
        link: "/ti/sugestoes",
      });
    }

    return res.json({ message: "Sugestão atualizada com sucesso." });
  } catch (error) {
    console.error("Erro ao atualizar sugestão:", error);

    return res.status(500).json({
      error: "Erro ao atualizar sugestão.",
      details: error.message,
    });
  }
});

export default router;