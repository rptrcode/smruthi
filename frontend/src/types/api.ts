export type NavTab = "today" | "journal" | "records" | "books" | "tasks" | "habits" | "voice" | "trash" | "settings";

export type DefaultTabType = "today" | "journal" | "records" | "books" | "tasks" | "habits";
export type ThemeType = "system" | "light" | "dark";
export type ThemeStyleType = "aurora" | "editorial" | "retro" | "midnight" | "vivid" | "minimal";
export type TextSizeType = "compact" | "standard" | "large" | "extra_large" | "extra_extra_large";
export type LanguageType = "kn" | "en";
export type TaskViewDefaultType = "all" | "today" | "upcoming" | "someday";

export interface AuthStatus {
  auth_enforced: boolean;
  owner_provisioned: boolean;
  authenticated: boolean;
}

export interface SessionResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

export interface JournalTemplate {
  id: string;
  name: string;
  title_prefix: string;
  body: string;
  tags: string[];
}

export interface SavedView {
  id: string;
  label: string;
  tab: DefaultTabType;
  filter: string;
}

export interface AppSettings {
  default_tab: DefaultTabType;
  theme: ThemeType;
  theme_style: ThemeStyleType;
  language: LanguageType;
  show_icon_labels: boolean;
  text_size: TextSizeType;
  default_region: string;
  default_journal_book: string;
  default_task_view: TaskViewDefaultType;
  default_task_priority: number;
  show_completed_tasks: boolean;
  task_reminders_enabled: boolean;
  default_task_reminder_time: string;
  habit_reminder_enabled: boolean;
  habit_reminder_time: string;
  journal_reminder_enabled: boolean;
  journal_reminder_time: string;
  journal_templates: JournalTemplate[];
  saved_views: SavedView[];
  updated_at?: string | null;
}

export interface SystemInfo {
  auth_enforced: boolean;
  session_hours: number;
  transcription_backend: string;
  transcription_model: string;
  max_upload_mb: number;
  backup_age_configured: boolean;
  config_source: string;
}

export interface BackupStatus {
  backup_dir: string;
  snapshot_count: number;
  latest_snapshot?: string | null;
  latest_created_at?: string | null;
  latest_size_bytes?: number | null;
  age_encryption_configured: boolean;
}

export interface JournalBook {
  id: string;
  name: string;
  subtitle: string;
}

export interface EntryLocation {
  place_name: string;
  region: string;
  latitude: number;
  longitude: number;
}

export interface JournalMediaOut {
  id: string;
  type: "PHOTO" | "VIDEO" | "AUDIO" | "PDF";
  caption: string;
  artwork: string;
  duration_or_size?: string | null;
}

export interface JournalTag {
  id: string;
  name: string;
  kind: "tag" | "tracker";
  color: string | null;
}

export interface JournalTrackerValue {
  tag_id: string;
  tag_name: string;
  value: string;
}

export interface JournalEntry {
  id: string;
  journal_id: string;
  title: string;
  body: string;
  entry_date: string;
  time_label: string;
  entry_at_utc?: string | null;
  tags: string[];
  tracker_values: JournalTrackerValue[];
  media: JournalMediaOut[];
  location?: EntryLocation | null;
  weather?: JournalWeather | null;
  trashed_at_ms?: number | null;
}

export interface JournalWeather {
  text: string;
  condition?: string | null;
}

export interface Attachment {
  id: string;
  entity_type: "journal_entry" | "task" | "record" | "book";
  entity_id: string;
  media_type: "PHOTO" | "AUDIO" | "VIDEO" | "PDF";
  original_filename: string;
  content_type: string;
  size_bytes: number;
  caption: string;
  client_ref?: string | null;
  display_order?: number | null;
  file_url: string;
  created_at: string;
}

export interface HabitDayStatus {
  date: string;
  completed: boolean;
}

export interface Habit {
  id: string;
  name: string;
  color: string;
  sort_order: number;
  is_archived: boolean;
  created_at: string;
  checked_today: boolean;
  days: HabitDayStatus[];
}

export type SearchEntityType = "journal" | "record" | "book" | "book_note" | "task" | "habit";

export interface SearchHit {
  id: string;
  entity_type: SearchEntityType;
  title: string;
  subtitle: string;
  snippet: string;
  badge: string;
  parent_id?: string | null;
  entry_at_utc?: string | null;
}

export interface SearchResponse {
  query: string;
  total: number;
  groups: Partial<Record<SearchEntityType, SearchHit[]>>;
}

export type ProjectStatus = "idea" | "active" | "paused" | "completed";
export type RecurrenceType = "none" | "daily" | "weekly" | "monthly";

export interface TaskProject {
  id: string;
  name: string;
  color: string;
  is_favorite: boolean;
  sort_order: number;
  status: ProjectStatus;
  description: string;
  next_action_task_id?: string | null;
  task_count: number;
  created_at: string;
}

export interface TaskTemplateItem {
  id: string;
  template_id: string;
  title: string;
  sort_order: number;
}

export interface TaskTemplate {
  id: string;
  name: string;
  category: "travel" | "routine" | "project" | "custom";
  default_priority: number;
  created_at: string;
  items: TaskTemplateItem[];
}

export interface Subtask {
  id: string;
  task_id: string;
  title: string;
  is_completed: boolean;
  position: number;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  due_date?: string | null;
  reminder_time?: string | null;
  priority: number;
  project_id?: string | null;
  source_entry_id?: string | null;
  is_completed: boolean;
  completed_at?: string | null;
  recurrence: RecurrenceType;
  position: number;
  created_at: string;
  updated_at: string;
  label_ids: string[];
  subtasks: Subtask[];
}

export type RecordType = "item" | "document" | "maintenance" | "health" | "person" | "place";

export interface RecordItem {
  id: string;
  record_type: RecordType;
  title: string;
  subtitle: string;
  status: string;
  location_or_storage: string;
  primary_date?: string | null;
  expiry_or_next_date?: string | null;
  rating?: number | null;
  notes: string;
  tags: string[];
  attributes: Record<string, string>;
  created_at: string;
  updated_at: string;
}

export interface RecordsSummary {
  total: number;
  expiring_soon: number;
  by_type: Record<string, number>;
}

export type BookFormat = "physical" | "ebook" | "audiobook";
export type BookStatus = "wishlist" | "to_read" | "reading" | "finished" | "paused" | "dnf";
export type BookNoteType = "quote" | "note" | "summary";

export interface BookNote {
  id: string;
  book_id: string;
  note_type: BookNoteType;
  page_number?: number | null;
  chapter: string;
  content: string;
  created_at: string;
}

export interface BookItem {
  id: string;
  title: string;
  author: string;
  isbn: string;
  format: BookFormat;
  language: string;
  status: BookStatus;
  total_pages?: number | null;
  current_page: number;
  progress_percent: number;
  rating?: number | null;
  started_on?: string | null;
  finished_on?: string | null;
  lent_to: string;
  lent_on?: string | null;
  shelf_location: string;
  tags: string[];
  review: string;
  notes: BookNote[];
  created_at: string;
  updated_at: string;
}

export interface BooksSummary {
  total: number;
  reading_now: number;
  finished_this_year: number;
  pages_read: number;
  lent_out: number;
  by_status: Record<string, number>;
}

export type VoiceStatus = "pending" | "processing" | "ready" | "failed";

export interface VoiceNote {
  id: string;
  original_filename: string;
  content_type: string;
  size_bytes: number;
  duration_seconds?: number | null;
  status: VoiceStatus;
  transcript: string;
  edited_transcript?: string | null;
  effective_transcript: string;
  error_message?: string | null;
  linked_entry_id?: string | null;
  linked_task_id?: string | null;
  client_ref?: string | null;
  audio_url: string;
  created_at: string;
  updated_at: string;
}

export interface TodayTaskItem {
  id: string;
  title: string;
  priority: number;
  due_date?: string | null;
  reminder_time?: string | null;
  project_id?: string | null;
  is_overdue: boolean;
}

export interface TodayHabitItem {
  id: string;
  name: string;
  color: string;
  checked_today: boolean;
}

export interface TodayBookItem {
  id: string;
  title: string;
  author: string;
  current_page: number;
  total_pages?: number | null;
  progress_percent: number;
}

export interface TodayRecordItem {
  id: string;
  record_type: string;
  title: string;
  subtitle: string;
  expiry_or_next_date?: string | null;
  status: string;
}

export interface TodayJournalItem {
  id: string;
  title: string;
  snippet: string;
  entry_date: string;
  time_label: string;
  years_ago: number;
  photo_id?: string | null;
}

export interface TodayOverviewCounts {
  tasks_due_today: number;
  tasks_overdue: number;
  habits_total: number;
  habits_completed_today: number;
  books_reading: number;
  records_expiring_soon: number;
  today_notes_count: number;
  on_this_day_count: number;
}

export interface TodayOverview {
  date: string;
  counts: TodayOverviewCounts;
  tasks: TodayTaskItem[];
  habits: TodayHabitItem[];
  reading_books: TodayBookItem[];
  expiring_records: TodayRecordItem[];
  today_notes: TodayJournalItem[];
  on_this_day: TodayJournalItem[];
}

