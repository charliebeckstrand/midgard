import { appConfig, withAuth } from 'auth/config'

// A later change reads the records of the user from Mimir, in asgard, through the
// `/api/*` paths of the gateway.
export default withAuth(appConfig, { gatewayApi: true })
