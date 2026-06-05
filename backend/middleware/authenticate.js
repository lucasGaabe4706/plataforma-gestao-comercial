import jwt from "jsonwebtoken";
import db from "../db.js";

const JWT_SECRET = process.env.JWT_SECRET || "change-me-in-production";

export const authenticate = async (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({ success: false, message: "Usuário não logado" });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);

    const [rows] = await db.promise().query(
      "SELECT * FROM users WHERE id_user = ?",
      [payload.id_user]
    );

    if (!rows.length) {
      return res.status(404).json({ success: false, message: "Usuário não encontrado" });
    }

    req.user = rows[0];
    next();

  } catch (err) {
    console.error("❌ Erro ao verificar token:", err.message);
    return res.status(401).json({ success: false, message: "Token inválido ou expirado" });
  }
};
