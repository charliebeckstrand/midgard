import type { ProgressGaugeProps } from 'ui/progress'
import { ProgressGauge } from 'ui/progress'

export default function ProgressGaugePlayground(props: ProgressGaugeProps) {
	return <ProgressGauge aria-label="Upload progress" {...props} />
}
