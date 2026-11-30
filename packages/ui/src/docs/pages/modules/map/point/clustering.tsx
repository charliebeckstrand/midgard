import { useMemo, useState } from 'react'
import { MapPlat, MapPoints } from 'ui/modules/map'
import { useIntl } from 'ui/primitives/intl'
import { Select, SelectLabel, SelectOption } from 'ui/select'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { labelOfState, miles, stateFrame } from '../data.ts'
import { deliveryStops } from './data.ts'

// The select offers each state that holds a stop.
const selectable = [
	...new Set(deliveryStops.flatMap(({ state }) => (state === null ? [] : [state]))),
].sort()

export default function Clustering() {
	const intl = useIntl()

	const [picked, setPicked] = useState<string | null>(null)

	// The picked stop, by its index in the stops that the map shows.
	const [stop, setStop] = useState<number | null>(null)

	const pickState = (state: string | null) => {
		setPicked(state)

		setStop(null)
	}

	// The map keeps its fit for the same geography object, so the frame is held.
	const frame = useMemo(() => stateFrame(picked), [picked])

	const stops = useMemo(
		() => (picked === null ? deliveryStops : deliveryStops.filter((stop) => stop.state === picked)),
		[picked],
	)

	return (
		<Stack gap="md">
			<Flex>
				<Select<string>
					aria-label="State"
					placeholder="All states"
					value={picked}
					onValueChange={pickState}
					displayValue={labelOfState}
					clearable
				>
					{selectable.map((state) => (
						<SelectOption key={state} value={state}>
							<SelectLabel>{labelOfState(state)}</SelectLabel>
						</SelectOption>
					))}
				</Select>
			</Flex>
			<MapPlat
				aria-label="Delivery rounds"
				geography={frame}
				projection="albers-usa"
				animate
				legend="right"
				selectedOverlays={stop === null ? [] : [{ id: 'round', index: stop }]}
			>
				<MapPoints
					id="round"
					label="Stops"
					points={stops}
					detail={`${stops.length} stops`}
					cluster={{ detail: (count, span) => `${count} stops · ${miles(span, intl)} across` }}
					// On the full country, a click opens the state of the summary. In one
					// state, a click picks the stop, and a second click clears it.
					onClick={
						picked === null
							? (_, index) => pickState(deliveryStops[index]?.state ?? null)
							: (_, index) => setStop((prev) => (prev === index ? null : index))
					}
				/>
			</MapPlat>
		</Stack>
	)
}
