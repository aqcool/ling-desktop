import { DEFAULT_PORT } from './cli-args.js';

export function showStartupHelp() {
  console.log(`
 ling Startup Commands

USAGE:
  ling startup <SUBCOMMAND> [OPTIONS]

SUBCOMMANDS:
  status      Show startup integration status
  enable      Install and start native user startup integration
  disable     Stop and remove native user startup integration

OPTIONS:
  -p, --port              Web server port used by startup service
  --host                  Bind address used by startup service
  --ui-password           Protect browser UI with single password
  --api-only              Start API routes only, without serving browser UI assets
  --no-env-snapshot       Do not save current environment for startup service
  --json                  Output machine-readable JSON
  -q, --quiet             Suppress non-essential output

EXAMPLES:
  ling startup enable
  ling startup enable --port 3000
  ling startup enable --port 3000 --api-only --host 0.0.0.0
  ling startup status --json
`);
}

export function showHostHelp() {
  console.log(`
 ling host

Starts ling here (as the startup service when the system has one),
signs it in to your account with a code you approve in any browser, adds it
to your account storage, and syncs your settings, library and keys. Logins
that are not copied between machines are listed at the end.

USAGE:
  ling host [OPTIONS]

OPTIONS:
  -p, --port <port>          Port for ling here (default: ${DEFAULT_PORT})
  --invite <code|link>       Join with an invitation from "Add a device to this account" on the Account page
  --first-sync <account|local>  Which copy wins where this machine already has data (default: account)
  --no-startup               Do not set up the startup service
  --json                     One JSON line per step, then the result
  -q, --quiet                Codes and links only, one per line
`);
}

export function showConnectUrlHelp() {
  console.log(`
 ling Connect URL

USAGE:
  ling connect-url [OPTIONS]

DESCRIPTION:
  Generate an ling:// connection link for adding this server to another
  ling app. If no server is running on the selected port, it starts one.

OPTIONS:
  -p, --port <port>       Server port to use or start (default: ${DEFAULT_PORT})
  --host <address>        Bind address when starting the server
  --hostname <address>    Alias for --host
  --lan                   Bind to 0.0.0.0 for LAN access when starting
  --server <url>          Public URL saved into the connection link
  --server-url <url>      Alias for --server
  --relay                 Also include the end-to-end-encrypted relay transport
                          so the link works away from the local network. The
                          device prefers the direct connection when reachable;
                          the instance brings the relay up on its own. Set
                          LING_RELAY_URL to use a self-hosted relay.
  --name <label>          Label saved with the remote client token
  --kind hub              A link for another ling instance to add this
                          computer as one of its machines. Never starts a server.
  --ui-password <value>   Protect browser access when UI routes are enabled
  --api-only              Start in headless/API-only mode when starting
  --qr                    Print a QR code for the connection link
  --json                  Output machine-readable JSON
  -q, --quiet             Print only the connection link
  -h, --help              Show this help

EXAMPLES:
  ling connect-url --port 3000 --qr
  ling connect-url --port 3000 --api-only --lan --server http://workstation.local:3000 --qr
  ling connect-url --server https://ling.example.com --name Workstation
  ling connect-url --relay --name "My laptop"
`);
}
