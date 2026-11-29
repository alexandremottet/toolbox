import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { addExtract, analyze, BUILTIN_REGISTRY, createEmptyAppData, enrich, pendingLookups } from '../src/index';
import { runLookups } from '@toolbox/merchant-lookup';
import { decodeOfx, parseOfx } from '@toolbox/ofx';

const online = process.argv.includes('--online');
const files = process.argv.slice(2).filter((a) => a !== '--online');
if (!files.length) {
  console.error('usage: pnpm analyze <extract.ofx> [...more.ofx]');
  process.exit(1);
}

let data = createEmptyAppData();
for (const f of files) {
  const { data: next, report } = addExtract(data, basename(f), parseOfx(decodeOfx(readFileSync(f))));
  data = next;
  console.log(`${basename(f)}: +${report.added} ops (${report.duplicates} duplicates)`);
}

if (online) {
  const todo = pendingLookups(enrich(data), data);
  console.log(`\nOnline lookup of ${todo.length} merchants…`);
  await runLookups(
    todo,
    (u) => fetch(u),
    (key, l) => {
      data.lookups[key] = l;
      if (l.status === 'found')
        console.log(`  ${l.query.padEnd(26)} -> ${l.name} ${l.naf ?? ''} ${l.domain ?? ''} ${l.logo ? 'logo' : ''}`);
    },
  );
  const st = Object.values(data.lookups).reduce<Record<string, number>>((m, l) => ((m[l.status] = (m[l.status] ?? 0) + 1), m), {});
  console.log('  status', st);
}

const ops = enrich(data);
const a = analyze(ops);
const eur = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

console.log(`\nPeriod ${a.from} -> ${a.to} (${a.months.length} months, ${a.count} ops)`);
console.log(`Self names: ${data.settings.selfNames.join(', ') || '(none detected)'}`);
console.log(`Income ${eur(a.income)} | Expenses ${eur(a.expenses)} | Net ${eur(a.net)} | Savings rate ${pct(a.savingsRate)}`);
console.log(`Internal transfers out ${eur(a.internalOut)} / in ${eur(a.internalIn)}`);
console.log('\nIncome by category');
for (const c of a.incomeByCategory)
  console.log(`  ${BUILTIN_REGISTRY.get(c.category).label.padEnd(28)} ${eur(c.total).padStart(14)}  ${c.count}`);
console.log('\nExpenses by category (% of income)');
for (const c of a.expensesByCategory)
  console.log(
    `  ${BUILTIN_REGISTRY.get(c.category).label.padEnd(28)} ${eur(c.total).padStart(14)}  ${pct(c.shareOfIncome).padStart(6)}  ${c.count}`,
  );
console.log('\nTop merchants');
for (const m of a.byMerchant.slice(0, 40))
  console.log(
    `  ${m.merchant.padEnd(32)} ${BUILTIN_REGISTRY.get(m.category).label.padEnd(26)} ${eur(m.total).padStart(12)}  ${String(m.count).padStart(4)}  ${m.domain ?? ''}`,
  );
const unbranded = ops.filter((o) => !o.brandId && o.category === 'other');
console.log(`\nUnclassified (other): ${unbranded.length}`);
for (const o of unbranded.slice(0, 40))
  console.log(`  ${o.date} ${String(o.amount).padStart(9)} ${o.kind.padEnd(12)} ${o.merchant} | ${o.name}`);
