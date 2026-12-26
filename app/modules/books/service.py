"""Business logic for Book & Reading Tracker."""

from __future__ import annotations

from datetime import date

from app.core.exceptions import NotFoundError
from app.modules.books.models import Book, BookNote, BooksSummary
from app.modules.books.repository import BooksRepository
from app.modules.books.schemas import BookCreate, BookNoteCreate, BookUpdate


class BooksService:
    def __init__(self, repository: BooksRepository) -> None:
        self._repo = repository

    def list_books(
        self,
        *,
        status: str | None = None,
        book_format: str | None = None,
        query: str | None = None,
        lent_only: bool = False,
    ) -> list[Book]:
        return self._repo.list_books(
            status=status,
            book_format=book_format,
            query=query,
            lent_only=lent_only,
        )

    def get_summary(self) -> BooksSummary:
        return self._repo.get_summary()

    def get_book(self, book_id: str) -> Book:
        book = self._repo.get_book(book_id)
        if book is None:
            raise NotFoundError(f"Book '{book_id}' not found.")
        return book

    def create_book(self, payload: BookCreate) -> Book:
        if payload.id:
            existing = self._repo.get_book(payload.id)
            if existing is not None:
                return existing
        today_iso = date.today().isoformat()
        tags = list(dict.fromkeys(t.strip() for t in payload.tags if t.strip()))

        started_on = payload.started_on
        finished_on = payload.finished_on
        current_page = payload.current_page
        total_pages = payload.total_pages

        if payload.status == "reading" and not started_on:
            started_on = today_iso
        if payload.status == "finished":
            if not finished_on:
                finished_on = today_iso
            if total_pages is not None and current_page < total_pages:
                current_page = total_pages
        if total_pages is not None and current_page > total_pages:
            current_page = total_pages

        lent_to = payload.lent_to.strip()
        lent_on = payload.lent_on or (today_iso if lent_to else None)
        if not lent_to:
            lent_on = None

        book = Book(
            id=payload.id or "",
            title=payload.title,
            author=payload.author.strip(),
            isbn=payload.isbn.strip(),
            format=payload.format,
            language=payload.language.strip() or "English",
            status=payload.status,
            total_pages=total_pages,
            current_page=current_page,
            rating=payload.rating,
            started_on=started_on,
            finished_on=finished_on,
            lent_to=lent_to,
            lent_on=lent_on,
            shelf_location=payload.shelf_location.strip(),
            tags=tags,
            review=payload.review.strip(),
        )
        return self._repo.create_book(book)

    def update_book(self, book_id: str, payload: BookUpdate) -> Book:
        existing = self.get_book(book_id)
        fields_set = payload.model_fields_set
        today_iso = date.today().isoformat()

        status = (
            payload.status
            if "status" in fields_set and payload.status is not None
            else existing.status
        )
        total_pages = (
            payload.total_pages if "total_pages" in fields_set else existing.total_pages
        )
        current_page = (
            payload.current_page
            if "current_page" in fields_set and payload.current_page is not None
            else existing.current_page
        )
        started_on = (
            payload.started_on if "started_on" in fields_set else existing.started_on
        )
        finished_on = (
            payload.finished_on if "finished_on" in fields_set else existing.finished_on
        )

        # Auto-fill reading dates and page completion on status transitions
        if status == "reading" and not started_on:
            started_on = today_iso
        if status == "finished":
            if not finished_on:
                finished_on = today_iso
            if total_pages is not None and "current_page" not in fields_set:
                current_page = total_pages
        if total_pages is not None and current_page > total_pages:
            current_page = total_pages

        lent_to = (
            payload.lent_to.strip()
            if "lent_to" in fields_set and payload.lent_to is not None
            else existing.lent_to
        )
        lent_on = payload.lent_on if "lent_on" in fields_set else existing.lent_on
        if lent_to and not lent_on:
            lent_on = today_iso
        if not lent_to:
            lent_on = None

        tags = (
            list(dict.fromkeys(t.strip() for t in payload.tags if t.strip()))
            if "tags" in fields_set and payload.tags is not None
            else existing.tags
        )

        updated = Book(
            id=existing.id,
            title=(
                payload.title
                if "title" in fields_set and payload.title is not None
                else existing.title
            ),
            author=(
                payload.author.strip()
                if "author" in fields_set and payload.author is not None
                else existing.author
            ),
            isbn=(
                payload.isbn.strip()
                if "isbn" in fields_set and payload.isbn is not None
                else existing.isbn
            ),
            format=(
                payload.format
                if "format" in fields_set and payload.format is not None
                else existing.format
            ),
            language=(
                payload.language.strip() or existing.language
                if "language" in fields_set and payload.language is not None
                else existing.language
            ),
            status=status,
            total_pages=total_pages,
            current_page=current_page,
            rating=payload.rating if "rating" in fields_set else existing.rating,
            started_on=started_on,
            finished_on=finished_on,
            lent_to=lent_to,
            lent_on=lent_on,
            shelf_location=(
                payload.shelf_location.strip()
                if "shelf_location" in fields_set and payload.shelf_location is not None
                else existing.shelf_location
            ),
            tags=tags,
            review=(
                payload.review.strip()
                if "review" in fields_set and payload.review is not None
                else existing.review
            ),
            notes=existing.notes,
            created_at=existing.created_at,
            updated_at=existing.updated_at,
        )
        saved = self._repo.update_book(updated)
        if saved is None:
            raise NotFoundError(f"Book '{book_id}' not found.")
        return saved

    def delete_book(self, book_id: str) -> None:
        if not self._repo.delete_book(book_id):
            raise NotFoundError(f"Book '{book_id}' not found.")

    def add_note(self, book_id: str, payload: BookNoteCreate) -> BookNote:
        book = self.get_book(book_id)
        if payload.id:
            for existing_note in book.notes:
                if existing_note.id == payload.id:
                    return existing_note
        note = BookNote(
            id=payload.id or "",
            book_id=book_id,
            note_type=payload.note_type,
            page_number=payload.page_number,
            chapter=payload.chapter.strip(),
            content=payload.content,
        )
        return self._repo.add_note(note)

    def delete_note(self, book_id: str, note_id: str) -> None:
        self.get_book(book_id)
        if not self._repo.delete_note(book_id, note_id):
            raise NotFoundError(f"Book note '{note_id}' not found.")
