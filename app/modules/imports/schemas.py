"""Validated result schemas for host-side imports."""

from pydantic import BaseModel, ConfigDict, Field


class EntryImportSummaryOut(BaseModel):
    model_config = ConfigDict(frozen=True, from_attributes=True)

    source_count: int = Field(ge=0)
    created_count: int = Field(ge=0)
    already_present_count: int = Field(ge=0)
    dry_run: bool


class MediaImportSummaryOut(BaseModel):
    model_config = ConfigDict(frozen=True, from_attributes=True)

    source_count: int = Field(ge=0)
    created_count: int = Field(ge=0)
    already_present_count: int = Field(ge=0)
    skipped_missing_entry_count: int = Field(ge=0)
    dry_run: bool


class TagImportSummaryOut(BaseModel):
    model_config = ConfigDict(frozen=True, from_attributes=True)

    source_tag_count: int = Field(ge=0)
    source_relationship_count: int = Field(ge=0)
    regular_relationship_count: int = Field(ge=0)
    tracker_value_count: int = Field(ge=0)
    created_tag_count: int = Field(ge=0)
    already_present_tag_count: int = Field(ge=0)
    updated_entry_count: int = Field(ge=0)
    skipped_missing_entry_count: int = Field(ge=0)
    dry_run: bool


class EventImportSummaryOut(BaseModel):
    model_config = ConfigDict(frozen=True, from_attributes=True)

    source_count: int = Field(ge=0)
    updated_entry_count: int = Field(ge=0)
    skipped_missing_entry_count: int = Field(ge=0)
    skipped_empty_count: int = Field(ge=0)
    dry_run: bool
