import { createChatServer } from '../lib/chat-server.mjs'

// Vercel serves this default-exported Node server at /api/chat, including
// Socket.IO upgrades at /api/chat/socket. Fluid compute keeps connections alive.
const { server } = createChatServer()

export default server
