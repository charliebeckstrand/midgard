import { useState } from 'react'
import { MapPlat } from 'ui/modules/map'
import { Select, SelectLabel, SelectOption } from 'ui/select'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { stateLabel } from '../../../data/us-states.ts'
import { labelOfState, stateName, states, timezones, zoneCategories } from './data.ts'

const zoned = new Set(timezones.map((row) => row.state))

// A state with no timezone row has no option in the select, so the map disables
// it: it takes no pointer cursor, and a click on it picks nothing.
const unzoned = (state: string) => !zoned.has(state)

export default function SelectAState() {
	// One value drives the map and the select, so they always show the same state.
	const [picked, setPicked] = useState<string | null>(null)

	const zone = timezones.find((row) => row.state === picked)?.zone

	// A click on the picked state clears the pick.
	const pick = (state: string) => setPicked((prev) => (prev === state ? null : state))

	return (
		<Stack gap="md">
			<Flex>
				<Select<string>
					aria-label="State"
					placeholder="Select a state"
					value={picked}
					onValueChange={setPicked}
					displayValue={labelOfState}
					clearable
				>
					{timezones.map((row) => (
						<SelectOption key={row.state} value={row.state}>
							<SelectLabel>{labelOfState(row.state)}</SelectLabel>
						</SelectOption>
					))}
				</Select>
			</Flex>
			<Text>
				{picked === null ? 'Value: Empty' : `Value: ${labelOfState(picked)} (${zone} time)`}
			</Text>
			<MapPlat
				aria-label="US time zones"
				geography={states}
				projection="albers-usa"
				data={timezones}
				regionKey="state"
				categoryKey="zone"
				colorName="Time zone"
				categories={zoneCategories}
				regionId={stateName}
				regionLabel={stateLabel}
				onRegionClick={pick}
				isRegionDisabled={unzoned}
				selectedRegions={picked === null ? [] : [picked]}
				legend="right"
			/>
		</Stack>
	)
}
