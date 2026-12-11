// Opens a single-use, expiring magic-link sign-in for super@pixeocommerce.local
// against the local DashboardV2 server using the TEST Supabase project only.
// Never prints the link, token, or service-role key.
import { spawn } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import {
  SUPER_USER_EMAIL,
  buildLocalMagicLinkCallbackUrl,
  loadPreviewLoginEnv,
  parsePreviewLoginArgs,
} from "./preview-login-lib";

const WIN32_LAUNCHER_TIMEOUT_MS = 10_000;

function openInDefaultBrowser(url: string): Promise<void> {
  if (process.platform === "win32") {
    // Pass the URL via env to Start-Process so '&' query separators are never
    // mangled by cmd.exe and the PowerShell launcher argv stays clean.
    // Wait for PowerShell to exit (bounded by a short timeout) so node does not
    // exit before Start-Process hands the URL to the default browser.
    return new Promise((resolve, reject) => {
      const child = spawn(
        "powershell.exe",
        ["-NoProfile", "-WindowStyle", "Hidden", "-Command", "Start-Process $env:PREVIEW_LOGIN_URL"],
        {
          stdio: "ignore",
          windowsHide: true,
          env: { ...process.env, PREVIEW_LOGIN_URL: url },
        }
      );

      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        child.kill();
        reject(new Error("[preview:login] Timed out waiting for Windows browser launcher."));
      }, WIN32_LAUNCHER_TIMEOUT_MS);

      child.once("error", (err: NodeJS.ErrnoException) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        const detail = err.code ? ` (${err.code})` : "";
        reject(new Error(`[preview:login] Failed to start Windows browser launcher${detail}.`));
      });

      child.once("exit", (code, signal) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (code !== 0) {
          const reason = signal ? `signal ${signal}` : `code ${code ?? "unknown"}`;
          reject(new Error(`[preview:login] Windows browser launcher exited with ${reason}.`));
          return;
        }
        resolve();
      });
    });
  }

  const opener = process.platform === "darwin" ? "open" : "xdg-open";
  const child = spawn(opener, [url], {
    detached: true,
    stdio: "ignore",
  });
  child.unref();
  return Promise.resolve();
}

async function main(): Promise<void> {
  const { port, to } = parsePreviewLoginArgs(process.argv.slice(2));
  const { supabaseUrl, serviceRoleKey } = loadPreviewLoginEnv(process.cwd());

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const redirectTo = `http://localhost:${port}/auth/callback?next=${encodeURIComponent(to)}`;
  const { data, error } = await supabase.auth.admin.generateLink({
    type: "magiclink",
    email: SUPER_USER_EMAIL,
    options: { redirectTo },
  });

  const hashedToken = data?.properties?.hashed_token;
  if (error || !hashedToken) {
    console.error(
      `[preview:login] Failed to generate sign-in link (${error?.message || "missing token"}).`
    );
    process.exit(1);
  }

  const localCallbackUrl = buildLocalMagicLinkCallbackUrl(port, hashedToken, to);
  console.log(`Opening sign-in link for ${SUPER_USER_EMAIL} on port ${port}`);
  await openInDefaultBrowser(localCallbackUrl);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : "[preview:login] Unexpected error.");
  process.exit(1);
});
