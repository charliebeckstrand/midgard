import type { Atlas } from '../../atlases'
import ac from './ac.json'
import al from './al.json'
import am from './am.json'
import ap from './ap.json'
import ba from './ba.json'
import ce from './ce.json'
import df from './df.json'
import es from './es.json'
import go from './go.json'
import ma from './ma.json'
import mg from './mg.json'
import ms from './ms.json'
import mt from './mt.json'
import pa from './pa.json'
import pb from './pb.json'
import pe from './pe.json'
import pi from './pi.json'
import pr from './pr.json'
import rj from './rj.json'
import rn from './rn.json'
import ro from './ro.json'
import rr from './rr.json'
import rs from './rs.json'
import sc from './sc.json'
import se from './se.json'
import sp from './sp.json'
import to from './to.json'

/**
 * The topology of the municipalities of each state, by the key of the state.
 * One file with all of them passes the 1 MB that Biome reads.
 */
const STATES = {
	ac,
	al,
	am,
	ap,
	ba,
	ce,
	df,
	es,
	go,
	ma,
	mg,
	ms,
	mt,
	pa,
	pb,
	pe,
	pi,
	pr,
	rj,
	rn,
	ro,
	rr,
	rs,
	sc,
	se,
	sp,
	to,
}

/** The municipalities of Brazil, one atlas for each state, on the frame of the map of the states. */
export const BR_MUNICIPALITIES: readonly Atlas[] = Object.values(STATES).map((topology) => ({
	topology,
	object: 'municipalities',
}))
