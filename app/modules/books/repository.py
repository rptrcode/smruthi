"""SQLite persistence for Book & Reading Tracker."""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Protocol

from app.core.database import connect
from app.modules.books.models import Book, BookNote, BooksSummary

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS books (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    author TEXT NOT NULL DEFAULT '',
    isbn TEXT NOT NULL DEFAULT '',
    format TEXT NOT NULL DEFAULT 'physical'
        CHECK (format IN ('physical', 'ebook', 'audiobook')),
    language TEXT NOT NULL DEFAULT 'English',
    status TEXT NOT NULL DEFAULT 'to_read'
        CHECK (status IN ('wishlist', 'to_read', 'reading', 'finished', 'paused', 'dnf')),
    total_pages INTEGER CHECK (total_pages IS NULL OR total_pages >= 1),
    current_page INTEGER NOT NULL DEFAULT 0 CHECK (current_page >= 0),
    rating INTEGER CHECK (rating IS NULL OR (rating BETWEEN 1 AND 5)),
    started_on TEXT,
    finished_on TEXT,
    lent_to TEXT NOT NULL DEFAULT '',
    lent_on TEXT,
    shelf_location TEXT NOT NULL DEFAULT '',
    tags_json TEXT NOT NULL DEFAULT '[]',
    review TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_books_status ON books(status);
CREATE INDEX IF NOT EXISTS idx_books_finished ON books(finished_on);

CREATE TABLE IF NOT EXISTS book_notes (
    id TEXT PRIMARY KEY,
    book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    note_type TEXT NOT NULL DEFAULT 'quote'
        CHECK (note_type IN ('quote', 'note', 'summary')),
    page_number INTEGER CHECK (page_number IS NULL OR page_number >= 0),
    chapter TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_book_notes_book ON book_notes(book_id, created_at DESC);
"""


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def initialize_schema(path: Path) -> None:
    """Create books and book_notes tables and indexes if they do not exist."""
    with connect(path) as conn:
        conn.executescript(SCHEMA_SQL)


class BooksRepository(Protocol):
    def list_books(
        self,
        *,
        status: str | None = None,
        book_format: str | None = None,
        query: str | None = None,
        lent_only: bool = False,
    ) -> list[Book]: ...

    def get_summary(self, *, today: date | None = None) -> BooksSummary: ...
    def get_book(self, book_id: str) -> Book | None: ...
    def create_book(self, book: Book) -> Book: ...
    def update_book(self, book: Book) -> Book | None: ...
    def delete_book(self, book_id: str) -> bool: ...
    def add_note(self, note: BookNote) -> BookNote: ...
    def delete_note(self, book_id: str, note_id: str) -> bool: ...


class SqliteBooksRepository:
    def __init__(self, path: Path) -> None:
        self._path = path

    def list_books(
        self,
        *,
        status: str | None = None,
        book_format: str | None = None,
        query: str | None = None,
        lent_only: bool = False,
    ) -> list[Book]:
        clauses: list[str] = []
        params: list[object] = []

        if status:
            clauses.append("status = ?")
            params.append(status)
        if book_format:
            clauses.append("format = ?")
            params.append(book_format)
        if lent_only:
            clauses.append("TRIM(lent_to) != ''")
        if query and query.strip():
            like = f"%{query.strip().lower()}%"
            clauses.append(
                "(LOWER(title) LIKE ? OR LOWER(author) LIKE ? OR LOWER(isbn) LIKE ? "
                "OR LOWER(shelf_location) LIKE ? OR LOWER(lent_to) LIKE ? "
                "OR LOWER(review) LIKE ? OR LOWER(tags_json) LIKE ?)"
            )
            params.extend([like] * 7)

        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        sql = f"""
            SELECT * FROM books
            {where_sql}
            ORDER BY
                CASE status
                    WHEN 'reading' THEN 0
                    WHEN 'to_read' THEN 1
                    WHEN 'paused' THEN 2
                    WHEN 'wishlist' THEN 3
                    WHEN 'finished' THEN 4
                    ELSE 5
                END ASC,
                updated_at DESC
        """
        with connect(self._path) as conn:
            rows = conn.execute(sql, params).fetchall()
            notes_by_book = self._load_notes_map(conn, [r["id"] for r in rows])
        return [self._row_to_book(r, notes_by_book.get(r["id"], [])) for r in rows]

    def get_summary(self, *, today: date | None = None) -> BooksSummary:
        ref_today = today or date.today()
        year_prefix = f"{ref_today.year:04d}-"
        with connect(self._path) as conn:
            status_rows = conn.execute(
                "SELECT status, COUNT(*) AS cnt FROM books GROUP BY status"
            ).fetchall()
            by_status = {r["status"]: int(r["cnt"]) for r in status_rows}
            total = sum(by_status.values())
            reading_now = by_status.get("reading", 0)

            finished_this_year = int(
                conn.execute(
                    "SELECT COUNT(*) FROM books WHERE status = 'finished' AND finished_on LIKE ?",
                    (f"{year_prefix}%",),
                ).fetchone()[0]
            )
            pages_read = int(
                conn.execute(
                    """
                    SELECT COALESCE(SUM(
                        CASE
                            WHEN status = 'finished' AND total_pages IS NOT NULL THEN total_pages
                            ELSE current_page
                        END
                    ), 0)
                    FROM books
                    """
                ).fetchone()[0]
            )
            lent_out = int(
                conn.execute("SELECT COUNT(*) FROM books WHERE TRIM(lent_to) != ''").fetchone()[0]
            )
        return BooksSummary(
            total=total,
            reading_now=reading_now,
            finished_this_year=finished_this_year,
            pages_read=pages_read,
            lent_out=lent_out,
            by_status=by_status,
        )

    def get_book(self, book_id: str) -> Book | None:
        with connect(self._path) as conn:
            row = conn.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
            if row is None:
                return None
            note_rows = conn.execute(
                "SELECT * FROM book_notes WHERE book_id = ? ORDER BY created_at DESC",
                (book_id,),
            ).fetchall()
        return self._row_to_book(row, [self._row_to_note(n) for n in note_rows])

    def create_book(self, book: Book) -> Book:
        now = _utc_now_iso()
        book_id = book.id or str(uuid.uuid4())
        with connect(self._path) as conn:
            conn.execute(
                """
                INSERT INTO books (
                    id, title, author, isbn, format, language, status,
                    total_pages, current_page, rating, started_on, finished_on,
                    lent_to, lent_on, shelf_location, tags_json, review,
                    created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    book_id,
                    book.title,
                    book.author,
                    book.isbn,
                    book.format,
                    book.language,
                    book.status,
                    book.total_pages,
                    book.current_page,
                    book.rating,
                    book.started_on,
                    book.finished_on,
                    book.lent_to,
                    book.lent_on,
                    book.shelf_location,
                    json.dumps(book.tags),
                    book.review,
                    now,
                    now,
                ),
            )
            row = conn.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
        return self._row_to_book(row, [])

    def update_book(self, book: Book) -> Book | None:
        now = _utc_now_iso()
        with connect(self._path) as conn:
            cur = conn.execute(
                """
                UPDATE books
                SET title = ?,
                    author = ?,
                    isbn = ?,
                    format = ?,
                    language = ?,
                    status = ?,
                    total_pages = ?,
                    current_page = ?,
                    rating = ?,
                    started_on = ?,
                    finished_on = ?,
                    lent_to = ?,
                    lent_on = ?,
                    shelf_location = ?,
                    tags_json = ?,
                    review = ?,
                    updated_at = ?
                WHERE id = ?
                """,
                (
                    book.title,
                    book.author,
                    book.isbn,
                    book.format,
                    book.language,
                    book.status,
                    book.total_pages,
                    book.current_page,
                    book.rating,
                    book.started_on,
                    book.finished_on,
                    book.lent_to,
                    book.lent_on,
                    book.shelf_location,
                    json.dumps(book.tags),
                    book.review,
                    now,
                    book.id,
                ),
            )
            if cur.rowcount == 0:
                return None
            row = conn.execute("SELECT * FROM books WHERE id = ?", (book.id,)).fetchone()
            note_rows = conn.execute(
                "SELECT * FROM book_notes WHERE book_id = ? ORDER BY created_at DESC",
                (book.id,),
            ).fetchall()
        return self._row_to_book(row, [self._row_to_note(n) for n in note_rows])

    def delete_book(self, book_id: str) -> bool:
        with connect(self._path) as conn:
            cur = conn.execute("DELETE FROM books WHERE id = ?", (book_id,))
        return cur.rowcount > 0

    def add_note(self, note: BookNote) -> BookNote:
        now = _utc_now_iso()
        note_id = note.id or str(uuid.uuid4())
        with connect(self._path) as conn:
            conn.execute(
                """
                INSERT INTO book_notes (id, book_id, note_type, page_number, chapter, content, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    note_id,
                    note.book_id,
                    note.note_type,
                    note.page_number,
                    note.chapter,
                    note.content,
                    now,
                ),
            )
            conn.execute("UPDATE books SET updated_at = ? WHERE id = ?", (now, note.book_id))
            row = conn.execute("SELECT * FROM book_notes WHERE id = ?", (note_id,)).fetchone()
        return self._row_to_note(row)

    def delete_note(self, book_id: str, note_id: str) -> bool:
        with connect(self._path) as conn:
            cur = conn.execute(
                "DELETE FROM book_notes WHERE id = ? AND book_id = ?",
                (note_id, book_id),
            )
        return cur.rowcount > 0

    @staticmethod
    def _load_notes_map(conn: sqlite3.Connection, book_ids: list[str]) -> dict[str, list[BookNote]]:
        if not book_ids:
            return {}
        placeholders = ",".join("?" for _ in book_ids)
        rows = conn.execute(
            f"SELECT * FROM book_notes WHERE book_id IN ({placeholders}) ORDER BY created_at DESC",
            book_ids,
        ).fetchall()
        result: dict[str, list[BookNote]] = {}
        for row in rows:
            note = SqliteBooksRepository._row_to_note(row)
            result.setdefault(note.book_id, []).append(note)
        return result

    @staticmethod
    def _row_to_note(row: sqlite3.Row) -> BookNote:
        return BookNote(
            id=row["id"],
            book_id=row["book_id"],
            note_type=row["note_type"],
            page_number=row["page_number"],
            chapter=row["chapter"],
            content=row["content"],
            created_at=row["created_at"],
        )

    @staticmethod
    def _row_to_book(row: sqlite3.Row, notes: list[BookNote]) -> Book:
        try:
            tags = json.loads(row["tags_json"]) if row["tags_json"] else []
        except json.JSONDecodeError:
            tags = []
        return Book(
            id=row["id"],
            title=row["title"],
            author=row["author"],
            isbn=row["isbn"],
            format=row["format"],
            language=row["language"],
            status=row["status"],
            total_pages=row["total_pages"],
            current_page=int(row["current_page"] or 0),
            rating=row["rating"],
            started_on=row["started_on"],
            finished_on=row["finished_on"],
            lent_to=row["lent_to"],
            lent_on=row["lent_on"],
            shelf_location=row["shelf_location"],
            tags=[str(t) for t in tags if str(t).strip()],
            review=row["review"],
            notes=notes,
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )
