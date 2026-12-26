"""SQLite read-only cross-table queries for Universal Search."""

from __future__ import annotations

from pathlib import Path
from typing import Protocol

from app.core.database import connect
from app.modules.search.models import SearchHit


def _snippet(text: str, max_len: int = 120) -> str:
    clean = " ".join((text or "").split())
    if len(clean) <= max_len:
        return clean
    return clean[: max_len - 1].rstrip() + "…"


class SearchRepository(Protocol):
    def search_group(self, entity_type: str, query: str, limit: int) -> list[SearchHit]: ...


class SqliteSearchRepository:
    def __init__(self, path: Path) -> None:
        self._path = path

    def search_group(self, entity_type: str, query: str, limit: int) -> list[SearchHit]:
        like = f"%{query.lower()}%"
        with connect(self._path) as conn:
            if entity_type == "journal":
                rows = conn.execute(
                    """
                    SELECT id, title, body, entry_date, location_place
                    FROM journal_entries
                    WHERE LOWER(title) LIKE ?
                       OR LOWER(body) LIKE ?
                       OR LOWER(tags_json) LIKE ?
                       OR LOWER(COALESCE(location_place, '')) LIKE ?
                       OR LOWER(COALESCE(location_region, '')) LIKE ?
                    ORDER BY entry_date DESC, created_seq DESC
                    LIMIT ?
                    """,
                    (like, like, like, like, like, limit),
                ).fetchall()
                return [
                    SearchHit(
                        id=r["id"],
                        entity_type="journal",
                        title=r["title"] or "(Untitled entry)",
                        subtitle=r["location_place"] or "",
                        snippet=_snippet(r["body"]),
                        badge=r["entry_date"],
                    )
                    for r in rows
                ]

            if entity_type == "record":
                rows = conn.execute(
                    """
                    SELECT id, record_type, title, subtitle, status, location_or_storage, notes
                    FROM records
                    WHERE LOWER(title) LIKE ?
                       OR LOWER(subtitle) LIKE ?
                       OR LOWER(location_or_storage) LIKE ?
                       OR LOWER(notes) LIKE ?
                       OR LOWER(tags_json) LIKE ?
                       OR LOWER(attributes_json) LIKE ?
                    ORDER BY updated_at DESC
                    LIMIT ?
                    """,
                    (like, like, like, like, like, like, limit),
                ).fetchall()
                return [
                    SearchHit(
                        id=r["id"],
                        entity_type="record",
                        title=r["title"],
                        subtitle=r["subtitle"] or r["location_or_storage"] or "",
                        snippet=_snippet(r["notes"]),
                        badge=f"{r['record_type']} · {r['status']}",
                    )
                    for r in rows
                ]

            if entity_type == "book":
                rows = conn.execute(
                    """
                    SELECT id, title, author, status, shelf_location, lent_to, review
                    FROM books
                    WHERE LOWER(title) LIKE ?
                       OR LOWER(author) LIKE ?
                       OR LOWER(isbn) LIKE ?
                       OR LOWER(shelf_location) LIKE ?
                       OR LOWER(lent_to) LIKE ?
                       OR LOWER(review) LIKE ?
                       OR LOWER(tags_json) LIKE ?
                    ORDER BY updated_at DESC
                    LIMIT ?
                    """,
                    (like, like, like, like, like, like, like, limit),
                ).fetchall()
                return [
                    SearchHit(
                        id=r["id"],
                        entity_type="book",
                        title=r["title"],
                        subtitle=f"by {r['author']}" if r["author"] else (r["shelf_location"] or ""),
                        snippet=_snippet(r["review"] or (f"Lent to {r['lent_to']}" if r["lent_to"] else "")),
                        badge=r["status"],
                    )
                    for r in rows
                ]

            if entity_type == "book_note":
                rows = conn.execute(
                    """
                    SELECT bn.id, bn.book_id, bn.note_type, bn.page_number, bn.chapter, bn.content,
                           b.title AS book_title
                    FROM book_notes bn
                    JOIN books b ON b.id = bn.book_id
                    WHERE LOWER(bn.content) LIKE ?
                       OR LOWER(bn.chapter) LIKE ?
                       OR LOWER(b.title) LIKE ?
                    ORDER BY bn.created_at DESC
                    LIMIT ?
                    """,
                    (like, like, like, limit),
                ).fetchall()
                return [
                    SearchHit(
                        id=r["id"],
                        entity_type="book_note",
                        title=r["book_title"],
                        subtitle=(
                            f"p.{r['page_number']}" + (f" · {r['chapter']}" if r["chapter"] else "")
                            if r["page_number"] is not None
                            else r["chapter"]
                        ),
                        snippet=_snippet(r["content"]),
                        badge=r["note_type"],
                        parent_id=r["book_id"],
                    )
                    for r in rows
                ]

            if entity_type == "task":
                rows = conn.execute(
                    """
                    SELECT id, title, description, due_date, priority, is_completed
                    FROM tasks
                    WHERE LOWER(title) LIKE ?
                       OR LOWER(description) LIKE ?
                    ORDER BY is_completed ASC, priority ASC, updated_at DESC
                    LIMIT ?
                    """,
                    (like, like, limit),
                ).fetchall()
                return [
                    SearchHit(
                        id=r["id"],
                        entity_type="task",
                        title=r["title"],
                        subtitle=r["due_date"] or "Someday",
                        snippet=_snippet(r["description"]),
                        badge=f"{'Done · ' if r['is_completed'] else ''}P{r['priority']}",
                    )
                    for r in rows
                ]

            if entity_type == "habit":
                rows = conn.execute(
                    """
                    SELECT id, name, color
                    FROM habits
                    WHERE is_archived = 0
                      AND LOWER(name) LIKE ?
                    ORDER BY sort_order ASC, created_at ASC
                    LIMIT ?
                    """,
                    (like, limit),
                ).fetchall()
                return [
                    SearchHit(
                        id=r["id"],
                        entity_type="habit",
                        title=r["name"],
                        subtitle="Daily habit",
                        snippet="",
                        badge="habit",
                    )
                    for r in rows
                ]

        return []
