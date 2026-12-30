# Speed Test

Run internet speed tests with `speedtest-cli` and record results in MySQL. The Node.js 24 container runs once an hour at seven minutes past the hour by default. Starting at 10:03 schedules the first test for 10:07. Starting at 10:08 waits until 11:07. Missed runs are skipped.

## Deploy with Docker Compose

Use an existing MySQL database with the project's `test_results` and `test_failures` tables. The service needs INSERT access to both and SELECT on `test_results` for imports. It stores UTC timestamps as `YYYY-MM-DD HH:mm:ss`.

1. Run `cp -n .env.example .env` and `chmod 600 .env`.
2. Edit `.env` with your machine ID and database credentials. Use a host reachable from the container. Inside Docker, `localhost` points to the container itself.
3. Disable any existing speed-test cron job for this machine, then start the service.

```sh
docker compose up -d --build
docker compose ps
docker compose logs -f --tail=50 speed-test
```

Run `docker compose up -d --force-recreate` after changing `.env`. Use `docker compose down` to stop and remove the service.

## Configuration

| Variable | Value |
| --- | --- |
| `MACHINE_ID` | Required positive integer identifying this machine |
| `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Required MySQL settings |
| `DB_PORT` | Defaults to `3306` |
| `SPEEDTEST_MINUTE` | Minute past each hour (1–59), defaults to `7`. Zero is disallowed to avoid the top of the hour. |
| `HC_PING_URL` | Optional full HTTPS success URL, e.g. `https://hc-ping.com/<your-check-uuid>`. Leave blank to disable. |
| `LOG_LEVEL` | `trace`, `debug`, `info` (default), `warn`, `error`, or `fatal` |
| `TZ` | Process time zone, defaults to UTC in the image |

The app reads environment variables. Compose loads them from `.env`. Keep credentials private and single-quote passwords containing `$` or `#`. The old `config/local.json` is no longer read.

## Healthchecks monitoring (optional)

Create a separate Healthchecks check for each machine so one machine cannot mask another’s outage. Set the period to **1 hour**, allow **10 minutes of grace**, and enable alerts. Put the full private ping URL in that machine’s `.env` file.

```dotenv
HC_PING_URL=https://hc-ping.com/<your-check-uuid>
```

Replace the placeholder with your check UUID. Leave the variable blank or omit it to disable pings. Run `docker compose up -d --build --force-recreate` to apply the change.

Scheduled and manual tests send one GET only after the speed test succeeds, MySQL confirms one inserted row without warnings, the commit succeeds, and the connection closes cleanly. If Tailscale goes down and MySQL becomes unreachable, the machine sends no ping. Recording a failed test or importing JSON never triggers a ping.

The request times out after 10 seconds. A failed ping leaves the saved result intact and logs an error without the private URL. Check `docker compose logs --tail=50 speed-test` to investigate a missed ping.

## Open a shell or run commands

Use `exec` to open a shell in the running container. Type `exit` to leave the service running.

```sh
docker compose exec speed-test sh
docker compose exec speed-test node --version
docker compose exec speed-test speedtest-cli --version
docker compose exec speed-test node dist/main.js once
```

With plain Docker, find the container name with `docker ps`, then run `docker exec -it <container-name> sh`. For live output, use `docker compose logs -f speed-test`.

## One-off jobs

These commands start temporary containers. A manual test writes to MySQL and can overlap a running scheduler.

```sh
docker compose run --rm speed-test once
docker compose run --rm -v "$PWD/tests:/app/tests" speed-test upload
```

Upload reads Ookla JSON files from `tests/` and preserves the original bandwidth units. Live tests and imports round download, upload and ping to three decimal places to match MySQL `DECIMAL(40,3)`. It **deletes imported files and confirmed duplicates** by machine ID and result UUID. Failed files remain for retry. The container user (UID 1000) needs write access to the directory.

## Run without Docker

Install Node.js 24 and `speedtest-cli`, then configure `.env` as above.

```sh
npm ci
npm test
npm run build
npm start                # run once, suitable for cron
npm start -- scheduled   # run continuously
npm run upload           # import tests/*.json
npm run dev              # run TypeScript once and watch for changes
```

Docker defaults to `scheduled`. Direct Node runs default to `once` for compatibility with existing cron jobs. Logs go to standard output.
