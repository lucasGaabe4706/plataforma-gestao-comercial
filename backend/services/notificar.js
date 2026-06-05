/**
 * Serviço centralizado de notificações.
 * Toda notificação deve passar por aqui para garantir push via socket automaticamente.
 */
import db from "../db.js";
import { getIO } from "../socket.js";

/**
 * Insere uma notificação no banco e faz push em tempo real via socket.
 *
 * @param {number} userId
 * @param {{ tipo?: string, titulo: string, mensagem: string, link?: string|null }} dados
 */
export async function notificar(userId, { tipo = "sistema", titulo, mensagem, link = null }) {
  await db.promise().query(
    `INSERT INTO notificacoes (id_usuario, tipo, titulo, mensagem, link, lida) VALUES (?, ?, ?, ?, ?, 0)`,
    [userId, tipo, titulo, mensagem, link]
  );
  getIO()?.to(`user-${userId}`).emit("notificacao:nova", { titulo, mensagem, link });
}

/**
 * Notifica múltiplos usuários em paralelo.
 *
 * @param {number[]} userIds
 * @param {{ tipo?: string, titulo: string, mensagem: string, link?: string|null }} dados
 */
export async function notificarVarios(userIds, dados) {
  await Promise.all(userIds.map((id) => notificar(id, dados)));
}
