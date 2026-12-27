# Manual Journal city selection and cached photo previews

## Context

Entries without embedded photo GPS need a city that can be selected during editing. Web map markers and calendar tiles previously downloaded originals to display small images. Both clients share Journal location contracts and authenticated media delivery.

## Decision

Provide an owner-authenticated `GET /api/journal/cities?q=...` endpoint backed by a Journal-owned Nominatim adapter. The pure search service consumes a focused protocol. The adapter performs HTTP and cache I/O, serializes outbound requests across threads, spaces them by at least 1.1 seconds, and caches results for 24 hours in a Journal-owned SQLite table. Requests identify Smruthi, use five-second timeouts, and make at most two attempts with the same rate limit. Provider 4xx responses are not retried. The provider URL is deployment configuration and can be switched through `geocoding_url` or `SMRUTHI_GEOCODING_URL`.

Both clients search only on an explicit user action. Search results include the city, region, and coordinates. Selecting a result changes the draft, and Save Changes persists it through the existing update API. Clear location saves null. Typing without selecting preserves the current location. Search has no autocomplete. Results show OSM attribution. See the [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/).

Provide `GET /api/media/{attachment_id}/thumbnail?size=128` with supported sizes 128 and 256. Media generates JPEGs at quality 65, applies EXIF orientation, strips metadata from previews, caches them on disk, and removes cached previews when the attachment is deleted. Original files are unchanged. Atomic replacement handles concurrent first requests. The endpoint uses existing owner authentication. Web map icons request 128 pixels, web calendar tiles request 256, and Android shared previews request 256. Map popup galleries use the same small previews and link to entry detail.

## Trade-offs

Pros include shared search behavior, lower preview bandwidth, existing location contracts, and no new external library. Cons include an online dependency for new city searches and extra disk cache use. Search text is sent to the configured provider. Public Nominatim has no availability guarantee and prohibits autocomplete and bulk search. Run one API worker/instance against the public provider because the request gate is process-local. This matches the current single-owner deployment.

City selection stores a city's center rather than a precise address. Later geotagged uploads or a manual photo backfill can override that Journal location. Saving a named city adds its normalized city tag, while existing tags remain under user control. Android can save selected coordinates through its existing offline queue, but searching requires connectivity.

The recommendation is this direct, cached adapter for current use, with manual cross-client acceptance recorded in the roadmap. Web and Android maps now use OSM tiles and the shared preview contract for entry thumbnails and galleries. Android gesture acceptance remains pending. Photo formats follow the installed Pillow codecs, and unsupported or corrupt images retain the existing preview-unavailable behavior.
