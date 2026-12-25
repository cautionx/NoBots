# NoBots

NoBots verifies Discord members with a private six-digit image CAPTCHA or a screen-reader-friendly addition question. Both routes use labelled Discord controls, a two-minute deadline and three attempts. Passing gives the member the role chosen by a server administrator. The text route is intentionally simple and automated clients can solve it.

## Run on Windows

1. Install Node.js 24.17 or later. From the project folder run `npm install` and `Copy-Item .env.example .env`. Keep the generated lockfile for repeatable installs.
2. In the Discord Developer Portal enable **Server Members Intent** for join detection. Set `DISCORD_TOKEN` and `DISCORD_APPLICATION_ID` in .env. For a pilot, set `DISCORD_TEST_GUILD_ID`.
3. Install the app with the **bot** and **applications.commands** scopes. Give it Manage Roles and put its role above the verified role. In the verification channel allow View Channel, Send Messages, Read Message History and Attach Files. In the staff log channel allow View Channel and Send Messages.
4. Run `npm test`, `npm run register`, then `npm start`. The manager launches the recommended number of shards. Use `npm run start:single` for a single-process pilot. Run one manager per bot token.
5. As a server administrator run `/setup channel:#verify role:@Verified log:#staff-log language:English`. Give new members access to the verification channel and configure the verified role's access to member channels.

## Commands

| Command | Purpose |
| --- | --- |
| /ping | Show the gateway heartbeat |
| /setup | Publish or replace a Components V2 verification panel |
| /security | Inspect or change minimum account age, join threshold, lockdown and dry-run mode |
| /diagnose | Check storage, panel message, channel permissions and role hierarchy |
| /check | Compare a Discord message link with this server's configured panel |
| /privacy info, view, delete | Read the notice, view your server-specific data or confirm deletion |
| /appeals list, resolve | Let admins review and close requests filed through a private failure message |

Member prompts support English and Spanish. Admin commands use English. New servers start in dry-run mode, with minimum age zero and a raid threshold of 20 joins in a one-minute window. Crossing the threshold starts a five-minute pause that can extend during a sustained surge. Dry run previews age, raid and lockdown rules. Challenge expiry, attempt limits, role checks and the five-member-starts / 120-server-starts per minute limits always apply.

## Data and operations

SQLite is built into Node. The default path on Windows is `%LOCALAPPDATA%\NoBots\nobots.sqlite`; on Linux it is `$XDG_DATA_HOME/NoBots/nobots.sqlite` or `~/.local/share/NoBots/nobots.sqlite`. Use `SQLITE_PATH` for a different local disk. All shards on the host share this file through WAL. Keep it outside cloud-synced or shared network folders.

SQLite handles grants, settings, appeals, daily anonymous audit counts, challenges and counters by default. Set `REDIS_URL` to use Redis for transient state. Changing transient backends invalidates outstanding challenges and resets counters. Restarting a SQLite-backed shard can require members to request fresh challenges. Member and guild IDs scope verification. NoBots collects no IP addresses, device fingerprints or message content. Staff review requests expire after 30 days. Leaving a server or confirming deletion clears individual grant, challenge and appeal records. A short-lived rate counter can survive deletion until its one-minute window ends. SQLite purges expired rows once a minute while running.

`npm run backup` saves server configurations and anonymous audit totals into a new archive. Member grants, appeals and active challenges are excluded so restoring an archive cannot reintroduce deleted member records. Discord already holds assigned roles. An unfinished grant or appeal must be submitted again after disaster recovery. Schedule the backup command with your host scheduler and keep a copy on separate storage with restricted access.

Use `npm run restore:test -- backups/ARCHIVE.sqlite restored.sqlite` to restore into a **new** file. The command refuses to overwrite an existing file. To recover, stop the manager and set `SQLITE_PATH` to the verified restored file. Per-shard readiness is available at `http://127.0.0.1:9080/health` for shard 0 and base port plus shard ID for the rest. HTTP 200 means the gateway and storage probes passed.

## Launch checklist

- [ ] Install the declared dependencies, run the tests, register in a pilot guild and confirm /ping and /diagnose.
- [ ] Use two pilot guilds with different roles, languages and log channels. Verify that replacing a panel invalidates its old link.
- [ ] Test image and text routes on mobile and desktop with keyboard and screen reader. Retry an expired code, three wrong answers and two simultaneous correct submissions.
- [ ] Move the bot role below the verified role, verify that assignment fails safely, then restore permissions and retry.
- [ ] Preview account-age and raid rules in dry run. Test manual lockdown and review requests. Enable enforcement with /security dry_run:False after reviewing the results.
- [ ] Review /privacy view and delete, restore a backup to a new file, restart a shard and check each readiness endpoint.
- [ ] For public rollout, confirm Discord has enabled Server Members Intent for your app at its current scale, clear DISCORD_TEST_GUILD_ID and run registration again.
