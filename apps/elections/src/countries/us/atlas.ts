import usStates from 'us-atlas/states-albers-10m.json'
import type { Atlas } from '../types'

/** The states of the US. */
export const US_ATLAS: Atlas = { topology: usStates, object: 'states' }
