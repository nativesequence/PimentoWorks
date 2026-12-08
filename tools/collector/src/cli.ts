import path from 'node:path';
import { collectProspectCheckup, slugify } from './collect.ts';

function parseArgs(argv: string[]): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) {
      out[key] = true;
    } else {
      out[key] = next;
      i++;
    }
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.name || !args.city || !args.keyword || !args.lat || !args.lng) {
    console.log(
      [
        'Pimento Works Stage 1A Lean Concierge Collector',
        '',
        'Usage:',
        '  npm run collect -- --name "Business Name" --city "Decatur, GA" --url "https://example.com" --keyword "ac repair near me" --lat 33.7748 --lng -84.2963',
        '',
        'Optional flags:',
        '  --budget 1.50          Max API budget cap in USD (default: 1.50)',
        '  --spacing 1.5          5x5 grid spacing in miles (default: 1.5)',
        '  --screenshots          Capture real mobile (390x844) & desktop (1440x900) screenshots',
        '  --skip-psi             Skip Google PageSpeed Insights API call',
        '  --out .local-runs/slug Custom output directory (always keep outside Git)'
      ].join('\n')
    );
    process.exit(args.help ? 0 : 1);
  }

  const businessName = String(args.name);
  const city = String(args.city);
  const slug = slugify(`${businessName}-${city}`);
  const outDir = args.out
    ? path.resolve(String(args.out))
    : path.resolve(process.cwd(), '.local-runs', slug);

  const startedAt = Date.now();
  const { report, reportPath } = await collectProspectCheckup({
    businessName,
    city,
    websiteUrl: args.url ? String(args.url) : undefined,
    primaryKeyword: String(args.keyword),
    lat: Number(args.lat),
    lng: Number(args.lng),
    budgetCapUsd: args.budget ? Number(args.budget) : undefined,
    spacingMiles: args.spacing ? Number(args.spacing) : 1.5,
    captureScreenshots: Boolean(args.screenshots),
    skipPageSpeed: Boolean(args['skip-psi']),
    outDir
  });

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(`\nCheckupReport v${report.schemaVersion} written to: ${reportPath}`);
  console.log(`Run ID: ${report.runId} | Duration: ${elapsedSec}s | API Spend: $${report.costLedger.totalSpentUsd.toFixed(4)} / $${report.costLedger.budgetCapUsd.toFixed(2)}`);
  console.log('Pillar Status:');
  for (const p of report.pillars) {
    console.log(`  - ${p.name}: [${p.status.toUpperCase()}] ${p.score !== null ? p.score + '/100' : 'N/A'} (${p.summary})`);
  }
  console.log('\nNext step: Manually review & redact report.json before uploading to private R2.');
}

main().catch((err) => {
  console.error('Collector failed:', err);
  process.exit(1);
});
