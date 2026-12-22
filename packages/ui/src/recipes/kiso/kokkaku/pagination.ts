/**
 * Kokkaku skeleton: pagination. Each button of the row is a square with the
 * height of a button at each density step. The composing skeleton gives the
 * number of buttons.
 *
 * `item` is that square. A page button takes its height from the line of its
 * small text and its padding. The Previous and Next buttons are icon-only
 * buttons, so their side is the height of a button too.
 *
 * Layer: kiso · Concern: skeleton form · Unit: pagination
 */

import { dan } from '../dan'

export const pagination = {
	item: [dan.radius.button, dan.size.pagination.square],
} as const
