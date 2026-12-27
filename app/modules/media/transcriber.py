"""Pluggable local audio transcription backends for voice notes."""

from __future__ import annotations

from pathlib import Path
import threading
from typing import Any, Protocol

from app.core.config import TranscriptionSettings

_MODEL_CACHE: dict[str, Any] = {}
_MODEL_CACHE_LOCK = threading.Lock()


class Transcriber(Protocol):
    def transcribe(self, audio_path: Path) -> str: ...


class StubTranscriber:
    """Fast deterministic local transcriber used when no Whisper model is configured."""

    def transcribe(self, audio_path: Path) -> str:
        size_kb = max(1, audio_path.stat().st_size // 1024)
        return f"[Local draft transcript for {audio_path.name} ({size_kb} KB) — edit before saving]"


class FasterWhisperTranscriber:
    """Local faster-whisper transcription backend (optional dependency)."""

    def __init__(self, *, model: str = "base", language: str | None = None) -> None:
        self._model_name = model
        self._language = language

    def _get_model(self) -> Any:
        with _MODEL_CACHE_LOCK:
            cached = _MODEL_CACHE.get(self._model_name)
            if cached is not None:
                return cached
            try:
                from faster_whisper import WhisperModel  # type: ignore[import-not-found]
            except ImportError as exc:
                raise RuntimeError(
                    "faster-whisper is not installed. Install it or set transcription.backend: stub."
                ) from exc
            loaded = WhisperModel(self._model_name, device="auto", compute_type="int8")
            _MODEL_CACHE[self._model_name] = loaded
            return loaded

    def transcribe(self, audio_path: Path) -> str:
        model = self._get_model()
        segments, _info = model.transcribe(str(audio_path), language=self._language)
        text = " ".join(seg.text.strip() for seg in segments if seg.text.strip()).strip()
        return text or "[No speech detected]"


class FailingTranscriber:
    """Explicit failure backend useful for testing failure-retention flows."""

    def transcribe(self, audio_path: Path) -> str:
        raise RuntimeError(f"Simulated transcription failure for {audio_path.name}")


def build_transcriber(settings: TranscriptionSettings) -> Transcriber:
    backend = settings.backend.strip().lower()
    if backend == "faster-whisper":
        return FasterWhisperTranscriber(model=settings.model, language=settings.language)
    if backend == "fail":
        return FailingTranscriber()
    return StubTranscriber()
