"""Business logic for journal operations."""

from __future__ import annotations

import re
import math
import uuid
from dataclasses import replace
from decimal import Decimal, InvalidOperation
from datetime import datetime, timezone

from app.core.exceptions import ConflictError, NotFoundError
from app.modules.journal.interfaces import JournalRepositoryProtocol
from app.modules.journal.models import (
    EntryLocation,
    EntryStatus,
    JournalBook,
    JournalEntry,
    JournalTag,
    JournalTagKind,
    JournalTrackerValue,
    JournalWeather,
    MediaAttachment,
)
from app.modules.journal.schemas import (
    JournalEntryCreate,
    JournalEntryUpdate,
    JournalTagCreate,
    JournalTagUpdate,
    JournalTrackerValueIn,
)


class JournalService:
    """Manage journal entries and their lifecycle."""

    def __init__(self, repository: JournalRepositoryProtocol) -> None:
        self._repo = repository

    def list_books(self) -> list[JournalBook]:
        return self._repo.list_books()

    def list_tags(self) -> list[JournalTag]:
        return self._repo.list_tags()

    def create_tag(self, payload: JournalTagCreate) -> JournalTag:
        name = payload.name.strip()
        if not name:
            raise ConflictError("Tag name cannot be empty.")
        if payload.kind == "tracker" and payload.color:
            raise ConflictError("Numeric trackers cannot have tag colors.")
        if self._repo.get_tag_by_name(name) is not None:
            raise ConflictError(f"Tag '{name}' already exists.")
        return self._repo.create_tag(
            JournalTag(
                id=f"tag-{uuid.uuid4().hex[:16]}",
                name=name,
                kind=payload.kind,
                color=payload.color.upper() if payload.color else None,
            )
        )

    def update_tag(self, tag_id: str, payload: JournalTagUpdate) -> JournalTag:
        existing = self._repo.get_tag(tag_id)
        if existing is None:
            raise NotFoundError(f"Journal tag '{tag_id}' not found.")
        name = payload.name.strip() if payload.name is not None else existing.name
        if not name:
            raise ConflictError("Tag name cannot be empty.")
        matching = self._repo.get_tag_by_name(name)
        if matching is not None and matching.id != tag_id:
            raise ConflictError(f"Tag '{name}' already exists.")
        if existing.kind == "tracker" and "color" in payload.model_fields_set and payload.color:
            raise ConflictError("Numeric trackers cannot have tag colors.")
        color = (
            payload.color.upper() if payload.color else None
        ) if "color" in payload.model_fields_set else existing.color
        updated = self._repo.update_tag(
            JournalTag(id=tag_id, name=name, kind=existing.kind, color=color)
        )
        if updated is None:
            raise NotFoundError(f"Journal tag '{tag_id}' not found.")
        return updated

    def delete_tag(self, tag_id: str) -> None:
        if not self._repo.delete_tag(tag_id):
            raise NotFoundError(f"Journal tag '{tag_id}' not found.")

    def upsert_imported_tag(
        self, *, tag_id: str, name: str, kind: JournalTagKind, color: str | None
    ) -> JournalTag:
        cleaned_name = name.strip()
        if not cleaned_name:
            raise ConflictError("Imported tag name cannot be empty.")
        existing_by_id = self._repo.get_tag(tag_id)
        if existing_by_id is not None:
            return existing_by_id
        existing = self._repo.get_tag_by_name(cleaned_name)
        if existing is not None and existing.kind != kind:
            raise ConflictError(
                f"Journal tag '{cleaned_name}' already exists as a different type."
            )
        try:
            return self._repo.upsert_tag(
                JournalTag(
                    id=tag_id,
                    name=cleaned_name,
                    kind=kind,
                    color=color.upper() if color else None,
                )
            )
        except ValueError as exc:
            raise ConflictError(str(exc)) from exc

    def apply_imported_entry_tags(
        self,
        entry_id: str,
        *,
        tag_names: list[str],
        tracker_values: dict[str, str],
    ) -> JournalEntry | None:
        """Merge imported tag values without replacing existing Journal metadata."""
        entry = self._repo.get_entry(entry_id)
        if entry is None or entry.trashed_at_ms is not None:
            return None
        self._ensure_tag_definitions(tag_names)
        names = _dedupe_names([*entry.tags, *tag_names])
        trackers_by_id = {item.tag_id: item for item in entry.tracker_values}
        for tag_id, raw_value in tracker_values.items():
            tag = self._repo.get_tag(tag_id)
            if tag is None or tag.kind != "tracker":
                raise ConflictError(f"Tracker definition '{tag_id}' not found.")
            value = _clean_numeric_tracker_value(raw_value)
            trackers_by_id[tag_id] = JournalTrackerValue(tag.id, tag.name, value)
        updated = self._repo.update_entry(
            replace(entry, tags=names, tracker_values=list(trackers_by_id.values()))
        )
        return updated

    def apply_photo_location(self, entry_id: str, latitude: float, longitude: float) -> bool:
        """Set an active entry's location from photo GPS without altering its date/time."""
        if not math.isfinite(latitude) or not math.isfinite(longitude) or abs(latitude) > 90 or abs(longitude) > 180:
            raise ConflictError("Invalid photo coordinates")
        entry = self._repo.get_entry(entry_id)
        if entry is None or entry.trashed_at_ms is not None:
            return False
        if entry.location and (entry.location.latitude, entry.location.longitude) == (latitude, longitude):
            return False
        location = EntryLocation(f"{latitude:.6f}, {longitude:.6f}", "", latitude, longitude)
        if self._repo.update_entry(replace(entry, location=location)) is None:
            raise NotFoundError(f"Journal entry '{entry_id}' not found")
        return True

    def list_entries(
        self,
        *,
        book_id: str | None = None,
        query: str | None = None,
        media_type: str | None = None,
        status: EntryStatus = "active",
    ) -> list[JournalEntry]:
        return self._repo.list_entries(book_id=book_id, query=query, media_type=media_type, status=status)

    def get_entry(self, entry_id: str) -> JournalEntry:
        entry = self._repo.get_entry(entry_id)
        if entry is None or entry.trashed_at_ms is not None:
            raise NotFoundError(f"Journal entry '{entry_id}' not found")
        return entry

    def create_entry(self, payload: JournalEntryCreate) -> JournalEntry:
        if payload.id:
            existing = self._repo.get_entry(payload.id)
            if existing is not None:
                return existing

        title = payload.title.strip()
        body = payload.body.strip()
        if not title and not body:
            raise ConflictError("Either title or body must be non-empty")

        book_id = payload.journal_id if payload.journal_id != "all" else "daily"
        if not self._repo.book_exists(book_id):
            raise NotFoundError(f"Journal book '{book_id}' not found")

        tags = _dedupe_names([t.strip() for t in payload.tags if t.strip()])
        tracker_values = self._validate_tracker_values(payload.tracker_values)
        self._ensure_tag_definitions(tags)
        location = (
            EntryLocation(
                place_name=payload.location.place_name.strip(),
                region=payload.location.region.strip(),
                latitude=payload.location.latitude,
                longitude=payload.location.longitude,
            )
            if payload.location
            else None
        )
        if location is not None:
            tags = _with_city_tag(tags, location.place_name)
            self._ensure_tag_definitions(tags)
        media = [
            MediaAttachment(
                id="",
                type=m.type,
                caption=m.caption.strip(),
                artwork=m.artwork,
                duration_or_size=m.duration_or_size,
            )
            for m in payload.media
        ]
        canonical_timestamp = payload.entry_at_utc
        if canonical_timestamp:
            canonical_dt = datetime.fromisoformat(canonical_timestamp.replace("Z", "+00:00")).astimezone(timezone.utc)
            entry_date = canonical_dt.date().isoformat()
            time_label = canonical_dt.strftime("%H:%M:%S")
        else:
            entry_date = payload.entry_date
            time_label = payload.time_label.strip() or "12:00 PM IST"
        entry = JournalEntry(
            id=payload.id or "",
            journal_id=book_id,
            title=title or body[:48],
            body=body,
            entry_date=entry_date,
            time_label=time_label,
            entry_at_utc=canonical_timestamp,
            tags=tags,
            tracker_values=tracker_values,
            media=media,
            location=location,
            weather=(
                JournalWeather(text=payload.weather.text, condition=payload.weather.condition)
                if payload.weather else None
            ),
        )
        return self._repo.create_entry(entry)

    def update_entry(self, entry_id: str, payload: JournalEntryUpdate) -> JournalEntry:
        existing = self.get_entry(entry_id)

        fields_set = payload.model_fields_set

        if "journal_id" in fields_set and payload.journal_id is not None:
            book_id = payload.journal_id if payload.journal_id != "all" else "daily"
            if not self._repo.book_exists(book_id):
                raise NotFoundError(f"Journal book '{book_id}' not found")
        else:
            book_id = existing.journal_id

        raw_title = payload.title.strip() if "title" in fields_set and payload.title is not None else existing.title
        raw_body = payload.body.strip() if "body" in fields_set and payload.body is not None else existing.body
        if not raw_title and not raw_body:
            raise ConflictError("Either title or body must be non-empty")

        entry_at_utc = (
            payload.entry_at_utc
            if "entry_at_utc" in fields_set
            else existing.entry_at_utc
        )
        if entry_at_utc:
            canonical_dt = datetime.fromisoformat(entry_at_utc.replace("Z", "+00:00")).astimezone(timezone.utc)
            entry_date = canonical_dt.date().isoformat()
            time_label = canonical_dt.strftime("%H:%M:%S")
        else:
            entry_date = (
                payload.entry_date
                if "entry_date" in fields_set and payload.entry_date is not None
                else existing.entry_date
            )
            time_label = (
                payload.time_label.strip() or existing.time_label
                if "time_label" in fields_set and payload.time_label is not None
                else existing.time_label
            )
        tags = (
            _dedupe_names([t.strip() for t in payload.tags if t.strip()])
            if "tags" in fields_set and payload.tags is not None
            else existing.tags
        )
        self._ensure_tag_definitions(tags)
        tracker_values = (
            self._validate_tracker_values(payload.tracker_values)
            if "tracker_values" in fields_set and payload.tracker_values is not None
            else existing.tracker_values
        )
        if "location" in fields_set:
            location = (
                EntryLocation(
                    place_name=payload.location.place_name.strip(),
                    region=payload.location.region.strip(),
                    latitude=payload.location.latitude,
                    longitude=payload.location.longitude,
                )
                if payload.location is not None
                else None
            )
        else:
            location = existing.location

        if "weather" in fields_set:
            weather = (
                JournalWeather(text=payload.weather.text.strip(), condition=payload.weather.condition)
                if payload.weather is not None else None
            )
        else:
            weather = existing.weather

        if "location" in fields_set and location is not None:
            tags = _with_city_tag(tags, location.place_name)
        self._ensure_tag_definitions(tags)

        updated = JournalEntry(
            id=existing.id,
            journal_id=book_id,
            title=raw_title or raw_body[:48],
            body=raw_body,
            entry_date=entry_date,
            time_label=time_label,
            entry_at_utc=entry_at_utc,
            tags=tags,
            tracker_values=tracker_values,
            media=existing.media,
            location=location,
            weather=weather,
        )
        saved = self._repo.update_entry(updated)
        if saved is None:
            raise NotFoundError(f"Journal entry '{entry_id}' not found")
        return saved

    def apply_imported_weather(self, entry_id: str, weather: JournalWeather) -> JournalEntry | None:
        """Set source-imported weather on an active entry without changing other fields."""
        entry = self._repo.get_entry(entry_id)
        if entry is None or entry.trashed_at_ms is not None:
            return None
        if entry.weather == weather:
            return entry
        return self._repo.update_entry(replace(entry, weather=weather))

    def _ensure_tag_definitions(self, names: list[str]) -> None:
        for name in names:
            existing = self._repo.get_tag_by_name(name)
            if existing is not None and existing.kind == "tracker":
                raise ConflictError(f"'{name}' is a tracker and cannot be used as a tag.")
            if existing is None:
                self._repo.create_tag(
                    JournalTag(
                        id=f"tag-{uuid.uuid4().hex[:16]}",
                        name=name,
                        kind="tag",
                    )
                )

    def _validate_tracker_values(
        self, values: list[JournalTrackerValueIn]
    ) -> list[JournalTrackerValue]:
        validated: list[JournalTrackerValue] = []
        seen: set[str] = set()
        for item in values:
            tag = self._repo.get_tag(item.tag_id)
            if tag is None or tag.kind != "tracker":
                raise NotFoundError(f"Tracker definition '{item.tag_id}' not found.")
            if tag.id in seen:
                raise ConflictError(f"Tracker '{tag.name}' was provided more than once.")
            seen.add(tag.id)
            validated.append(
                JournalTrackerValue(
                    tag_id=tag.id,
                    tag_name=tag.name,
                    value=_clean_numeric_tracker_value(item.value),
                )
            )
        return validated


def _dedupe_names(names: list[str]) -> list[str]:
    result: list[str] = []
    seen: set[str] = set()
    for raw_name in names:
        name = raw_name.strip()
        normalized = name.casefold()
        if name and normalized not in seen:
            seen.add(normalized)
            result.append(name)
    return result


def _clean_numeric_tracker_value(value: str) -> str:
    cleaned = value.strip()
    try:
        numeric_value = Decimal(cleaned)
    except InvalidOperation as exc:
        raise ConflictError("Tracker values must be numeric.") from exc
    if not numeric_value.is_finite():
        raise ConflictError("Tracker values must be finite numbers.")
    return cleaned

    def trash_entry(self, entry_id: str) -> None:
        """Move an entry to Trash while preserving its contents and links."""
        if not self._repo.trash_entry(entry_id):
            raise NotFoundError(f"Journal entry '{entry_id}' not found")

    def restore_entry(self, entry_id: str) -> None:
        """Return a trashed entry to the active journal."""
        if not self._repo.restore_entry(entry_id):
            raise NotFoundError(f"Journal entry '{entry_id}' not found")


def _with_city_tag(tags: list[str], place_name: str) -> list[str]:
    def normalize(value: str) -> str:
        return re.sub(r"[\s-]+", "-", value.strip().lstrip("#").lower()).strip("-")

    # A named place can include a neighborhood prefix. Coordinate-only labels
    # have no city to tag.
    city = normalize(place_name.rsplit(",", 1)[-1])
    if not any(character.isalpha() for character in city):
        return tags

    result: list[str] = []
    for tag in tags:
        if normalize(tag) != city:
            result.append(tag)
        elif city not in result:
            result.append(city)
    if city not in result:
        result.append(city)
    return result
