-- Custom SQL migration file, put your code below! --

-- Seed the single settings row so the site renders before the first admin edit
INSERT OR IGNORE INTO settings (id, display_name, bio) VALUES (1, '', '');
