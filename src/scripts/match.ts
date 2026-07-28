import "dotenv/config";
import { runMatch } from "../agent/runMatch.js";
import { pool } from "../db/pool.js";

/** Usage: npm run match -- <offer-id> */
async function main() {
  const offerId = process.argv[2];
  if (!offerId) {
    console.error("Usage: npm run match -- <offer-id>");
    process.exit(1);
  }

  const result = await runMatch(offerId);
  console.log(`Score : ${result.score}/100`);
  console.log("Detail :", result.scoreBreakdown);
  if (result.pitch) {
    console.log("\nAccroche :\n" + result.pitch);
  } else {
    console.log("\n(score sous le seuil, pas d'accroche generee)");
  }
  console.log("\nLog agent :", JSON.stringify(result.log, null, 2));

  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
