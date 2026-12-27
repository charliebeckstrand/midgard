import { appConfig, withAuth } from 'auth/config'

// The records and the folders are Mimir's, in asgard, through the gateway.
export default withAuth(appConfig, { gatewayApi: true })
