// A module whose load takes 300 ms, as the first load of a heavy module does
// while Vitest transforms it. `load-settle.test.ts` loads it.
await new Promise((resolve) => {
	setTimeout(resolve, 300)
})

/** Shows that the module loaded. */
export const loaded = true
