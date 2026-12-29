# Database Migrations

Apply migrations in order after selecting the target database:

```bash
mysql -u <user> -p <db> < db/migrations/001_add_title_and_notes.sql
```
