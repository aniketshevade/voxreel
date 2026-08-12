/**
 * First-run setup wizard.
 *
 * Shows what the machine has, what it is missing, and offers to install the
 * missing pieces — but never before saying what will be installed and how
 * large the download is. Consent first, then work.
 */

import { Hono } from "hono";
import { spawn } from "node:child_process";
import { runChecks, isReady, type Check } from "../lib/doctor.ts";
import { layout } from "../views/layout.ts";

const STATE_ICON: Record<Check["state"], string> = {
  ok: "✓",
  missing: "✗",
  "wrong-version": "✗",
  degraded: "!",
};

function checkRow(c: Check): string {
  const cls = c.state === "ok" ? "ok" : c.state === "degraded" ? "warn" : "bad";
  const optional = c.required ? "" : `<span class="chip">optional</span>`;
  return `
<div class="check ${cls}" id="check-${c.id}">
  <div class="check-head">
    <span class="check-icon">${STATE_ICON[c.state]}</span>
    <span class="check-label">${c.label}${optional}</span>
    <span class="check-detail">${c.detail}</span>
  </div>
  ${c.remedy ? `<p class="check-remedy">${c.remedy}</p>` : ""}
  ${
    c.fixCommand
      ? `<div class="check-fix">
           <div class="fix-meta">
             This will run:
             <code>${c.fixCommand.replace(/</g, "&lt;")}</code>
             ${c.downloadSize ? `<span class="dl">downloads ${c.downloadSize}</span>` : ""}
           </div>
           <button hx-post="/setup/fix/${c.id}"
                   hx-target="#install-log"
                   hx-swap="innerHTML"
                   class="btn">Install</button>
         </div>`
      : ""
  }
</div>`;
}

function panel(checks: Check[]): string {
  const ready = isReady(checks);
  const blocking = checks.filter(
    (c) => c.required && c.state !== "ok" && c.state !== "degraded",
  );

  return `
<div id="setup-panel">
  <div class="status-banner ${ready ? "ready" : "blocked"}">
    ${
      ready
        ? "<strong>Ready to render.</strong> Everything the pipeline needs is present."
        : `<strong>${blocking.length} thing${blocking.length === 1 ? "" : "s"} to sort out</strong> before the first render.`
    }
    <button hx-get="/setup/checks" hx-target="#setup-panel" hx-swap="outerHTML" class="btn ghost">
      Re-check
    </button>
  </div>
  ${checks.map(checkRow).join("")}
  ${
    ready
      ? `<a href="/build" class="btn primary big">Start a video →</a>`
      : `<p class="muted">Install what is missing above, or run the commands yourself — they are shown in full.</p>`
  }
</div>`;
}

export function setupRoutes(app: Hono, ROOT: string) {
  app.get("/setup", async (c) => {
    const checks = await runChecks();
    return c.html(
      layout(
        "Setup",
        `<h1>Setup</h1>
         <p class="lede">voxreel runs entirely on this machine. Nothing is uploaded —
            your voice included. That means a few things have to exist locally first.</p>
         ${panel(checks)}
         <pre id="install-log" class="log"></pre>`,
      ),
    );
  });

  // Re-check fragment (htmx swaps the panel in place).
  app.get("/setup/checks", async (c) => c.html(panel(await runChecks())));

  /**
   * Run one fix command and stream its output.
   *
   * Only commands this server generated are runnable: the id maps to a check,
   * and the command comes from the check — never from the request body. That
   * keeps this from being a remote shell.
   */
  app.post("/setup/fix/:id", async (c) => {
    const id = c.req.param("id");
    const check = (await runChecks()).find((x) => x.id === id);

    if (!check?.fixCommand) {
      return c.html(`<span class="bad">Nothing to install for "${id}".</span>`);
    }

    const cmd = check.fixCommand;

    return c.body(
      new ReadableStream({
        start(controller) {
          const enc = new TextEncoder();
          controller.enqueue(enc.encode(`$ ${cmd}\n\n`));

          const p = spawn("bash", ["-lc", cmd], { cwd: ROOT });
          const push = (d: Buffer) => {
            try {
              controller.enqueue(enc.encode(d.toString()));
            } catch {
              /* client went away */
            }
          };
          p.stdout.on("data", push);
          p.stderr.on("data", push);
          p.on("close", (code) => {
            controller.enqueue(
              enc.encode(
                code === 0
                  ? `\n\n✓ Done. Press "Re-check" above.\n`
                  : `\n\n✗ Exited with code ${code}. The output above says why.\n`,
              ),
            );
            controller.close();
          });
          p.on("error", (e) => {
            controller.enqueue(enc.encode(`\n\n✗ Could not start: ${e.message}\n`));
            controller.close();
          });
        },
      }),
      { headers: { "Content-Type": "text/plain; charset=utf-8" } },
    );
  });
}
