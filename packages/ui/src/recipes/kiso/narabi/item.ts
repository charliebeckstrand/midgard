/**
 * Narabi item: icon and swatch dimensioning for sibling items in a list.
 * Composes the stepped icon size with the forced-colors safety net for High
 * Contrast Mode legibility.
 *
 * It sets no text color. A row that spreads it keeps the color of its own
 * recipe, such as the default text of a Menu row or the muted text of a Tab.
 * A `text-inherit` here came after that color, so the merge dropped the color,
 * and the row took the color of its container.
 *
 * The size is `shaku.icon.slot.base`. Thus an icon takes the step of the
 * nearest density scope, as the text and the padding of a Menu or an Option row
 * do. A kata with fixed chrome, such
 * as CommandPalette, sets `shaku.icon.slot.md` and `shaku.swatch.slot.md`
 * after it.
 *
 * A swatch takes the width of an icon (`shaku.swatch.slot.base`), so a label
 * after either one starts at the same edge.
 *
 * Layer: kiso · Concern: icon and swatch dimensioning
 */

import { sen } from '../sen'
import { shaku } from '../shaku'

const { forced } = sen

export const item = [...shaku.icon.slot.base, shaku.swatch.slot.base, forced.icon]
