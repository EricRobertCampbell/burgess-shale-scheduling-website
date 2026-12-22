import { runDailyJobs } from "./runDaily.js";
import { closeDb } from "../db/client.js";
import { seedIfNeeded } from "../seed.js";

await seedIfNeeded();
const result = await runDailyJobs();
console.log(result);
await closeDb();
