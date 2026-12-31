"""Map Diarium entries into the Journal domain."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path

from app.modules.imports.interfaces import (
    DiariumEntryReader,
    JournalEntryGateway,
    MediaAttachmentGateway,
)
from app.modules.imports.models import DiariumEntry, EntryImportSummary, MediaImportSummary
from app.modules.journal.schemas import EntryLocationSchema, JournalEntryCreate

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
