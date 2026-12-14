import { ShinyText } from 'ui/shiny-text'
import { Stack } from 'ui/structure/stack'

const durations = [1000, 2000, 4000] as const

export default function Duration() {
	return (
		<Stack gap="sm" align="start">
			{durations.map((duration) => {
				const seconds = duration / 1000

				return (
					<ShinyText key={duration} duration={duration} className="text-3xl font-semibold">
						{seconds === 1 ? '1 second per sweep' : `${seconds} seconds per sweep`}
					</ShinyText>
				)
			})}
		</Stack>
	)
}
