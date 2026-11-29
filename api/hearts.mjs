import { createHeartsHandler } from '../lib/hearts.mjs'

// Vercel Node function: unique hearts sent by visitors, stored in Upstash Redis.
// GET returns { count }; POST records one heart per visitor id.
export default createHeartsHandler()
