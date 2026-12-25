"""Thin FastAPI router for Book & Reading Tracker."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Response, status

from app.modules.books.dependencies import get_books_service
from app.modules.books.models import Book, BookNote
from app.modules.books.schemas import (
    BookCreate,
    BookFormatLiteral,
    BookNoteCreate,
    BookNoteOut,
    BookOut,
    BooksSummaryOut,
    BookStatusLiteral,
    BookUpdate,
)
from app.modules.books.service import BooksService

router = APIRouter(prefix="/api/books", tags=["books"])


def _serialize_note(note: BookNote) -> BookNoteOut:
    return BookNoteOut(
        id=note.id,
        book_id=note.book_id,
        note_type=note.note_type,  # type: ignore[arg-type]
        page_number=note.page_number,
        chapter=note.chapter,
        content=note.content,
        created_at=note.created_at,
    )


def _serialize(book: Book) -> BookOut:
    return BookOut(
        id=book.id,
        title=book.title,
        author=book.author,
        isbn=book.isbn,
        format=book.format,  # type: ignore[arg-type]
        language=book.language,
        status=book.status,  # type: ignore[arg-type]
        total_pages=book.total_pages,
        current_page=book.current_page,
        progress_percent=book.progress_percent,
        rating=book.rating,
        started_on=book.started_on,
        finished_on=book.finished_on,
        lent_to=book.lent_to,
        lent_on=book.lent_on,
        shelf_location=book.shelf_location,
        tags=book.tags,
        review=book.review,
        notes=[_serialize_note(n) for n in book.notes],
        created_at=book.created_at,
        updated_at=book.updated_at,
    )


@router.get("/summary", response_model=BooksSummaryOut)
def get_summary(
    service: BooksService = Depends(get_books_service),
) -> BooksSummaryOut:
    summary = service.get_summary()
    return BooksSummaryOut(
        total=summary.total,
        reading_now=summary.reading_now,
        finished_this_year=summary.finished_this_year,
        pages_read=summary.pages_read,
        lent_out=summary.lent_out,
        by_status=summary.by_status,
    )


@router.get("", response_model=list[BookOut])
def list_books(
    status_filter: BookStatusLiteral | None = Query(default=None, alias="status"),
    book_format: BookFormatLiteral | None = Query(default=None, alias="format"),
    q: str | None = Query(default=None),
    lent_only: bool = Query(default=False),
    service: BooksService = Depends(get_books_service),
) -> list[BookOut]:
    items = service.list_books(
        status=status_filter,
        book_format=book_format,
        query=q,
        lent_only=lent_only,
    )
    return [_serialize(b) for b in items]


@router.get("/{book_id}", response_model=BookOut)
def get_book(
    book_id: str,
    service: BooksService = Depends(get_books_service),
) -> BookOut:
    return _serialize(service.get_book(book_id))


@router.post("", response_model=BookOut, status_code=status.HTTP_201_CREATED)
def create_book(
    payload: BookCreate,
    service: BooksService = Depends(get_books_service),
) -> BookOut:
    return _serialize(service.create_book(payload))


@router.put("/{book_id}", response_model=BookOut)
def update_book(
    book_id: str,
    payload: BookUpdate,
    service: BooksService = Depends(get_books_service),
) -> BookOut:
    return _serialize(service.update_book(book_id, payload))


@router.delete("/{book_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_book(
    book_id: str,
    service: BooksService = Depends(get_books_service),
) -> Response:
    service.delete_book(book_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{book_id}/notes", response_model=BookNoteOut, status_code=status.HTTP_201_CREATED)
def add_book_note(
    book_id: str,
    payload: BookNoteCreate,
    service: BooksService = Depends(get_books_service),
) -> BookNoteOut:
    return _serialize_note(service.add_note(book_id, payload))


@router.delete("/{book_id}/notes/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_book_note(
    book_id: str,
    note_id: str,
    service: BooksService = Depends(get_books_service),
) -> Response:
    service.delete_note(book_id, note_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
