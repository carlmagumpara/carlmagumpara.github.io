import { createChatServer } from '../../lib/chat-server.mjs'

// Vercel serves this default-exported Node server at /api/chat/socket. Keeping
// the function path identical to the Socket.IO path is required: Vercel cannot
// upgrade WebSocket connections on rewritten or catch-all paths. REST calls to
// /api/chat/* are rewritten here by vercel.json. Fluid compute keeps sockets alive.
const { server } = createChatServer()

export default server
