# Elections

Election results by state, district, and county.
The app shows these elections of 2026:

- The midterms of the US: the Senate, the House, and the governors.
- The general election of Brazil: the president, the Senate, and the governors.
- The general election of New Zealand: the House, with its electorates and its party vote.

```bash
pnpm --filter elections dev
```

The app runs on port 3003.
It is public: it has no sign-in, and it reads no data of a user.

Each push to `main` deploys the app to `elections.ivoryimage.dev`, through the `elections` component of [`.do/app.yaml`](../../.do/app.yaml).
The build prerenders the pages, so it reads civicAPI.

```bash
pnpm --filter elections test
```

## The results

The repository holds the result of New Zealand ("The declared results", below).
[civicAPI](https://civicapi.org) gives the results of the US and Brazil.
It is free, needs no key, and asks for attribution, which the footer of each page with its results gives.
The server of the app is the only reader.
`src/server/civic.ts` reads `race/{id}` and `race/search`, and the reader of the country (`reader.ts` in `src/countries/<code>`) reads the race results into the types of the app.
A race reader fails closed: an answer without a field that the screens need throws, and the error page shows it.
A skipped row would change a total with no sign.

The readers accept only nonnegative safe integers for votes and seats, and only positive safe integers for race ids.
A percentage of votes or of reporting can include a fraction and must be from 0 to 100.
In Brazil, a race for governor without a seat count fills one seat.
An invalid number gives its field path in the error message.
If a complete race answer is not JSON, the error message gives the race id.

The app compares `last_updated` to find the newest result.
Each race and aggregate must give a valid date and time with seconds and a time zone, such as `2026-11-03T23:30:00.123Z` or `2026-11-03T20:30:00-03:00`.
An invalid update time fails the read.
The times of a poll closure or a call remain optional.

A national race of civicAPI gives an office: the race of each state or district, and the seats of each party.
The US has three.
Each state or district of a national race must have a unique key and race id.
A House key must contain only the state code, a hyphen and two digits (`ga-06`) or `al` for an at-large seat (`ak-al`).
One race of a state gives its counties.

The country code of each race must be a string.
The aggregate and its national runoff must name the country of the election in the registry.
The reader checks the country before it requests the state races of an aggregate.
A regional race must also give a string for the province.
The province can name the state alone (`GA`) or include the country of the race (`BR-SP`).
The reader ignores case and rejects a foreign prefix or an extra segment.

Each civicAPI contest in the registry gives the exact `electionType` of its office.
The aggregate, runoffs and individual races must give that value in `election_type`.
For example, the Senate is `US Senate` in the US and `Federal Senate` in Brazil.

The app rejects a civicAPI race id that names more than one office in the election before it sends results to the Drawer.
For a race in the national results, the detail reader checks the country, state and full district code against the entry.
A statewide race must have no district, or the code of its state as the district, as civicAPI gives the governor of Arizona (`AZ`).
The cache key includes the race id, country, place code, office type and expected date.

A state or district result must omit the top-level `municipality` field or set it to `null`.
This rule also applies to runoffs.
A state result can still give the votes of each municipality in `region_results`.

Brazil has one national race for the Senate and one for the governors, but each of the two gives only the votes of the parties.
It names no candidate and no winner, so the reader of Brazil also reads the race of each state, and counts the seats from the winners there.
The reader checks that each state returns the race that the aggregate names for it before it counts seats.
It reads the state races from civicAPI because a cached result can be out of date.

Each national race reads up to 14 of the 27 states at a time.
If a required state race is unavailable, the reader starts no more state reads for that national race.
It finishes the reads in progress so it can still report malformed results.

The registry gives the date of the first round.
The aggregate and its state reads must match this date.
The reader compares `election_date` as a calendar date or the UTC day of a timestamp with a time zone.

A runoff is a separate race in civicAPI.
In the US, the first round marks the candidates who advance with `advanced`.
In Brazil, civicAPI can mark both finalists as winners of one seat.
The reader applies any confirmed result before it identifies the finalists.

When an office has finalists, the server searches civicAPI for `Runoff` in that country.
The search starts the day after the first round and has no end date.
The cache keeps the matches of each office for a minute while the runoffs go on.
It keeps them for hours once each race with finalists has exactly one runoff that is fully in and called.
The search also gives the local runoffs of the country, and the server skips each row of another office before it reads the row.

The search gives the office in `type` and the details give it in `election_type`.
The office, state, full district code and names of the finalists must match.
The rule for the district of a statewide race is the same as for the details.
For a national runoff, the full name excludes the separate results from abroad.

The server needs one match per race with finalists.
It checks the date, office, place and candidates again in the runoff results.
The cache keeps the counts of the two rounds separately.
Each detail read of a runoff checks the date and the finalists against the race entry.
The order of the finalists can change with the vote count.

If the search fails, the server can reuse the last verified matches in the same process.
It checks the finalists again and reads the runoff counts through the usual cache.
Without a match or with more than one match, the result is unavailable.
The first round cannot take the place of the runoff.

When searches for a race overlap, the server uses the order in which they started.
An earlier search cannot replace or remove links that a later search found.
It cannot restore links that a later search rejected.
A read that reuses verified links during an outage does not change the order.

The region keeps the first round and takes its votes, winners, counties and times from the runoff.
The national totals can already include a call for the region.
The app removes the seats of the previous winners before it counts the seats of the runoff winners (`src/server/runoffs.ts`).
A change of party moves the seat, and a withdrawn call leaves the seat open.
A change in the number of seats, too many winners or a missing seat in the previous totals fails the read.

A race for the whole country can have one runoff, which gives the result of the country and of each region.
Both rounds must have the same set of regions.
The order and race ids of the regions can differ.
Each region in the runoff must have the same finalists as the whole country.
In a first round of Brazil with no majority, civicAPI marks both candidates of the runoff as winners.
Thus the reader does not call a race that has more marks than seats.

A race can fill more than one seat: a Senate race of Brazil fills two.
The race is called once each of its seats has a winner.
Its lead is the lead for the last seat: in a race for two seats, the lead of the second candidate over the third.

The race for president of Brazil is one race for the whole country (`whole` in `NationalRace`).
Each state holds a part of it.
A part fills no seat, so it has no winner.
Thus a map gives a state the color of its leader, and the pages of the election list no part as an open race.
The page of a state shows its own part.
A part is called once the whole race is called.
The votes from abroad are in no state, so they count only in the totals of the race.
The count of the race ends when those totals are fully in, and not only the states.

civicAPI does not have the winner of the governor of Rio de Janeiro.
The electoral court confirmed that winner after a new count, so the reader of Brazil names the winner by hand, with the source (`CONFIRMED` in `src/countries/br/reader.ts`).
The name counts only while civicAPI marks more winners than seats.

The cache keeps each parsed race for a minute while the count goes on.
A race that is fully in stays for hours once it has a winner for each seat or a set of finalists.
A race is fully in at 99.9% reporting, because civicAPI ends a count there and not at 100% (`src/utilities/race-math.ts`).
The cache of the races never serves a race after its time.
Do not add a handler that serves an old race while it reads a new one, and do not make the time of a race longer (#3399, closed).
The static shell of a page is a different cache (below).

The page does not refresh its results: a reload or a navigation reads them again.
A new render of the page reads the results of the Drawer again with it, so the Drawer has no clock of its own.
The page seed and the result API mark the start of the read on the server.
The Drawer keeps the newest source update of a race, or the later server read when the update times match or are not known.
A subregion has many races and no one source update, so it keeps the later server read.
A newer seed restarts a pending API read through the shared query client, because that read can have a newer result.

Each minute, while the tab is visible, the page reads the build of the server from `/api/build`, and no data (`useBuildWatch` from `shared`).
After a deploy, the footer shows "New build available", with a Refresh button that reloads the whole page.

A changed number rolls to its new value through the `Odometer` of `ui`, and under reduced motion it goes to the value with no roll.

In the US, a county row with a FIPS code joins the county of `us-atlas`.
A `County` row with no code takes the code of the atlas county of the same name, with no periods.
A `County` row with no code, no atlas county, and no votes changes no total, so the parser leaves it out: Chicago is such a row in the House districts of Illinois, and Cook holds its votes.
The Alaska areas of Chugach and Copper River add into the Valdez-Cordova area that the atlas still draws.
The towns of New England and the state house districts of Alaska are parts of a county row, so the parser leaves them out.

In Brazil, a row has no code, so a municipality joins the atlas by its name in its state.
Boa Esperança do Norte is newer than the atlas, so its votes add into Sorriso.

civicAPI gives no time of the polls and no time of a call for Brazil.
Thus the overview of its election has no Latest calls, and its races show no times (`times` in its `country.ts`).

### The declared results

A contest can name a declared result (`declared` in the registry) in place of a race of civicAPI.
The repository then holds the whole result, and the app reads no race of it.
Use one only for a count that is final, because a new number needs a deploy.

The House of New Zealand of 2026 is a declared result (`src/countries/nz/house-2026.json`).
The data of civicAPI stopped at the count of the election night, and it marks no winner.
The special votes and the recounts then changed the leader in Hamilton East, Wairarapa, and Wellington Bays, and the seats of the parties.
Thus the votes come from the final count of the [Electoral Commission](https://electionresults.govt.nz), with the recounts of 2026-12-08.
The Commission says that its site is not the formal declaration.

New Zealand fills its House from two votes.
The candidate with the most votes wins an electorate, and the party vote gives each party the seats of its list.
`house-2026.ts` counts the seats of the electorates from the votes, and the file holds the list seats of each party.
The overview shows both in the "Party vote" table (`partyVote` in `NationalRace`).
A party with no seat is in the "Other" row.
A phone shows only the vote and the total seats of each party.

## The elections

`src/elections/registry.ts` holds the elections.
A new election is one more entry, with the same routes and screens: the screens read the depth of each contest (`country`, `region`, or `district`) and its majority, never the name of an office.
The status of an election comes from its races, and no one sets it.
An election with no votes is still to come, and it is past once each of its races is fully in and called.
The overview shows Latest calls only while the votes are counted, between these two.
The browser asks for the newest five calls at `/api/elections/2026/us/midterms/calls` when the overview shows.
The national result gives no call times, so the server checks each called statewide race before it takes the newest five.
An API request for a list or a county map reads up to eight races at once.
If the browser cancels the request, the server starts no more reads.
If a called race has no call time or its read fails, the overview says that some times are unavailable and still shows the newest calls it can date.

## The regions

The screens know two levels of place: a region and its subregions.
In the US, a region is a state, and a subregion is a county.
In Brazil, a region is a state, and a subregion is a municipality.
New Zealand has no states, so a region is an electorate, and it has no subregions (`subregion` is `null`).
A region with no subregions has no page of its own: the Drawer shows its race.
Each country holds the names of both levels, its regions, and the form of the id of a subregion.
The labels, the headings of the search, and the params, such as `county` or `municipality`, come from the names of the levels.
Thus no screen names a state or a county.

An election can have one office with one race in each region, as in New Zealand (`soleContest`).
The region is then its race.
The Drawer opens the race with no overview over it, and the search lists the race and not the region.

This file says "county" for a subregion of any country.

## The countries

A new country needs its own data, and no new screen.
Its data is in one folder, `src/countries/<code>`, with the lowercase ISO 3166-1 alpha-2 code as its name:

| File | Holds | Loads in |
| --- | --- | --- |
| `country.ts` | The name, the two levels, the regions, the parties with their colors and codes, the source of the maps, the source of the results, whether the map draws the codes of the regions, and whether civicAPI gives the times of its races | The browser |
| `atlas.ts` | The shapes of the regions, projected onto a flat frame, as one atlas or more | The browser, with the map or the search |
| `server.ts` | The reader of the races, the declared results, and the shapes of the subregions on the same frame | The server |

To add a country:

1. Add its code to `CountryCode` in `src/countries/types.ts`.
   The type check then fails at each record that has no entry for the code.
2. Add its folder, and its entry in `index.ts`, `atlases.ts`, `atlas-loader.tsx`, and `server.ts` of `src/countries`.
3. Write its reader, or add its declared result.
   `createRaceReader` (`src/server/readers/race.ts`) reads one race from a few rules of the country, such as the seats that a race fills and the place that a row counts in.
4. Add its elections to the registry.

The registry says where the races of an office are (`depth`).
An office has one race for the whole country, one in each region, or one in each district.

The server can read all atlases from `atlases.ts`.
The national map, its search in the bar, and the region icons in search share a separate chunk for each country through `atlas-loader.tsx`.
The map renders on the server.
The browser loads the shapes of another country only when it needs them.

The shapes of the US come from `us-atlas`.
No package has the shapes of Brazil, so the repository holds them (`src/countries/br`).
They come from the municipal mesh of the IBGE, the statistics office of Brazil: `https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR`, with `intrarregiao=municipio` and `qualidade=intermediaria`.
The terms of the mesh are [compatible with Creative Commons BY 4.0](https://biblioteca.ibge.gov.br/visualizacao/livros/liv102169.pdf), which permits a changed copy and asks for a credit.
The footer gives the credit.
The names are the names that civicAPI gives, because a result joins the atlas by its name.
`mapshaper` cleaned and simplified the shapes (10%, with each shape kept) under a Mercator projection, on a frame 975 units wide.
The states are the union of their municipalities, so the borders of the two maps agree.
The municipalities have one file for each state, because Biome reads no file over 1 MB.

The shapes of New Zealand come from Stats NZ: the [general and Māori electorates of 2025](https://datafinder.stats.govt.nz/data/category/electorates/2025/final/), under Creative Commons BY 4.0.
The repository holds them (`src/countries/nz/electorates.json`).
The Māori electorates cover the same land as the general electorates, so the country has two atlases, and a Segment beside the office switch changes between them.
A picture of a link preview puts the two side by side.
The line between its shapes is thinner for a map with many small shapes, or it covers the electorates of Auckland.
The electorates of Stats NZ go 12 nautical miles into the sea.
Thus `mapshaper` cut them at the coast of the Statistical Area 3 layer of Stats NZ, and simplified them (3%).
The map leaves out the Chatham Islands and each island under 8 km².

## The routes

| Route | Page |
| --- | --- |
| `/` | Every election |
| `/2026` | The elections of a year |
| `/2026/us` | The elections of a country in a year |
| `/2026/us/midterms` | The overview: the balance of power, the closest races, and the latest calls during the count |
| `/2026/us/midterms/senate` | The national map of an office, and its closest races |
| `/2026/us/midterms/georgia` | The overview of a state: a card of each office with a race in the state. An electorate has no page |
| `/2026/us/midterms/georgia/senate` | An office in a state: the county map, with the result of its one race or the cards of its districts |

A segment under an election is an office or a state, so the route folder is `[section]`.
A state takes its name in lower case with no accents, with a hyphen for each space, such as `new-york` or `sao-paulo`.
No state has the slug of an office.

The first three routes are the level pages.
Each level page reads the results of only the elections in its scope (`src/components/level-page`).
The search in the header takes all elections from the registry, newest first.
The home page groups elections by year, newest year first.
The Filters panel narrows the list by country, date, and count status.
It is a sheet on a screen narrower than `sm`, and a small centered panel on a wider one.
Select the full week (Sunday to Saturday), this month, last month, this year, last year, or a custom range.
For one day, select the same start and end date.
The date picker closes when you select a preset or enter both dates of a custom range.
To change only one date of a saved range, change that date and close the picker.

When the count changes, the panel announces how many elections match the filters.
Clear filters shows only when the panel has a selection.
The list and address change only when the reader confirms the selection.
If the list is empty, Clear all filters returns focus to the Filters button.

The address keeps the country and status in `country` and `status`.
It keeps the first day in `date` and the last day of a longer range in `through`.
Both days are in the range.
Old links with only a `year` show that full year.
The year page lists all elections of that year.
If the year has more than three elections, the reader can search by country or election name.
The country page lists only the elections of that country in that year.
A card identifies a count in progress or a result that is unavailable.
The title of a card is the country, because many elections have the name "General Election".
Under it are the flag, the name of the election, and its day.
The year is in the heading or the trail over the list, so no card repeats it.
The flags come from `country-flag-icons`, and the server renders them.
The trail of the header is the title of a level page, so the heading of the body is only for a screen reader.

The Drawer shows a state, its offices, its districts, and its counties over each page of an election.
Its step is in the search params: `?region=ga` opens the overview of a state, `&office=senate` its race, and `&district=06` a district of the House.
`&county=13121` then opens a county of that race.
`?region=ga&county=13121`, with no office, opens the overview of a county.
A county that is not in the state shows the overview of the state.
A district or an office with no race shows the step above it, and a state with no race keeps the Drawer closed.
The link preview takes the same step (`shownStep`).
`&view=counties` opens a race on its map (By county), so a reload opens the same view.
A switch of view writes over the history entry, so Back walks the trail and not the switches.
A race card, a row of the latest calls, an office card of the Drawer, and a crumb of its trail are links to the address of their step, so a new tab or a copied link opens the same step.
A plain click moves the Drawer in place, with no navigation.
The search of a race is in a bar under the trail of the Drawer.
The bar stays on both views, so a switch of view does not move the content.
On the overview, the search filters the candidates by name.
For a runoff, it also filters the candidates of the first round, and opens that section.
On the map, the search finds a county of the race by its name, and a pick opens the county.
This search ignores periods and spaces, because civicAPI and the atlas write some names in two ways, such as `La Salle` and `LaSalle`.
A county keeps the view of its race.
A switch of office in the Drawer keeps the view and the county, and a green check marks the current office in the menu.
A switch to the House of a state with one district opens the race of that district.
With two or more districts, it opens the list of districts.
The address then keeps the view and the county for the next switch.
On a reload on the map, the page reads the county shapes on the server, so the first paint draws the map.

`src/utilities/elections-url.ts` reads and writes the paths and the params, and `src/hooks/use-drawer.ts` moves the Drawer.

The Drawer is a `Dialog` of `ui`.
It is centered at each width.
On a phone, it fills the width between its insets, and from `sm` it stops at the `lg` width of a panel.
Its height travels to each new height of its content (`height="fit"`).

The Drawer shows a race from the national results at once, and reads the race for its counties and its times.
When the first read fails, an alert under the view switch says so, and its Retry button reads the race again.
The county map then stops its pulse.

If a refresh fails, the Drawer keeps the results and shows an amber warning with Retry.
A race shows the time of its last source update in the zone of the region.
A county overview has no single update time for its races.
The warning stays during a retry and clears when the read succeeds.

On the map in the Drawer and on the page of an office in a state, Retry reads the outlines again if they did not load.
It keeps the results that already loaded.
If both reads fail, the map offers Retry for the results first and then for the outlines.

The overview of a county has a card for each race on its ballots.
Examples are the Senate, and each House district that the county is in.
A card shows the two leaders in the county, and it opens the county in that race.
`/api/elections/2026/us/midterms/regions/ga/13121` gives these results, because the page does not hold the counties of each race.
The route checks that the county belongs to the state before it reads the election.
The server indexes the names and ids of the atlas by state without drawing the shapes or the icons of the search.
The Drawer, search and map use the same labels.
A city that shares its name with a county of its state has "City" after its name.
The reader of civicAPI still uses the original atlas name for a row without a code.
The route and the page check up to eight races of the state at a time, in the order of the registry.
If the browser cancels the request or a race fails, the route starts no more races.
A failed read gives no partial list of cards.

Screen readers skip the bars that repeat the vote shares, seat counts, or candidate names in the text of a card.
The bar of a race with no votes is empty, because two equal halves read as a tie.

Each screen gives the percent reporting with one decimal, and never rounds it up.
Only 0% and 100% have no decimal.

A special election or runoff has an overline 8 px above its title on a page, card, or search result.
A region page names the office in the overline.
A view with many races labels the individual races.
In the Drawer, the overline stays above the trail when a subregion opens.
The title for screen readers gives the trail and then the election type, so the overline does not repeat it.
The close button centers on both lines.

The US aggregate omits election names.
The server searches civicAPI once for the word `Special` in US election names on the first round date.
The search runs with the counts and the cache keeps the IDs for hours.
Each office matches the IDs to its races.
A runoff keeps the ID of its first round for this check.

If the search fails, takes more than 15 s or gives an incomplete answer, the counts still load.
The cache keeps that failure for at most one minute.
The Drawer, the latest calls and the regional runoffs also check the name in the race details.

The first round identifies a runoff.
A closed section after the candidates and any poll and call times shows the share of each candidate in the first round.
The search also finds a candidate of only the first round.
If you close the section, a change to the search opens it again when a candidate of that round matches.

The search in the header of an election finds its states, counties, and races, and a pick opens the Drawer on the page.
The search in the header of each level page finds each election, and the states, counties, and races of each.
A pick there opens the page of the election, with the Drawer on the pick.
`src/utilities/race-search.ts` gives the rows of both.
A state also matches by its postal code, such as `TX`, and a district by its code, such as `LA-05` or `LA-5`.
The search for a district in the Drawer matches the same codes.
It is in the bar under the trail, for a state with more than three districts.
A step of the Drawer with nothing to search has no bar.
Each search ignores marks, such as the apostrophe of `O'Connor`, but not the hyphen of a district code.
A state whose postal code is in the query comes first, and then the order is by the name of the state.
A group shows at most eight rows.
When it hides some, its heading gives the count of all its matches, such as "House (8 of 38)".
The row of a state starts with the shape of the state, which the browser draws from the atlas of the national map (`src/components/region-icon`).
The row of a county starts with the shape of the county, and the name of its state is under the name of the county.
A county matches by its own name, and a word for its state narrows the matches.
For example, "washington or" finds the county in Oregon.
The first nonblank query loads the counties and their shapes from `/api/regions/us`.
Thus they add nothing to the HTML of a page.
The search of a level page also reads the races of each election then, from `/api/elections/2026/us/midterms/races`.
The elections show at once, without either request.
When the field clears, the reads stay active until the search closes.
For a query, the last row shows dots while the races or places load and no read has failed.
If a read fails, the row offers Retry for the missing results, even while other reads continue.
Retry keeps the search open, the query in the field, and the results that have loaded.
The row of a race names its two leaders.
At its end, the row shows the lead, such as `D+18.1`, after a head-to-head bar of the two leaders.
A race that fills more than one seat has no bar, because its leaders do not run against each other.
A narrow screen shows the lead with no bar.
A race that is not called has an amber dot before its result.
A race of two or more candidates with no votes shows no result.
The color of a row is the party of the winner, or of the leader while the race is not called.
When the query finds a candidate that the row does not show, the row names that candidate after the leaders, so that each row shows why it matches.
An empty query shows no rows, so the search of an election opens on the search field alone.

The layout of an election renders the view of each of its pages, and `src/components/election-views` shows the view of the current page.
The other views stay mounted and hidden, so an office switch shows a view that is already rendered.
The heading and the office switch are over the views, so one switch stays in place and its mark travels to the pick.
A national page holds only its Drawer.
Each state page renders the same set of state views and its Drawer.
The page knows the office in the address, so it can supply that map alone.
The trail of the header ends at the state.

A pick of the office switch writes the address in place, with no navigation, as a move of the Drawer does (`src/hooks/use-address.ts`).
A plain click on an office card of a state does the same.
The views follow the address of the browser at once.

The views get all race cards and their update times from the national results.
Hidden views have no query subscriptions, so the cards need no call times or county results.
A switch shows the cards at once and can reuse the calls or the county map while the query is fresh.
The router takes the address too, so Back and a reload go to the page of the pick.

The overview of a state in the Drawer links to the page of the state.

On the page of an office in a state, an office with one race shows the counties of the race, and a click on a county opens the county in the Drawer.
An office with more races, such as the districts of the House, shows the votes of each party in each county, added over the races.
A county can be in more than one district, so a click on it opens nothing.
The map has the ratio of the state, so its frame has its final size in the first paint.

On a direct visit, the server supplies the outlines and county results of the visible office.
The first paint includes the colors and the legend when the map is ready.
For an office with several districts, the server reads up to eight districts at once.
If the county results take more than 200 ms, the page sends the district cards with a placeholder for the map.
The same response sends the map when all district reads finish.
The browser starts no extra request while it waits.

For a link with a region in the query, the Drawer takes priority.
For that link, a map with more than 300 subregions, or a switch to another office, the browser loads the map.
If civicAPI cannot supply the map on the server, the browser tries again.

For example, `/api/elections/2026/us/midterms/maps/ga/house` reads only the districts of Georgia.
The page offers Retry if the map results fail, because a map with missing districts would give the wrong totals.

The build prerenders each election of the registry and each of its offices.
The static shell of a page holds the layout with its results.
Cache Components serves that shell, and renders the next shell in the background once the time of its results in the cache is over.
Thus a visit to a national page does not wait for civicAPI.
A link to an election prefetches the shell and its code before the click.

A build does not fail when civicAPI is down.
When a read gets no answer, an answer after 15 s, or an answer that is not OK, the cache keeps the failure for one minute at most.
In Brazil, the national read and two rounds of state reads can use 45 s of the 54 s for a cache fill.
Each failure writes one warning with its cause, so the build log names each race that the build left out.
A prerender leaves out an entry with this short life, so the static shell of each page that reads the race has no results, and the page reads them on a request.
A page that needs the missing results for its totals shows the error page.
A shared link that needs a separate read for the Drawer still opens the page if that read fails.
The browser then reads the race or county through the usual route and offers Retry if it cannot load.
The query client skips automatic retries for refusals such as a missing race, but retries timeouts, rate limits and server errors.
A missing county still gives an empty result with the time of the read.
Thus the static shell keeps no failure and no old race.
A race answer that the parser cannot read still fails the build.

## The link previews

A message app shows a title, a line of text, and a picture for a shared address (`src/server/preview.ts`).
The title of a page, the title of a preview, and the headings of the search of every election name the country of the election.
Two countries can hold an election of one name in one year.
A message app keeps a preview after it sends the message, so a preview tells only called results.
A race that is not called has no result in its text, and its map stays gray.

An address with an open Drawer gives the preview of the race, the office, or the state that the Drawer shows.
A district takes its own text, and the picture of the House of its state.
A page that lists elections takes the picture of its newest election.

The picture is a map with no words, because the message app shows the title under it.
An election takes the map of its office with a race in each district, such as the House, or else of its first office.
An office takes its own map.
A state shows its counties in one gray, and an office in a state shows the leader of each county.

The `preview-image` route of each page of an election draws the picture with `ImageResponse` from `next/og` (`src/components/preview-picture`).
`ImageResponse` runs no `ui` and no stylesheet, so a picture takes its classes from `tw` and draws its own map.
The full address of a picture comes from the `metadataBase` of the root layout.

Messages shows no preview for a page whose HTML is over 1 MB, so each page of an election stays under that size.
The app turns off Partial Prefetching, which puts a second copy of the page data into the HTML (`next.config.ts`).
The server gives a state map its finished rows (`subregionRows`), and not the candidates of each county.
The race of an open Drawer travels packed (`src/utilities/race-pack.ts`).
The largest address is the House page of Texas, at 0.73 MB.
A race of more than 300 subregions, such as in Minas Gerais, stays out of the page, and the browser reads it when the Drawer opens (`src/server/drawer.ts`).

## The design

Each screen shows only what a reader needs.
No label reads "All", and a title has no badge beside it.
A collapse toggle can show the count of the rows that it hides.
A list of elections stacks its cards in one column.
On a phone, the cards of an election also stack in one column, and a wider screen shows two or three columns.
A page at 390 px wide has no overflow.
The status of the count shows only in the footer.
A page with no results has no footer.

A call is a solid green dot before the percent reporting.
The footer of a race overview or a subregion keeps the percent reporting and the total votes in view while the candidates scroll.
Hover over the count or tap it on a touch screen to see the label `Total votes`.
The percent reporting rounds down, so a count that is not full never shows 100%.
A race that is not called has an amber dot that pulses.
The palette green is for a call, so no party takes it but a party with green in its name, such as the Green Party of New Zealand.
The MDB, Podemos, and the PV of Brazil are known by a green of their own, and they take it.
The call keeps its dot or its check, so the two do not read as one.
A winner has a green circle check after the name.
A county shows no check, because a race is not won in a county.

The party is the only badge in a candidate row.
A detail row has no avatar, so only the badge and the bar carry the color of the party.
A status mark is an icon after the name.

In a detail row, a gray `Landmark` icon marks an incumbent.
The tooltip shows the name of the button, "Incumbent", and adds no description.
Keyboard focus opens the tooltip.
It also opens on hover if the primary pointer can hover, or on a tap otherwise.

The largest parties of a country have a color of their own.
In the US, the Democratic party is blue and the Republican party is red.
A choice with no party, a nonpartisan race, and a write-in are zinc, and a map names them "No party".
Each other party is amber.
In New Zealand, the largest parties have a color each, and each other party is zinc.
In Brazil, each party in `country.ts` has the color that people know it by, as civicAPI gives it.
Each other party is zinc.
Some of these colors are near each other, so the legend, the tooltip, and the data table always name the party.
A color that is too dark for dark mode has a lighter step there (`light-dark(…)`).
Some of these colors are too light to read as text, so the badge of such a party is neutral and has a swatch.
The screens put no party of these countries on a side.
The seat chart of the US has its two parties at its ends, and the charts of Brazil and New Zealand start with the largest party.
Once each seat of a chamber is called, its two large counts give the change of its seats, such as "+9".
No source of results gives the earlier seats, so the registry holds them with their source (`before`).
The US Senate and the governors compare with the seats just before the election.
The US House and New Zealand compare with the result of the last general election.
Brazil has no change, because no clear earlier count was found.
The margin of a race is the lead for its last seat, of any party.
In a race for one seat, it is the lead of the leader over the runner-up.
A candidate with no votes does not lead.
Thus a race with no votes has no margin, and it is not a closest race.
The page of the House in a state still lists it, after the closest races.
It has no color on a map until its call.

The overview and the page of each office with a race in each region or district have the closest races in a section that the reader can close.
It is open while the votes are counted, and closed after the count.
It holds the closest races that are not called, or the closest results once each race is called.
The page of the House in a state has the section for its races that are not called.
After the count, it has the section only if it lists more races than the section holds.

An office with one race in a state shows its result over the county map, and no card.
It shows each candidate who takes a seat and the next one, and a closed section has the others.
The page of a race for the whole country does the same.
A race card shows the same candidates, so a race for two seats shows who missed the second seat.

A map shows the winner of each region.
A race that is not called shows a soft tone of the color of the leader.
A county shows the soft tone until its vote is fully in, or until its race is fully in and called.
A House delegation of two parties shows the stripes of both.

A state with no race ignores a click.
When the keyboard cursor reaches that state, the map announces its name and which race it lacks.
A race with no votes still opens in the Drawer.

Each national page has a bar under the header, with no fill and the line of the header.
The bar stays in place on an office switch, and its search follows the view.

On an office, its search lists the regions on the national map with a race for the office.
A selection opens the same Drawer as a click on the region.
On the overview, its search lists each candidate with the race.
A selection opens the race in the Drawer, or the page of the office for a race of the whole country.
The page of a state has no bar.

On a wide screen, the code of each state draws on the national map, such as its postal code in the US.
An electorate has a name and no code, so the map of New Zealand draws none (`codes`).
A state too small for its code has the code beside it with a line, and a click on that code opens the state.
The Distrito Federal has no open ground near it, so its code is on Goiás.
On a phone, the codes do not all fit, so the map draws none.
A national map is at most 640 px tall, and the county map on the page of a state 560 px.
Brazil is as tall as it is wide, and its codes need 625 px.
A county map draws no names: the tooltip and the search give the name of a county.
The tooltip of a region gives its two leaders with their shares, and the percent reporting.
For a House delegation, it gives the seats of each party.

The reader can zoom and pan each map with gestures and keys.
A map has no zoom buttons.
Two fingers pinch and pan on a touch screen.
On a zoomed map, one finger pans the map.
At the fit, one finger scrolls the page, so a tap still picks a region.
With a mouse, shift and the wheel zoom, and a drag pans.
The keys `+`, `-`, and `0` zoom the map that has focus.

An election has no `loading.tsx`.
Its layout renders the header, so the header stays while a page changes.
