# Database migrations

Each file in `migrations/` is one numbered change to the database. Run them **in order**, once each:
Supabase → **SQL Editor** → **New query** → paste the file → **Run**.

| File | What it does |
|---|---|
| `0001_initial_schema.sql` | Tables `analyses` and `usage_events`, Row Level Security rules, table permissions |
| `0002_history_pagination_index.sql` | Index for fast History pagination (newest first) |

Why migrations? The database structure is saved in Git like code, so every change is
documented, reviewable, and can be repeated on a new database (for example, a test database).
