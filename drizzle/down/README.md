# Migracje „w dół”

Dla każdej migracji `drizzle/NNNN_tag.sql` po 0002 dodaj `drizzle/down/NNNN_tag.sql`, który cofa jej zmiany
(instrukcje rozdzielone `--> statement-breakpoint`). Test: `src/db/migrations.test.ts`.
