interface CustomAboutDialogHtmlInput {
  applicationName: string;
  appVersion: string;
  copyright: string;
  optimizationLine: string;
  versionLabel: string;
  okButtonLabel: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function createCustomAboutDialogHtml(input: CustomAboutDialogHtmlInput): string {
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'"
    />
    <title>${escapeHtml(input.applicationName)}</title>
    <style>
      :root {
        color-scheme: light dark;
        font: 13px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        color: light-dark(#1c1d23, #f4f4f6);
        background: light-dark(#fdfdfe, #1d1e23);
        --muted: light-dark(#646672, #b3b5bf);
        --line: light-dark(#e4e5ea, #393a42);
      }

      body {
        margin: 0;
        user-select: none;
        -webkit-app-region: drag;
      }

      main {
        height: 100vh;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        background: radial-gradient(ellipse 65% 45% at 50% 12%, #818cf81c, transparent);
      }

      h1 {
        margin: 8px 0 2px;
        font-size: 21px;
        line-height: 1.3;
        letter-spacing: .06em;
        font-weight: 650;
      }

      #about-version, small {
        color: var(--muted);
        font-size: 12px;
        font-variant-numeric: tabular-nums;
      }

      .copyright {
        margin: 10px 0 18px;
      }

      .ok-button {
        -webkit-app-region: no-drag;
        min-width: 104px;
        padding: 5px 20px;
        border: 1px solid var(--line);
        border-radius: 9px;
        background: light-dark(white, #2b2c33);
        box-shadow: 0 1px 3px #0000000a;
        color: inherit;
        font: inherit;
        font-weight: 500;
      }

      .ok-button:hover { background: light-dark(#f5f5f8, #35363e); }
      .ok-button:active { background: var(--line); }
      .ok-button:focus-visible { outline: 2px solid #818cf8; outline-offset: 2px; }
    </style>
  </head>
  <body>
    <main role="dialog" aria-modal="true" aria-labelledby="about-title" aria-describedby="about-version">
      <svg aria-hidden="true" width="48" height="48" viewBox="0 0 48 48" fill="none"
        stroke="currentColor" stroke-width="4.5" stroke-linecap="round">
        <path d="M5 17Q8 11 15 11H42M18 11Q17 29 10 37M32 11L29 31C28 39 36 40 40 34"/>
      </svg>
      <h1 id="about-title">${escapeHtml(input.applicationName)}</h1>
      <div id="about-version">${escapeHtml(input.versionLabel)} ${escapeHtml(input.appVersion)}</div>
      ${input.optimizationLine ? `<small>${escapeHtml(input.optimizationLine)}</small>` : ""}
      <small class="copyright">${escapeHtml(input.copyright)}</small>
      <button class="ok-button" type="button">${escapeHtml(input.okButtonLabel)}</button>
    </main>
    <script>
      const closeWindow = () => window.close();
      document.querySelector(".ok-button")?.addEventListener("click", closeWindow);
      window.addEventListener("keydown", (event) => {
        if (event.key === "Escape" || event.key === "Enter") {
          closeWindow();
        }
      });
    </script>
  </body>
</html>`;
}
