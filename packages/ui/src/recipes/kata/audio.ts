import { dan, iro, narabi } from '../kiso'

const { text } = iro
const { flex } = narabi

// The row fills its container. The root of the seek bar is `w-full`, and it
// shrinks in the row, so it takes the room between the button and the time. The row is a fieldset, whose minimum width is the width
// of its content in the browser, so `min-w-0` lets it shrink. The seek bar
// keeps a minimum width, so a container that takes the width of its content,
// such as a docs frame, does not collapse it. Each part takes the step of its
// nearest density scope.
export const k = {
	/** The row of the controls. */
	base: ['w-full min-w-0', flex.row, dan.gap.scale.sm],
	/** The seek bar. */
	seek: 'min-w-32',
	/** The time and the length of the audio. */
	time: [...text.muted, dan.text.small, 'tabular-nums whitespace-nowrap'],
} as const
