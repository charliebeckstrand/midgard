/**
 * Kokkaku skeleton: pagination. Each button of the row is a square with the
 * height of a button at each density step. The composing skeleton gives the
 * number of buttons.
 *
 * `item` is the square of a page button. The line of its small text and its
 * padding give the height of a button at each step. `nav` is the
 * square of the Previous and Next buttons. They are icon-only buttons, so
 * their side is the height of a button too, and a row that holds them is that
 * tall.
 *
 * Layer: kiso · Concern: skeleton form · Unit: pagination
 */

import { dan } from '../dan'

export const pagination = {
	item: [dan.radius.button, dan.size.pagination.square],
	nav: [dan.radius.button, dan.size.pagination.square],
} as const
