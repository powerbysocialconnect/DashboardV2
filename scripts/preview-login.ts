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

function openInDefaultBrowser(url: string): void {
  if (process.platform === "win32") {
    // Pass the URL via env so the single-use token is not exposed in process
    // command-line arguments and '&' query separators are never mangled by cmd.
    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-WindowStyle", "Hidden", "-Command", "Start-Process $env:PREVIEW_LOGIN_URL"],
      {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
        env: { ...process.env, PREVIEW_LOGIN_URL: url },
      }
    );
    child.unref();
    return;
  }

  const opener = process.platform === "darwin" ? "open" : "xdg-open";
  const child = spawn(opener, [url], {
    detached: true,
    stdio: "ignore",
  });
  child.unref();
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
  openInDefaultBrowser(localCallbackUrl);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : "[preview:login] Unexpected error.");
  process.exit(1);
});
