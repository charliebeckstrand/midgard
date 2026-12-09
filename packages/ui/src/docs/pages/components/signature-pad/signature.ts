// A signature for the examples that show a signed pad, as the pad gives one: a data URL.
// It stretches to the box, as the image of a value does on the canvas and under it.
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="150" viewBox="0 0 400 150" preserveAspectRatio="none"><path d="M40 100c20-60 40-70 45-40s-15 50-5 45 25-55 40-50-5 45 10 40 20-35 35-30 0 30 15 28 25-30 45-28 10 25 30 22 30-20 50-18" fill="none" stroke="#3f3f46" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`

export const SIGNATURE = `data:image/svg+xml,${encodeURIComponent(SVG)}`
