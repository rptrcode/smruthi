# Web Journal map with Leaflet and OpenStreetMap

## Context

Journal entries already share saved coordinates through FastAPI. Desktop needs an interactive geographic view for these entries. The user selected OpenStreetMap.

## Decision

Use Leaflet 1.9.4 as an ES module loaded on demand from unpkg, with its pinned stylesheet in the web shell. The Journal map controller owns library loading, coordinate validation, grouping, and map lifecycle. The map view owns DOM rendering. Existing Journal APIs supply entries, with no new backend contract.

Use standard HTTPS OpenStreetMap raster tiles with visible contributor attribution. Browser caching and normal browser request headers apply. Fetch tiles only for interactive viewing, without prefetch or offline downloads. See the [tile policy](https://operations.osmfoundation.org/policies/tiles/).

## Trade-offs

Pros include a small integration, existing browser controls, and no API key. Cons include CDN availability and reliance on the public tile service, which has no availability guarantee. Viewed map areas and the user's IP are disclosed to the tile provider. Entry titles and bodies remain local to the browser popup. Changing tile providers currently requires a code change.

This is the recommended initial implementation for the personal app. Android's existing map and photo geotagging remain separate Phase 5.8 work. Web markers use entry coordinates, not inferred photo GPS coordinates.
