CREATE TABLE verification_settings (
  guild_id TEXT PRIMARY KEY, panel_id TEXT NOT NULL, channel_id TEXT NOT NULL,
  role_id TEXT NOT NULL, log_id TEXT NOT NULL, language TEXT NOT NULL,
  min_days INTEGER NOT NULL DEFAULT 0 CHECK(min_days BETWEEN 0 AND 365),
  raid_threshold INTEGER NOT NULL DEFAULT 20 CHECK(raid_threshold BETWEEN 2 AND 500),
  lockdown INTEGER NOT NULL DEFAULT 0, dry_run INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE verification_grants (
  guild_id TEXT NOT NULL REFERENCES verification_settings ON DELETE CASCADE,
  user_id TEXT NOT NULL, role_id TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (guild_id,user_id)
);
CREATE TABLE verification_appeals (
  guild_id TEXT NOT NULL REFERENCES verification_settings ON DELETE CASCADE,
  user_id TEXT NOT NULL, created_at INTEGER NOT NULL,
  PRIMARY KEY (guild_id,user_id)
);
CREATE TABLE verification_audit (
  guild_id TEXT NOT NULL REFERENCES verification_settings ON DELETE CASCADE,
  day TEXT NOT NULL DEFAULT CURRENT_DATE, event TEXT NOT NULL, hits INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (guild_id,day,event)
);
CREATE TABLE challenges (
  guild_id TEXT NOT NULL REFERENCES verification_settings ON DELETE CASCADE,
  user_id TEXT NOT NULL, panel TEXT NOT NULL, id TEXT NOT NULL, digest TEXT NOT NULL,
  tries INTEGER NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(guild_id,user_id)
);
CREATE TABLE windows (
  guild_id TEXT NOT NULL REFERENCES verification_settings ON DELETE CASCADE,
  bucket TEXT NOT NULL, hits INTEGER NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(guild_id,bucket)
);
CREATE INDEX challenge_expiry ON challenges(expires);
CREATE INDEX window_expiry ON windows(expires);
PRAGMA user_version=1;
