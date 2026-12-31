"""Map Diarium entries into the Journal domain."""

from __future__ import annotations

import logging
from decimal import Decimal, InvalidOperation
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path

from app.modules.imports.interfaces import (
    DiariumEntryReader,
    JournalEntryGateway,
    JournalTagGateway,
    MediaAttachmentGateway,
)
from app.modules.imports.models import (
    DiariumEntry,
    DiariumEntryTag,
    DiariumEvent,
    EventImportSummary,
    EntryImportSummary,
    MediaImportSummary,
    TagImportSummary,
)
from app.modules.journal import (
    EntryLocationSchema,
    JournalEntryCreate,
    JournalTag,
    JournalTagKind,
    JournalWeather,
)

logger = logging.getLogger(__name__)
_DOTNET_EPOCH = datetime(1, 1, 1, tzinfo=timezone.utc)


class _ParagraphTextParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._paragraphs: list[str] = []
        self._current: list[str] = []
        self._inside_paragraph = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() == "p":
            self._finish_paragraph()
            self._inside_paragraph = True
        elif tag.lower() == "br":
            self._current.append("\n")

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "p":
            self._finish_paragraph()
            self._inside_paragraph = False

    def handle_data(self, data: str) -> None:
        self._current.append(data)

    def plain_text(self) -> str:
        self._finish_paragraph()
        return "\n\n".join(paragraph for paragraph in self._paragraphs if paragraph)

    def _finish_paragraph(self) -> None:
        paragraph = "".join(self._current).strip()
        if paragraph:
            self._paragraphs.append(paragraph)
        self._current.clear()


def _plain_text(value: str) -> str:
    parser = _ParagraphTextParser()
    parser.feed(value)
    parser.close()
    return parser.plain_text()


def _entry_timestamp(source_id: int) -> datetime:
    if source_id <= 0:
        raise ValueError(f"Diarium entry ID is not a valid .NET DateTime tick value: {source_id}")
    try:
        return _DOTNET_EPOCH + timedelta(microseconds=source_id // 10)
    except OverflowError as exc:
        raise ValueError(f"Diarium entry ID is outside the supported timestamp range: {source_id}") from exc


def _to_journal_payload(source: DiariumEntry) -> JournalEntryCreate:
    timestamp = _entry_timestamp(source.source_id)
    body = _plain_text(source.text_html)
    title = source.heading.strip()
    location = None
    if source.latitude != 0 or source.longitude != 0:
        location = EntryLocationSchema(
            place_name=f"{source.latitude:.6f}, {source.longitude:.6f}",
            region="",
            latitude=source.latitude,
            longitude=source.longitude,
        )
    if not title and not body:
        title = f"Journal entry — {timestamp.date().isoformat()}"
        if location is not None:
            title += f" · {source.latitude:.6f}, {source.longitude:.6f}"
    return JournalEntryCreate(
        id=f"diarium-{source.source_id}",
        journal_id="daily",
        title=title,
        body=body,
        entry_date=timestamp.date().isoformat(),
        time_label=timestamp.strftime("%H:%M:%S"),
        entry_at_utc=timestamp.isoformat(timespec="microseconds").replace("+00:00", "Z"),
        location=location,
    )


class DiariumImportService:
    """Import only the Diarium Entries table into the existing Journal feature."""

    def __init__(self, reader: DiariumEntryReader, journal: JournalEntryGateway) -> None:
        self._reader = reader
        self._journal = journal

    def import_entries(
        self, *, source_path: Path, database_path: Path, apply: bool = False
    ) -> EntryImportSummary:
        entries = self._reader.read_entries(source_path)
        planned: list[tuple[str, JournalEntryCreate]] = []
        existing_count = 0
        for source in entries:
            payload = _to_journal_payload(source)
            if self._journal.get_entry(database_path, payload.id or "") is not None:
                existing_count += 1
            else:
                planned.append((payload.id or "", payload))

        created_count = 0
        if apply:
            for entry_id, payload in planned:
                # Stable namespaced IDs make an interrupted import safe to resume.
                if self._journal.get_entry(database_path, entry_id) is not None:
                    existing_count += 1
                    continue
                self._journal.create_entry(database_path, payload)
                created_count += 1

        logger.info(
            "Diarium Entries import inspected %d rows, created %d, found %d already present, dry_run=%s",
            len(entries),
            created_count,
            existing_count,
            not apply,
        )
        return EntryImportSummary(
            source_count=len(entries),
            created_count=created_count,
            already_present_count=existing_count,
            dry_run=not apply,
        )


class DiariumMediaImportService:
    """Import Diarium photo blobs into Journal-owned media attachments."""

    def __init__(
        self,
        reader: DiariumEntryReader,
        journal: JournalEntryGateway,
        media: MediaAttachmentGateway,
    ) -> None:
        self._reader = reader
        self._journal = journal
        self._media = media

    def import_media(
        self,
        *,
        source_path: Path,
        database_path: Path,
        media_dir: Path,
        apply: bool = False,
    ) -> MediaImportSummary:
        source_count = created_count = already_present_count = skipped_count = 0
        for source in self._reader.iter_media(source_path):
            source_count += 1
            entry_id = f"diarium-{source.entry_source_id}"
            if self._journal.get_entry(database_path, entry_id) is None:
                skipped_count += 1
                continue
            if source.media_type != 0:
                raise ValueError(
                    f"Unsupported Diarium media type {source.media_type} "
                    f"for media '{source.source_id}'."
                )
            client_ref = f"import:diarium-media-{source.source_id}"
            existing = self._media.get_attachment_by_client_ref(database_path, client_ref)
            if existing:
                already_present_count += 1
                continue
            if not apply:
                continue

            self._media.import_attachment(
                database_path=database_path,
                media_dir=media_dir,
                source_ref=f"diarium-media-{source.source_id}",
                entity_id=entry_id,
                filename=source.filename,
                content_type="image/jpeg",
                data=source.data,
                display_order=source.display_order,
            )
            created_count += 1

        logger.info(
            "Diarium Media import inspected %d rows, created %d, found %d already present, "
            "skipped %d without Journal entries, dry_run=%s",
            source_count,
            created_count,
            already_present_count,
            skipped_count,
            not apply,
        )
        return MediaImportSummary(
            source_count=source_count,
            created_count=created_count,
            already_present_count=already_present_count,
            skipped_missing_entry_count=skipped_count,
            dry_run=not apply,
        )


class DiariumTagImportService:
    """Import Diarium tag definitions, entry relationships, and numeric tracker values."""

    def __init__(
        self,
        reader: DiariumEntryReader,
        journal: JournalEntryGateway,
        tags: JournalTagGateway,
    ) -> None:
        self._reader = reader
        self._journal = journal
        self._tags = tags

    def import_tags(
        self, *, source_path: Path, database_path: Path, apply: bool = False
    ) -> TagImportSummary:
        source_tags = self._reader.read_tags(source_path)
        existing_tags = self._tags.list_tags(database_path)
        existing_by_name = {tag.name.casefold(): tag for tag in existing_tags}
        mapped_tags: dict[int, JournalTag] = {}
        created_tag_count = already_present_tag_count = 0

        for source in source_tags:
            kind = _diarium_tag_kind(source.source_type)
            existing = existing_by_name.get(source.name.casefold())
            if existing is not None and existing.kind != kind:
                raise ValueError(
                    f"Journal tag '{source.name}' conflicts with its Diarium tag type."
                )
            if existing is None:
                created_tag_count += 1
                mapped_tags[source.source_id] = JournalTag(
                    id=f"diarium-tag-{source.source_id}",
                    name=source.name,
                    kind=kind,
                    color=source.color,
                )
            else:
                already_present_tag_count += 1
                mapped_tags[source.source_id] = JournalTag(
                    id=existing.id,
                    name=existing.name,
                    kind=existing.kind,
                    color=source.color or existing.color,
                )

        if apply:
            for source in source_tags:
                kind = _diarium_tag_kind(source.source_type)
                mapped_tags[source.source_id] = self._tags.upsert_tag_definition(
                    database_path,
                    tag_id=f"diarium-tag-{source.source_id}",
                    name=source.name,
                    kind=kind,
                    color=source.color,
                )

        grouped: dict[int, tuple[list[str], dict[str, str], list[DiariumEntryTag]]] = {}
        regular_relationship_count = tracker_value_count = 0
        for relation in self._reader.iter_entry_tags(source_path):
            mapped_tag = mapped_tags.get(relation.tag_source_id)
            if mapped_tag is None:
                raise ValueError(
                    f"Diarium EntryTags references unknown tag ID {relation.tag_source_id}."
                )
            tag_names, tracker_values, relations = grouped.setdefault(
                relation.entry_source_id, ([], {}, [])
            )
            relations.append(relation)
            if mapped_tag.kind == "tag":
                if relation.tracking_value is not None:
                    raise ValueError(
                        f"Regular Diarium tag '{mapped_tag.name}' has a tracking value."
                    )
                tag_names.append(mapped_tag.name)
                regular_relationship_count += 1
            elif relation.tracking_value is not None:
                try:
                    value = Decimal(relation.tracking_value)
                except InvalidOperation as exc:
                    raise ValueError(
                        f"Diarium tracker '{mapped_tag.name}' has a non-numeric value."
                    ) from exc
                if not value.is_finite():
                    raise ValueError(
                        f"Diarium tracker '{mapped_tag.name}' has a non-finite value."
                    )
                tracker_values[mapped_tag.id] = relation.tracking_value
                tracker_value_count += 1

        updated_entry_count = skipped_missing_entry_count = 0
        for source_entry_id, (tag_names, tracker_values, relations) in grouped.items():
            entry_id = f"diarium-{source_entry_id}"
            entry = self._journal.get_entry(database_path, entry_id)
            if entry is None or entry.trashed_at_ms is not None:
                skipped_missing_entry_count += len(relations)
                continue
            expected_tags = _merge_tag_names(entry.tags, tag_names)
            current_tracker_values = {item.tag_id: item.value for item in entry.tracker_values}
            expected_tracker_values = {**current_tracker_values, **tracker_values}
            has_changes = (
                expected_tags != entry.tags
                or expected_tracker_values != current_tracker_values
            )
            if not has_changes:
                continue
            updated_entry_count += 1
            if apply:
                self._tags.apply_imported_entry_tags(
                    database_path,
                    entry_id,
                    tag_names=tag_names,
                    tracker_values=tracker_values,
                )

        logger.info(
            "Diarium Tags import inspected %d definitions and %d relationships, "
            "created %d definitions, updated %d entries, skipped %d missing parents, dry_run=%s",
            len(source_tags),
            sum(len(relations) for _, _, relations in grouped.values()),
            created_tag_count,
            updated_entry_count if apply else 0,
            skipped_missing_entry_count,
            not apply,
        )
        return TagImportSummary(
            source_tag_count=len(source_tags),
            source_relationship_count=sum(
                len(relations) for _, _, relations in grouped.values()
            ),
            regular_relationship_count=regular_relationship_count,
            tracker_value_count=tracker_value_count,
            created_tag_count=created_tag_count,
            already_present_tag_count=already_present_tag_count,
            updated_entry_count=updated_entry_count,
            skipped_missing_entry_count=skipped_missing_entry_count,
            dry_run=not apply,
        )


class DiariumEventImportService:
    """Import Diarium weather snapshots into structured Journal entry metadata."""

    def __init__(self, reader: DiariumEntryReader, journal: JournalEntryGateway) -> None:
        self._reader = reader
        self._journal = journal

    def import_events(
        self, *, source_path: Path, database_path: Path, apply: bool = False
    ) -> EventImportSummary:
        source_count = skipped_missing_entry_count = skipped_empty_count = 0
        grouped: dict[int, list[DiariumEvent]] = {}
        for event in self._reader.iter_events(source_path):
            source_count += 1
            if event.event_type != 0:
                raise ValueError(f"Unsupported Diarium event type {event.event_type}.")
            if not event.content:
                skipped_empty_count += 1
                continue
            grouped.setdefault(event.entry_source_id, []).append(event)

        updated_entry_count = 0
        for source_entry_id, events in grouped.items():
            if len(events) > 1:
                raise ValueError(
                    f"Diarium Entry ID {source_entry_id} has multiple weather events, "
                    "which the current Journal weather model cannot represent."
                )
            entry_id = f"diarium-{source_entry_id}"
            entry = self._journal.get_entry(database_path, entry_id)
            if entry is None or entry.trashed_at_ms is not None:
                skipped_missing_entry_count += len(events)
                continue
            event = events[0]
            weather = JournalWeather(text=event.content, condition=event.tag)
            if entry.weather == weather:
                continue
            updated_entry_count += 1
            if apply:
                self._journal.apply_imported_weather(database_path, entry_id, weather)

        logger.info(
            "Diarium Events import inspected %d rows, updated %d entries, skipped %d missing parents, "
            "skipped %d empty events, dry_run=%s",
            source_count, updated_entry_count, skipped_missing_entry_count,
            skipped_empty_count, not apply,
        )
        return EventImportSummary(
            source_count=source_count,
            updated_entry_count=updated_entry_count,
            skipped_missing_entry_count=skipped_missing_entry_count,
            skipped_empty_count=skipped_empty_count,
            dry_run=not apply,
        )


def _diarium_tag_kind(source_type: int) -> JournalTagKind:
    if source_type == 0:
        return "tag"
    if source_type == 2:
        return "tracker"
    raise ValueError(f"Unsupported Diarium tag type {source_type}.")


def _merge_tag_names(current: list[str], incoming: list[str]) -> list[str]:
    merged = list(current)
    seen = {name.casefold() for name in current}
    for name in incoming:
        if name.casefold() not in seen:
            seen.add(name.casefold())
            merged.append(name)
    return merged
