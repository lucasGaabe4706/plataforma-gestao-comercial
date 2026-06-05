// backend/routes/auth.js
/**
 * auth.js
 * ------------------------------------------------------------
 * Objetivo:
 * - Centralizar autenticação da aplicação
 * - Realizar login
 * - Validar usuário autenticado
 * - Exportar middleware verifyToken para proteger outras rotas
 */

import express from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { rateLimit } from "express-rate-limit";
import db from "../db.js";

// 10 tentativas por IP a cada 15 minutos
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Muitas tentativas. Tente novamente em 15 minutos." },
});

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || "change-me-in-production";

/**
 * Middleware de autenticação
 * ------------------------------------------------------------
 * Valida o token JWT enviado no header Authorization.
 * Se estiver tudo certo, injeta os dados do usuário em req.user.
 */
export function verifyToken(req, res, next) {
	const authHeader = req.headers["authorization"];
	const token = authHeader && authHeader.split(" ")[1];

	if (!token) {
		return res.status(401).json({
			success: false,
			message: "Token não informado.",
		});
	}

	jwt.verify(token, JWT_SECRET, (err, decoded) => {
		if (err) {
			return res.status(401).json({
				success: false,
				message: "Token inválido ou expirado.",
			});
		}

		req.user = decoded;
		next();
	});
}

// ====================
// LOGIN
// ====================
router.post("/login", loginLimiter, async (req, res) => {
	const { email, senha } = req.body;

	if (!email || !senha) {
		return res.status(400).json({
			success: false,
			message: "Email e senha são obrigatórios.",
		});
	}

	const sql =
		"SELECT id_user, nome, email, senha, cargo, ativo, foto FROM users WHERE email = ?";

	db.query(sql, [email], async (err, results) => {
		if (err) {
			return res.status(500).json({
				success: false,
				message: "Erro interno.",
			});
		}

		if (results.length === 0) {
			return res.status(401).json({
				success: false,
				message: "Usuário não encontrado.",
			});
		}

		const user = results[0];

		if (!user.ativo) {
			return res.status(403).json({
				success: false,
				message: "Usuário inativo.",
			});
		}

		const senhaCorreta = await bcrypt.compare(senha, user.senha);

		if (!senhaCorreta) {
			return res.status(401).json({
				success: false,
				message: "Senha incorreta.",
			});
		}

		const token = jwt.sign(
			{
				id_user: user.id_user,
				nome: user.nome,
				email: user.email,
				cargo: user.cargo,
				foto: user.foto ?? null,
			},
			JWT_SECRET,
			{ expiresIn: "8h" }
		);

		return res.json({
			success: true,
			token,
			user: {
				id_user: user.id_user,
				nome: user.nome,
				email: user.email,
				cargo: user.cargo,
				foto: user.foto,
			},
			message: "Login realizado com sucesso.",
		});
	});
});

// ====================
// ME (usuário logado)
// ====================
router.get("/me", verifyToken, (req, res) => {
	db.query(
		"SELECT foto FROM users WHERE id_user = ? LIMIT 1",
		[req.user.id_user],
		(err, results) => {
			const foto = !err && results?.length ? results[0].foto : req.user.foto ?? null;
			return res.json({
				success: true,
				user: { ...req.user, foto },
			});
		}
	);
});

// ====================
// REFRESH TOKEN
// ====================
// Aceita tokens expirados por até 7 dias após a emissão.
// Isso permite que o usuário retome a sessão sem precisar
// fazer login novamente após deixar o app aberto.
router.post("/refresh", (req, res) => {
	const authHeader = req.headers["authorization"];
	const token = authHeader && authHeader.split(" ")[1];

	if (!token) {
		return res.status(401).json({ success: false, message: "Token não informado." });
	}

	try {
		const decoded = jwt.verify(token, JWT_SECRET, { ignoreExpiration: true });

		// Rejeita tokens com mais de 7 dias de emissão
		const agora = Math.floor(Date.now() / 1000);
		const seteDias = 7 * 24 * 60 * 60;
		if (agora - decoded.iat > seteDias) {
			return res.status(401).json({
				success: false,
				message: "Sessão muito antiga. Faça login novamente.",
			});
		}

		const novoToken = jwt.sign(
			{
				id_user: decoded.id_user,
				nome: decoded.nome,
				email: decoded.email,
				cargo: decoded.cargo,
			},
			JWT_SECRET,
			{ expiresIn: "8h" }
		);

		return res.json({ success: true, token: novoToken });
	} catch (err) {
		return res.status(401).json({ success: false, message: "Token inválido." });
	}
});

export default router;