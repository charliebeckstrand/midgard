import { EventsSwitch } from 'ui/events'
import { useHydrated } from 'ui/hooks'

// The switch turns the events on and off on this device. While they are on,
// the Events button shows in the header. The switch reads the setting of the
// device, so it renders after the hydration.
export default function TurnOnTheEvents() {
	return useHydrated() ? <EventsSwitch /> : null
}
