# Security Policy

## Supported Versions

Security fixes are applied to the latest commit on the `master` branch and deployed to production.

| Branch | Supported |
| :--- | :---: |
| `master` | Yes |

## Reporting a Vulnerability

If you discover a security vulnerability in **Cineverse** (for example: XSS, SSRF, CSP bypass, secret exposure, or insecure dependency usage), **please do not open a public issue**.

Instead, report it privately using one of these methods:
1. **GitHub Security Advisories** (preferred): Open a private vulnerability report under the repository's **Security → Advisories → Report a vulnerability** tab.
2. **Email**: Reach out to the maintainer at `ashutoshkumarr018@gmail.com` with `[Cineverse Security]` in the subject line.

Please include:
- A clear description of the issue and its potential impact
- Steps to reproduce (or a minimal proof of concept)
- The affected file(s), endpoint(s), or configuration

You can expect an acknowledgment within a reasonable timeframe and coordinated disclosure once a fix is ready.

## Scope Notes
- Never commit API keys, `.env` files, or private tokens in issues or pull requests.
- External third-party streaming embeds are sandboxed in iframes; issues specific to third-party domains should note the exact embed host involved.
