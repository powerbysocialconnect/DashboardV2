import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const dashboardDir = process.cwd();
const driptoniaDir =
  process.env.DRIPTONIA_DIR ||
  "D:\\SocialConnect (GoogleDrive)\\Websites\\Driptonia\\Frontend";

function runSync(cmd: string, args: string[], cwd: string): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    child.on("close", (code) => resolve(code ?? 1));
  });
}

async function main() {
  console.log("[dev:stack] Checking Docker...");
  const dockerOk = await runSync("docker", ["info"], dashboardDir);
  if (dockerOk !== 0) {
    console.error(
      "[dev:stack] Docker is not running or not installed. Start Docker Desktop (WSL2) first."
    );
    process.exit(1);
  }

  console.log("[dev:stack] Starting local Supabase stack...");
  const sbOk = await runSync("npx", ["supabase", "start"], dashboardDir);
  if (sbOk !== 0) {
    console.error("[dev:stack] `npx supabase start` failed.");
    process.exit(1);
  }

  const children: ReturnType<typeof spawn>[] = [];

  console.log("[dev:stack] Starting DashboardV2 on http://localhost:3000 ...");
  children.push(
    spawn("npm", ["run", "dev"], {
      cwd: dashboardDir,
      stdio: "inherit",
      shell: process.platform === "win32",
      env: { ...process.env, PORT: "3000" },
    })
  );

  if (existsSync(path.join(driptoniaDir, "package.json"))) {
    console.log(
      `[dev:stack] Starting Driptonia storefront on http://localhost:3001 (${driptoniaDir}) ...`
    );
    children.push(
      spawn("npm", ["run", "dev", "--", "-p", "3001"], {
        cwd: driptoniaDir,
        stdio: "inherit",
        shell: process.platform === "win32",
        env: {
          ...process.env,
          PORT: "3001",
          PIXEO_API_BASE: "http://localhost:3000/api/headless",
          NEXT_PUBLIC_PIXEO_API_BASE: "http://localhost:3000",
          PIXEO_STORE_ID: "22222222-2222-4222-8222-222222222201",
          NEXT_PUBLIC_PIXEO_STORE_ID: "22222222-2222-4222-8222-222222222201",
          DRIPTONIA_STORE_ID: "22222222-2222-4222-8222-222222222201",
        },
      })
    );
  } else {
    console.warn(
      `[dev:stack] Driptonia directory not found at ${driptoniaDir}. Set DRIPTONIA_DIR to launch :3001.`
    );
  }

  const shutdown = () => {
    for (const c of children) {
      c.kill("SIGINT");
    }
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main();
