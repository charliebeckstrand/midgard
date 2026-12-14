import { useState } from 'react'
import { ChoroplethChart } from 'ui/modules/chart'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import states from 'us-atlas/states-10m.json'
import { stateLabel } from '../../../../data/us-states.ts'
import { labelOfState } from '../../map/data.ts'
import { customersByState, heat } from '../data.ts'

// A click, a tap, or Enter on a state toggles it in the selection. Each
// selected state takes a ring.
export default function SelectRegions() {
	const [selected, setSelected] = useState<string[]>([])

	return (
		<Stack gap="md">
			<Text>Value: {selected.length > 0 ? selected.map(labelOfState).join(', ') : 'Empty'}</Text>
			<ChoroplethChart
				aria-label="Customers by state"
				geography={states}
				projection="albers-usa"
				legend="range"
				data={customersByState}
				series={[
					{ regionKey: 'state', valueKey: 'customers', colorRange: heat, colorName: 'Customers' },
				]}
				regionId={(feature) => String(feature.properties?.name)}
				regionLabel={stateLabel}
				selectedRegions={selected}
				onRegionClick={(state) =>
					setSelected((prev) =>
						prev.includes(state) ? prev.filter((item) => item !== state) : [...prev, state],
					)
				}
			/>
		</Stack>
	)
}
