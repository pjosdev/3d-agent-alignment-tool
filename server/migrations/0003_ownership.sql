ALTER TABLE projects ADD COLUMN owner_id TEXT REFERENCES users(id);
--> statement-breakpoint
UPDATE projects SET owner_id = (SELECT id FROM users LIMIT 1) WHERE (SELECT COUNT(*) FROM users) = 1;
--> statement-breakpoint
CREATE INDEX projects_by_owner ON projects(owner_id);
