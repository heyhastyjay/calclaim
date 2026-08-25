import fs from "node:fs";
import { DATA_DIR, loadConfig, loadDotEnv } from "./config.js";
import { initDb } from "./db/session.js";
import { startDisasterScanCron } from "./disaster/cron.js";
import { startReminderCron } from "./reminders/cron.js";
import { startReopenNotifyCron } from "./reopen/cron.js";
import { impactStatsMode } from "./analytics/stats.js";
import { startWebServer } from "./web/server.js";

async function main(): Promise<void> {
  loadDotEnv();
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const config = loadConfig();
  initDb(config.databasePath);

  startReminderCron(config.tz, config.publicBaseUrl);
  startDisasterScanCron(config.tz, config.publicBaseUrl);
  startReopenNotifyCron(config.tz, config.publicBaseUrl);

  startWebServer(config);
  console.log(`CalClaim web on :${config.port}`);
  console.log(`Claim chat: ${config.publicBaseUrl}/claim`);
  console.log(`Impact: ${config.publicBaseUrl}/impact`);
  console.log(`Developer: ${config.publicBaseUrl}/dev`);
  console.log(`Impact stats mode: ${impactStatsMode()}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
