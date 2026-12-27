import { vi } from 'vitest'
import type { RecordTools } from '../components/record-details'

/** What an open record needs from the app, each action a mock, with `fields` over them. */
export function makeRecordTools(fields: Partial<RecordTools> = {}): RecordTools {
	return {
		placeActions: {
			onAddVisit: vi.fn(),
			onEditVisit: vi.fn(),
			onEdit: vi.fn(),
			onDelete: vi.fn(),
			onDeleteVisit: vi.fn(),
		},
		tripActions: { onAddPlace: vi.fn(), onEditTrip: vi.fn(), onDeleteTrip: vi.fn() },
		tripLink: { trips: new Map(), href: () => '#', open: vi.fn() },
		placesByTrip: new Map(),
		formatWhere: () => '',
		onOpenPlace: vi.fn(),
		onOrderTrip: vi.fn(),
		...fields,
	}
}
