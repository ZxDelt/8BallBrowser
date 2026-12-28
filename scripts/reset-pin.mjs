// Forgotten PIN: removes it so a new one can be created in Setup. Sessions and earnings are not touched.
import { liveDb, localDb } from "./databases.mjs";

const live = process.argv.includes("--live");
await (live ? liveDb() : localDb()).batch(["DELETE FROM owner", "DELETE FROM owner_unlocks"], "write");
console.log(`PIN removed from the ${live ? "live" : "local"} app. Open Setup now and create a new one.`);
