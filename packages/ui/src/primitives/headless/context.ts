'use client'

import { createContext } from '../../core/create-context'

const headless = createContext<boolean>('Headless', { default: false })

/**
 * The headless flag. A `<HeadlessProvider>` sets it. {@link useHeadless} reads it.
 *
 * @internal
 */
export const HeadlessContext = headless[0]

/**
 * Reads the headless flag. The flag is `true` inside `<HeadlessProvider>`. Headless-aware components
 * (Input, Textarea, FileUpload, Button) drop their chrome and render the bare
 * semantic element when it is set. The rest of their behavior stays (Control /
 * Form wiring, disabled state, `data-slot`, ref forwarding), and so does their
 * content, such as an affix or a clear button.
 *
 * A component does not read the flag for its chrome. `useHeadlessSlots` gives
 * the bare output of its unit, and `ControlFrame` and `HeadlessShell` drop
 * their element.
 *
 * @returns The ambient flag; `false` outside any `<HeadlessProvider>` (the
 * configured default), so the hook is safe to call anywhere.
 * @see {@link HeadlessProvider}: the provider that sets the flag.
 */
export const useHeadless = headless[1]
