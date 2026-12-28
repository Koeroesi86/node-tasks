# Security Policy

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub's
[private vulnerability reporting](https://github.com/Koeroesi86/node-tasks/security/advisories/new)
instead of opening a public issue. Expect an initial response within a few days.

## Supported versions

Only the latest commit on `main` and the `latest` Docker image are supported.

## Deployment notes

The web UI can run any command inside the container, as the unprivileged user
that owns the mounted ssh keys and backups. Never expose it directly to an
untrusted network: bind it to a loopback address, and put a VPN or a reverse
proxy with HTTPS in front of it. It has basic authentication but no limit on
login attempts.
