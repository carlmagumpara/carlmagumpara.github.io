/** Typed surface for the browser chat client (implementation in chat-client.js). */
export function getVisitorIdentity(): { visitorId: string; token: string }
export function getDisplayName(): string
export function setDisplayName(name: string): void
export function uniqueId(): string
export function apiRequest<T = unknown>(path: string, options?: RequestInit): Promise<T>
export function createChatSocket(options?: { csrf?: string }): unknown
export function socketStatus(socket: unknown): 'online' | 'connecting' | 'offline'
