import { appConfig, withAuth } from 'auth/config'

// The gateway sends `/api/*` to Mimir, in asgard, which holds the data of the apps.
export default withAuth(appConfig, { gatewayApi: true })
