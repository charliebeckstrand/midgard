# Places

The places you have been.

```bash
pnpm --filter places dev
```

The app runs on port 3001.

```bash
pnpm --filter places test
```

`withAuth` sends each `/auth/*` and `/api/*` path to the gateway at `BIFROST_URL` (see [`.env.example`](.env.example)), which forwards the places and the trips to Mimir.

The suite covers what the app holds: the page, the utilities, the API client, the queries, the schemas of the forms, the proxy matcher, and the components.
It does not test the parts of `ui` that the components compose, because `ui` carries its own suite.

## The link preview

Each link of the app gives a message app the same preview: the name, the description, and `app/opengraph-image.png`.
A message app has no session, so the proxy sends it to the sign-in, and the preview reads no record of a person.
The pins of the picture are samples.

## The map

Three levels: the world, one country, and (inside the United States alone) one state.
`src/utilities/places-view.ts` holds that model, and every other question about the map is asked of it: which atlas to draw, which region the frame is cut to, and what the breadcrumb trail says.

The world draws under Mercator, one country or one state under a mercator centered on itself, and the United States whole under the composite that is only that country.
Mercator is not the honest choice about area.
It is the honest choice about shape, which is what a reader checks a coastline against, and area is not what a map of places you have been is for.

A country or a state zooms in until the map shows about 2.5 km from side to side (`viewZoomMax`).
The places of one city thus separate into their own dots.
The world stops at 8 times, and the reader opens a country to go further in.

Antarctica is not drawn.
Every world projection stretches the pole into a band across the foot of the frame, and it takes a tenth of the height to say nothing a reader of this app is looking for.
A place recorded there still draws; it groups under no country, which is the same answer the map gives for a place at sea.

The app opens on the smallest geography that holds every place.
A collection the states atlas accounts for whole opens inside the United States; one it cannot opens on the world.
The question is asked of the geometry, never of a country name.

A place opens in the view of its state, or else of its country.
A trip opens in the smallest view that shows its places: the state or the country that they share, or else the world.
A trip that goes nowhere yet leaves the map where it is.
That is so from the search, `My places`, `My trips`, and the link of a visit.
The country opens only when its map shows the place, in its outline or in the margin around it.
The map of Portugal leaves out Madeira, and the map of France leaves out French Guiana, so a place there opens in the world.
The world also opens for a place that no country holds, and for one in the United States that no state holds.

Each view has a map of its own.
When the reader opens a view from the map or from the trail in the header, the new map takes the focus.
The arrow keys thus go on.

The atlas abbreviates the names of many countries, such as `S. Sudan` for South Sudan.
`src/utilities/country-labels.ts` gives the full name of each one, and each part of the app that names a country of the atlas shows that label.
The text of a place shows the country that the geocoder gave.
The atlas name stays the key of a country in the groupings and in the address, and the main search and the country picker over the map find a country by it too.
The search of `My places` and `My trips` reads the text of the rows, so it finds a country by its label alone.

## The visited regions

The map tints each country and each state that holds a visit, and the legend under the map counts them, such as `4 countries, 7 states`.
A press on the legend turns the tint off and on, and the count stays.
Both come from the places, so there is nothing to mark by hand.
A visit with a day in the future is a plan, so it does not count until that day.
The last visit of a place in `My places`, and the sort by the visited date, leave out a plan too.
A trip alone does not tint a region, because it can be a plan and not a visit.
The filter bar changes neither: it picks the dots, not where the reader has been.

The world counts countries and states, and the United States counts states.
A view cut to one region shows no tint and no count, because it has no other region to compare.
The world map has no outline for a small country, such as Singapore.
That country counts, and it has a map of its own, but the world shows only the dots on it.
The states atlas also holds Washington, D.C., and the territories, and the count of states leaves them out.
Washington, D.C., takes the tint, and the map of the United States does not draw the territories.
The world map draws Puerto Rico as a country, but a place there is in the United States.
Its outline thus takes the tint of the state, does not count as a country, and opens the map of the state.

The geocoder names the country of a place, and the place takes that country where the atlas has it.
The outlines alone put a city such as Windsor, Ontario, on the wrong side of a border, and Ceuta in Morocco.
A place in a territory takes the territory from the outlines.
The geocoder can name the country that the territory belongs to, such as France for Tahiti.
`TERRITORIES` in `places-view.ts` lists them.

## The search of a place

The search in the form of a place finds a business, a place, or an address, and it also takes coordinates.
The search of each place of a new trip does the same, and it gives the places on record first.
`place-coordinates.ts` reads the forms that a reader copies from a map: decimal degrees with a sign or a compass letter, and degrees, minutes, and seconds.
Coordinates are the exact position of the place, so the address is then not required.
The geocoder gives only the town near them, and the place saves without it.
Two whole numbers with only a space between them, such as `7 11`, are a name and not coordinates.
Coordinates have no name either, so a new trip asks for the name of such a place.

"Use my location" under the search in the form of a place lists the places near the reader, the nearest first.
The browser asks for the permission at the first press, and the app does not read the location before it.
The button does not show in a form that opens while the browser says that the location is blocked for the site.
When the reader refuses at the press, the button stays until the form closes, with a message that says how to allow the location.
Safari says that the location is blocked only after a refused press in the same page load, so there the button shows again after a reload.
The last match is the location itself, for a place that the map data does not have.
The list leaves out house numbers, buildings, and roads, because on a street they are the nearest objects.
The location goes to the geocoder, as typed coordinates do, and the app does not store it unless the reader picks it.

When the geocoder fails, a search with nothing else to list says under its field that it is not available, and it opens no list.
The places on record that match, coordinates, and the location of the reader still show in the list.
A save that needs the position of a typed address shows the same message.
A place still saves with coordinates, because they need no geocoder.

A reader can also type the address with no pick in the search.
The form then asks the geocoder for the address when the reader leaves the field.
An address that the geocoder does not find thus shows its message before a save.
The save takes the match that the form found, and asks the geocoder only when it has none.

A pick also fills the category, from the kind of place that the map data gives, while the reader has not picked one.
`place-category-match.ts` holds the kinds that tell a category, and each other kind leaves the field empty.

The search of a place prefers the matches near the last place of the trip that the Trip field names.
For an older trip with no places, it prefers the matches near the location of the trip.
In the form of a new trip, it prefers the matches near the first place that the reader picked.
With no such position, the search in the form of a place prefers the matches in the state or the country on the map.
After "Use my location", it prefers the matches near the reader instead.

When the match is a place on record, the form says so under the name and offers a new visit to that place.
The visit takes the day, the trip, the rating, the photos, and the review that the reader filled.
A record holds no id of the geocoder, so `place-on-record.ts` compares the positions, and then the names of two near positions.
The form still saves a second place, because two places can share a position.

After a save, the app opens the new place or the new trip in its own view.
A place on a trip that is open, or added over the list of the trips, leaves that trip or that list open.

## The address

Where the reader is lives in the address bar, not in React state: the view, the filter, the tint of the visited regions, the open index, the open place or trip, and an open form for a new place or trip.
`src/utilities/places-url.ts` is the codec and `src/components/places-app/use-place-location.ts` binds it to the address bar, so a reload keeps the map, the Back button walks the drills, and a place is a link.

The unsaved entry of a form is not in the address.
`FormDraft` keeps it in the storage of the tab under the id of the user and of the record, so a reload fills the form in again, without its new photos.

The hook writes the address with `history.pushState` and `replaceState`, not with the router.
A router step runs the server page again, and the page reads the session, the places, and the trips from the gateway.
Each open and each close of a place then waited on those reads.
Next patches the two History calls, so `useSearchParams` gets the new address and the server gets no request.

A drill, an opened index, and an opened place are steps the reader can walk back out of, so each takes a history entry.
A change to the bar or to the tint does not.
Otherwise leaving the page would cost one Back press per category picked.

Each crumb that leads back is a link to the address that its click writes, so a new tab or a copied link opens the same step.

An empty `country` is the world stated outright, which is what parts it from an address the reader has not written yet.
The app writes the view it opened on as soon as the opening rule settles, so the two are never the same empty address.

## The index

`My places` opens the same set as rows, in a drawer over the map, and `My trips` opens the trips.
The map answers what is near here; the index answers where that place was, which is the question a hundred dots cannot.
It lists what the filter bar admits, so the two surfaces never disagree, and its own search and column filters find within that.

A row opens its record in the same drawer, and the trail starts at the list, such as `My places › Cream Northwest`.
A step from there to another record, such as from a place to its trip, stays under the list.
A record that opens outside an index, such as from the map, the search, or a save, starts its trail at its region.
The first crumb goes back to the list, with its search, its sort, its filters, and its scroll position, and it puts the map back where it was.

The drawer takes the height of its rows, up to a cap that keeps the map in view.
While the on-screen keyboard is up, a long list can take all of the screen that is left.
During a search it keeps the height that it had before the first letter, so the search field does not move while the reader types.

The code is in small parts:

- `trail-drawer` is the frame that each drawer of a record shares: the trail, the menu, and the close.
- `record-details` is the body and the menu of one open place or trip.
- `index-drawer` holds the two steps of an index, the list and the record, and the grid, which opens on the region of the view.
- `places-index` and `trips-index` give the columns of each kind.

A record moves the map to its own view, so `use-place-location.ts` keeps the view of the list in the history entry of the record.

## Trips

A trip is a name, its first and last days, and its photos.
It has no location field, because its places say where it goes, in as many states and countries as they are in.
A trip with no places holds the days until the reader knows where it goes: `My trips` lists it, and the map does not draw it.
An older trip can have a location of its own.
The map and the list use that location only while the trip has no places, and an edit keeps it.
A trip is one level above a place, so it holds the places on it.
The map draws places and trips as one mark: a trip is an amber square with rounded corners, and a place is a dot.
A trip has one square in each state or country that holds its places, at the first of those places.
While the map draws a trip, the places on that trip are in its squares, and they do not draw or count on their own.
Points that land close together merge into one, whatever their kind, and the count of a merged point is the number of dots and squares that it holds.
A merged point that holds a trip is a square.
One pick opens one panel, which lists the places and the trips of the point under their own headings.
`groupTravel` finds the region of each position, and it puts a trip in each region that holds its places.
The drill, the panel, the index, and the palette thus use one code path for both kinds.

A trip stores no list of places.
A place is on a trip when one of its visits names the trip with `tripId`, and the Trip field of a visit is the one control that sets it.
The panel of a trip lists its places by day.
A place is under the day of its first visit on the trip.
A visit has a day and no time, so the reader puts the places of one day in the order that they went.
The trip keeps that order as `visitOrder`, a list of visit ids that says nothing about which visits are on the trip.
A place that the order leaves out goes last in its day, by name.
A delete of a trip keeps its places and their visits, and Mimir clears the link.
The Show field of the bar picks the kinds that the map draws, and it shows only while the reader has a trip.

## Data

Mimir, a private service in asgard, keeps the data of each user: the places and the trips.
The gateway checks the session and forwards `/api/places/*` and `/api/photos/*` to it.
Mimir decides who can change what and how many places a user keeps.
`src/api/places-api.ts` calls it from the browser for the places and the trips, and `src/server/mimir.ts` from the page, both typed from `shared/mimir`.
After a change to the Mimir API, run `pnpm --filter shared openapi`.
The contract is in asgard's [`.claude/docs/midgard.md`](https://github.com/charliebeckstrand/asgard/blob/main/.claude/docs/midgard.md).

Photos are in a private bucket on DigitalOcean Spaces.
The form uploads each new file when it saves, through `shared/photos`.
Mimir signs an upload address through `/api/photos/uploads`, and the browser puts the file at that address.
A visit or a trip stores the object key of each photo, and Mimir reads each photo back with an address that holds for at least 45 minutes.
An open page thus reads the places and the trips again each 30 minutes.

The geometry comes from `us-atlas` and `world-atlas`.
`src/utilities/places-atlas.ts` imports the states and the 110m world into the code of the app, and the browser caches them with the rest of the code.
`src/utilities/places-country-atlas.ts` loads the 50m world, which has the fine coastlines and the small countries that the 110m world leaves out.
It is about 200 kB compressed, so the browser does not load it with the page.
It loads it when a country opens or is about to open, and to find the country of a new record outside the United States.
The outline of the 110m world shows until then.
When the fine one arrives, the outline becomes sharper and the map fits its frame again.
A small country has no such outline, so its map stays empty for that moment.

The map of a country starts from the parts of the country on the world map that are within 2,000 km of its largest part.
For France, that leaves out French Guiana.
The map then draws each part of the country that is within 500 km of the box of those parts.
Without that limit, the Caribbean islands of the Netherlands make the Netherlands a small mark in the corner of its own map.

## The first load

The first paint is the settled page, except for the map of one country, which draws again when the 50m world arrives.
The states and the world are in the code and the page reads the places and the trips on the server, so the first render has the opening view, the grouping, and the map in the frame that the address states.
A fetch of the atlas after hydration showed the United States first, and then faded to the state that the address named.

The page also sends the region of each record (`regionSeed` in `src/utilities/places-grouping.ts`).
To find a region, the app measures each state and tests the position of the record against the outlines.
In the browser, that work held up the hydration.
The server finds the countries in the 50m world.
The app does the work itself only for a record that is new or that moved.
The save of a new record outside the United States waits for the 50m world.
Thus the app puts that record in the correct country.

The index and the form drawer load after the map.
The index carries the data grid, and the form carries the address search and the date picker.
The app fetches their code when the main thread is idle, and renders each panel from its first open on.
