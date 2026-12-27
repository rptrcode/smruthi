# Photo GPS as the Journal location source

## Context

Gallery photos may contain EXIF GPS metadata while the Journal location reflects where the note was entered. The user requested the photo's location and recovery of existing uploads.

## Decision

Media reads embedded GPS with Pillow without rewriting the original file. A focused photo-location service calls a Journal-owned public interface through an injected protocol. Journal updates only the location of active entries. Upload retry reapplies the stored attachment, preserving retry deduplication. No broker or schema change is required.

Each new geotagged upload overrides the Journal location. The host backfill chooses the newest geotagged photo for each entry, with attachment ID breaking timestamp ties. Repeated backfills with unchanged inputs are idempotent. Missing files, missing GPS, and invalid coordinates are logged or skipped. Trashed entries are skipped. Dates, times, and existing tags are preserved.

Desktop and Android maps group by entry coordinates and use authenticated photo previews for thumbnail markers and entry galleries. All attached photos are presented at the Journal location. Photos do not yet have individually persisted coordinates. Android refreshes Journal after uploads and offline queue completion.

Android requests media-location permission before gallery selection and requests original bytes for MediaStore URIs when granted. Denial permits a normal photo upload with an inline notice that GPS may be unavailable. Other providers supply whatever metadata their stream exposes. This follows [Android's media-location guidance](https://developer.android.com/training/data-storage/shared/media#media-location-permission).

## Trade-offs

Pros include consistent server behavior for both clients, preserved originals, and a single Journal owner for updates. Cons include one location per entry even when its photos span several places. Coordinate labels are used without reverse geocoding, so existing city tags can describe an earlier location and are left untouched to preserve user tags.

Pillow adds an image-metadata dependency. Supported installed codecs determine file support, including JPEG and TIFF EXIF. HEIC is not enabled by this change. A gallery or cloud service may store location separately, and GPS removed before upload cannot be recovered from the saved image. Android camera recompression currently removes metadata, while gallery uploads preserve the provided bytes.

The recommendation is this direct module contract for the current single-owner app. Per-photo coordinate persistence remains Phase 5.8 work. Android OSM tiles and thumbnail markers are implemented, with on-device gesture and cross-client photo GPS acceptance still pending.
