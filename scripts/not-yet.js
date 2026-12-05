/**
 * Placeholder for root scripts whose real target arrives in a later phase.
 * Exits 0 so `npm run <script>` never breaks a chain before then.
 * Usage: node scripts/not-yet.js <script-name> <phase-number>
 */
const [scriptName = 'This script', phase = '?'] = process.argv.slice(2);

process.stdout.write(
  `${scriptName} is not implemented yet; it arrives in Phase ${phase} (see docs/IMPLEMENTATION_PLAN.md).\n`,
);
