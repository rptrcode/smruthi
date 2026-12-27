# Journal maps with Leaflet and OpenStreetMap

## Context

Journal entries already share saved coordinates through FastAPI. Desktop and Android need interactive geographic views for these entries. The user selected OpenStreetMap.

## Decision

Use Leaflet 1.9.4 as an ES module loaded on demand from unpkg, with its pinned stylesheet in the web shell. The Journal map controller owns library loading, coordinate validation, grouping, and map lifecycle. The map view owns DOM rendering. Existing Journal APIs supply entries, with no new backend contract.

Use standard HTTPS OpenStreetMap raster tiles with visible contributor attribution on both clients. Web uses Leaflet. Android loads visible tiles into its Compose map, uses density-scaled projection coordinates, follows the pinch centroid with continuous zoom, and keeps nearby cached zoom levels scaled beneath requested tiles while they load. Android requests are debounced and tile cache is retained across Fit all and Retry. Fetch tiles only for interactive viewing, without prefetch or offline downloads. See the [tile policy](https://operations.osmfoundation.org/policies/tiles/).

## Trade-offs

Pros include one public tile source across clients, no API key, and direct use of saved Journal coordinates. Web keeps entry titles and bodies local to browser popups. Cons include CDN availability on web and reliance on the public tile service, which has no availability guarantee. Viewed map areas and the user's IP are disclosed to the tile provider. Changing tile providers currently requires a code change. Web and Android markers use entry coordinates, not separately persisted photo coordinates. Manual gesture and cross-client photo-location acceptance remain in Phase 5.8.
