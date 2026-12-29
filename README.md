# Koeroesi86/node-tasks [![CI](https://github.com/Koeroesi86/node-tasks/actions/workflows/ci.yml/badge.svg)](https://github.com/Koeroesi86/node-tasks/actions/workflows/ci.yml)

Schedule tasks with NodeJS

### Usage

Requires Docker with Compose. Credentials for the web UI are mandatory:

    BASIC_AUTH_USER=<user> BASIC_AUTH_PWD=<password> docker compose up

The UI is then available at <http://127.0.0.1:3000>. In it you can:

- add, edit, duplicate, pause and delete jobs, picking the schedule from choices
  or writing cron syntax, and starting from one of the bundled tasks
- search, filter and sort them, and see how each last run went
- run a job on demand and read its output
- set variables for one job or for all of them, or edit the whole file
- restore an earlier version, and download or upload the file

### The crontab

`/etc/crontabs/crontab`, kept in the `crontabs` volume, is the only store of
jobs. The UI edits that file, and you can too. Names and paused jobs are
comments:

    # name: Router restart
    0 3 * * 1 node /data/dist/tasks/linksys_jnap_router_restart.js "192.168.2.1"
    # name: LED off
    # paused
    #0 18 * * * node /data/dist/tasks/linksys_jnap_router_led_off.js "192.168.2.1"

A job's own variables are assignments at the start of its command, such as
`SSH_BACKUP_KEEP=30 node ...`, or `export A=1; ...` when the command has more
than one part or uses the variable itself.

Schedules are read by [supercronic](https://github.com/aptible/supercronic):
five fields, or seven with seconds first and the year last, or shortcuts such as
`@daily`. A change takes effect by itself, after running jobs have finished.

To edit by hand, change a copy, check it, then move it into place, so that a
half written file is never read:

    docker compose exec webapp sh -c 'cp /etc/crontabs/crontab /tmp/new && vi /tmp/new'
    docker compose exec webapp sh -c 'supercronic -test /tmp/new && cp /tmp/new /etc/crontabs/new && mv /etc/crontabs/new /etc/crontabs/crontab'

The same volume holds `history/`, the last 50 versions saved through the UI, and
`output.json`, the latest output of each job.

If the file is invalid, no scheduled job runs until it is fixed. The UI shows
why, and the container turns unhealthy.

### Environment variables

| Variable | Description |
| --- | --- |
| `BASIC_AUTH_USER`, `BASIC_AUTH_PWD` | Required. Web UI credentials. |
| `TZ` | Time zone used by the cron jobs. |
| `HOST`, `PORT` | Where the UI listens, `127.0.0.1:3000` by default. Compose sets `HOST=0.0.0.0` so the port can be published. |
| `ROUTER_PASSWORD` | Router password used when the task's password argument is omitted or empty. |
| `ROUTER_PASSWORD_FILE` | Path to a file (for example a mounted secret) holding the router password. |
| `SSH_BACKUP_KEEP` | Number of archives the `ssh_backup` task keeps per host. Defaults to 14 when missing or invalid. |
| `SSH_BACKUP_ON_FAILURE` | Optional shell command run when `ssh_backup` fails. Missing or blank does nothing. See below. |
| `SSH_BACKUP_EXCLUDE` | Comma-separated `tar` exclude patterns for `ssh_backup`, for example `node_modules,*.log`. |

### Backing up files from an SSH server

The `ssh_backup` task backs up paths from any host defined in your ssh config
(`~/.ssh/config`). It streams `tar` over `ssh`, so the server only needs `tar`.
Compose mounts `~/.ssh` (override with `SSH_DIR`) read-only at
`/home/node/.ssh` and keeps backups in the `ssh-backups` volume at `/backups`.

Add a job in the UI with this command:

    node /data/dist/tasks/ssh_backup.js "<ssh_config_host>" "/backups" "/etc" "/var/www"

Each run writes `/backups/<host>/<UTC timestamp>.tar.gz` (mode `0600`). Paths
are stored relative to `/` with numeric owners, so a restore keeps ownership.
The archive is written as `.partial`, verified with `tar -tzf`, and only then
renamed, so a failed run leaves nothing behind. `tar` exit code 1 (a file changed
while being read) is a warning; anything higher fails the run.

Requirements: the host's key must work non-interactively (`BatchMode` is on, so
no passphrase or password prompts) and its host key must already be in
`known_hosts`. Remote paths must be absolute. Reading files owned by other
users, such as `/etc/letsencrypt`, needs an ssh login that can read them.

#### Failure notification

Set `SSH_BACKUP_ON_FAILURE` to any shell command; it runs only when a backup
fails, and the task still exits non-zero afterwards. The command gets
`SSH_BACKUP_HOST` and `SSH_BACKUP_ERROR` in its environment. If the command
itself fails it is logged and does not hide the original error. For example,
pinging the fail endpoint of a healthchecks.io check:

    SSH_BACKUP_ON_FAILURE='curl -fsS -m 10 --retry 3 https://hc-ping.com/<uuid>/fail'

or posting to a webhook:

    SSH_BACKUP_ON_FAILURE='curl -fsS -m 10 -d "backup of $SSH_BACKUP_HOST failed: $SSH_BACKUP_ERROR" https://ntfy.sh/<topic>'

Since a job that never starts cannot report its own failure, also ping a
success URL after each run if you need to detect missed runs.

### Running as a different uid/gid

The container runs as an unprivileged user (uid/gid 1000 by default). It cannot
switch users at runtime, so set the ids when building to match the owner of the
mounted `~/.ssh` and of any bind-mounted backup directory:

    PUID=$(id -u) PGID=$(id -g) BASIC_AUTH_USER=<user> BASIC_AUTH_PWD=<password> docker compose up --build

or `docker build --build-arg PUID=... --build-arg PGID=... .`. Existing named
volumes keep their old owner, so re-run the `chown` from the upgrade section
below with the new ids.

### Security notes

- The UI can run any command in the container. The compose file publishes it on
  `127.0.0.1` only; put a VPN or a reverse proxy with HTTPS in front of it before
  exposing it. See [SECURITY.md](SECURITY.md).
- A reverse proxy may serve it under a sub-path by removing that prefix; open the
  address with a trailing slash. It must keep the `Host` header.
- Prefer `ROUTER_PASSWORD` / `ROUTER_PASSWORD_FILE` over passing the router
  password in the job command, where it is stored in the crontab.

### Upgrading from crontab-ui

Before upgrading, note each job's name, schedule, command and whether it is
paused. Names and paused jobs exist only in the `crontab-ui` database.

- The jobs in the `crontabs` volume keep running after the upgrade, but show up
  with the wrapper commands `crontab-ui` generated. In **Edit file**, replace
  them with your own commands.
- The latest 100 lines of output are kept for each job, and everything goes to
  `docker logs`. Redirect to a file in a job to keep more.
- Output stays with a job when you change its schedule or command in the job
  form, but not when you change the file in any other way.
- `crontab-ui`'s database backups become the version history. Its mail and hooks
  are gone, as are
  `SSL_CERT`, `SSL_KEY` (use a reverse proxy) and `BASE_URL`.
- Once your jobs are back, the old `crontab-ui-db` volume can be removed.

If you are upgrading from an image that ran as root, the volume is owned by
root, so fix that once (the credentials are only needed because compose
requires them):

    BASIC_AUTH_USER=x BASIC_AUTH_PWD=x docker compose run --rm --no-deps --user root --entrypoint chown webapp -R 1000:1000 /etc/crontabs

### Build & Test

Requires Node.js 22 or newer.

    npm ci
    npm run build

Tests come in tiers; each covers only what the one below cannot.

| Command | What it tests | Needs |
| --- | --- | --- |
| `npm test` | Modules and views, run as part of the build | Node |
| `npm run test:integration` | The built server with a real `supercronic` | a build, `supercronic` |
| `npm run test:e2e` | The whole application in a browser | a build, `npx playwright install chromium` |
| `test/container-smoke.sh` | The image itself | Docker |

Without `supercronic` installed, take the image's:

    test/integration/supercronic-from-image.sh node-tasks:ci /tmp/supercronic
    PATH=/tmp/supercronic:$PATH npm run test:integration

With `E2E_IMAGE=node-tasks:ci`, the end-to-end tests run against the image.

For the container checks:

    docker build -t node-tasks:ci .
    test/container-smoke.sh node-tasks:ci

To work on the UI, run the server (`node dist/server/index.js`, with the basic auth
variables and `CRONTAB_FILE` set) and `npx vite ui` next to it.
