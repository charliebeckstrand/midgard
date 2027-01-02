import { appConfig } from 'auth/app-config'

// The app signs its users in with Discogs, so it has no gateway rewrites.
// `appConfig` gives it the security headers.
export default appConfig
