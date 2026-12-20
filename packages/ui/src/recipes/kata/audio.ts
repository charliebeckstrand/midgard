import { dan, iro, narabi } from '../kiso'

const { text } = iro
const { flex } = narabi

// The row fills its container, and the seek bar takes the room between the
// button and the time. The row is a fieldset, whose minimum width is the width
// of its content in the browser, so `min-w-0` lets it shrink. Each part takes the step of its nearest density scope.
export const k = {
	/** The row of the controls. */
	base: ['w-full min-w-0', flex.row, dan.gap.scale.sm],
	/** The seek bar. */
	seek: 'min-w-0 flex-1',
	/** The time and the length of the audio. */
	time: [...text.muted, dan.text.small, 'tabular-nums whitespace-nowrap'],
} as const
