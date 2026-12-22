import type { StatusDotProps } from 'ui/status'
import { StatusDot } from 'ui/status'
import { serverStatuses } from './server-statuses.ts'

// The label names the status, because color alone does not tell it.
export default function StatusPlayground({ status = 'inactive' }: Pick<StatusDotProps, 'status'>) {
	return <StatusDot label={serverStatuses[status]} status={status} />
}
