import { ProgressGauge } from 'ui/progress'

export default function Steps() {
	return (
		<ProgressGauge
			steps={8}
			max={8}
			value={3}
			color="blue"
			centerLabel={3}
			aria-label="Working on"
		/>
	)
}
