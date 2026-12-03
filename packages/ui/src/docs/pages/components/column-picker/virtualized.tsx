import { useState } from 'react'
import { ColumnPicker } from 'ui/column-picker'
import { names } from '../../../kit/proper-names.ts'

type Truck = { id: string }

const trucks: Truck[] = names(
	Array.from({ length: 2000 }, (_, index) => `TRK-${String(index + 1).padStart(4, '0')}`),
).map((id) => ({ id }))

const levels = [{ label: 'Trucks' }]

export default function Virtualized() {
	const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set())

	const toggle = (ids: readonly string[], checked: boolean) =>
		setSelected((current) => {
			const next = new Set(current)

			for (const id of ids) {
				if (checked) next.add(id)
				else next.delete(id)
			}

			return next
		})

	return (
		<ColumnPicker<Truck>
			aria-label="Trucks"
			items={trucks}
			levels={levels}
			getKey={(truck) => truck.id}
			getLabel={(truck) => truck.id}
			getState={(truck) => (selected.has(truck.id) ? 'checked' : 'unchecked')}
			onToggle={(truck, checked) => toggle([truck.id], checked)}
			onToggleMany={(list, checked) =>
				toggle(
					list.map((truck) => truck.id),
					checked,
				)
			}
		/>
	)
}
