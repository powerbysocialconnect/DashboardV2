# Place data credits

`cities.json` is built from the GeoNames "cities5000" dump (cities with more than 5,000 people)
and `admin1CodesASCII.txt`, trimmed to name, area, population and an ASCII spelling.

Source: GeoNames, https://www.geonames.org, licensed under Creative Commons Attribution 4.0
(https://creativecommons.org/licenses/by/4.0/). Data downloaded 2026-12-20.

Rebuild with `node scripts/gen-places.mjs <folder with the two GeoNames files>`.
The file is only read by the server route `GET /api/stalls/places`; it is never sent to the browser.
