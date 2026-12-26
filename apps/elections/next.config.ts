import { appConfig } from 'auth/app-config'
import type { NextConfig } from 'next'

// The app is public and reads civicAPI from its own server, so it has no
// gateway rewrites. `appConfig` gives it the security headers.
//
// With Partial Prefetching, Next puts a second copy of the page data into the
// HTML of each request. The pages of an election then pass 1 MB, and Messages
// shows no link preview for a page over 1 MB.
const nextConfig: NextConfig = { ...appConfig, partialPrefetching: false }

export default nextConfig
