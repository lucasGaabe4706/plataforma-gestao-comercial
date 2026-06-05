// Singleton para compartilhar a instância do Socket.io com as rotas
let _io = null;

export function setIO(io) {
  _io = io;
}

export function getIO() {
  return _io;
}
