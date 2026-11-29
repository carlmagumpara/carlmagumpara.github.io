import type { IncomingMessage, ServerResponse } from 'node:http'

export function createHeartsHandler(): (
  request: IncomingMessage,
  response: ServerResponse
) => Promise<void>
