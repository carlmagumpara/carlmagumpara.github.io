import type { IncomingMessage, Server as HttpServer, ServerResponse } from 'node:http'
import type { Server as SocketServer } from 'socket.io'

export const CHAT_SOCKET_PATH: string

// Vite's httpServer can be an HTTP/2 secure server, so the accepted option is
// intentionally broader than node:http.Server here.
export function createChatServer(options?: { server?: unknown }): {
  server: HttpServer
  io: SocketServer
  handler: (request: IncomingMessage, response: ServerResponse) => void
  close(): void
}
