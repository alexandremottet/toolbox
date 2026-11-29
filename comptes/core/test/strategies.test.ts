import { describe, expect, it } from 'vitest';
import { addExtract, analyze, categoryFromNaf, createCategoryRegistry, createEmptyAppData, enrich, normalizeAppData } from '../src/index';
import { parseOfx } from '@toolbox/ofx';

const ofx = (trns: [string, string, string, string, string][]) => `<OFX><STMTRS><CURDEF>EUR
<BANKACCTFROM><BANKID>30004<BRANCHID>1<ACCTID>999<ACCTTYPE>CHECKING</BANKACCTFROM>
<BANKTRANLIST>${trns
  .map(([id, d, a, n, m]) => `<STMTTRN><TRNTYPE>OTHER<DTPOSTED>${d}<TRNAMT>${a}<FITID>${id}<NAME>${n}<MEMO>${m}</STMTTRN>`)
  .join('\n')}</BANKTRANLIST></STMTRS></OFX>`;

const respond = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('NAF', () => {
  it('maps NAF codes most specific first', () => {
    expect(categoryFromNaf('10.71C')).toBe('bakery');
    expect(categoryFromNaf('47.11F')).toBe('groceries');
    expect(categoryFromNaf('47.64Z')).toBe('clothing');
    expect(categoryFromNaf('47.99A')).toBe('shopping');
    expect(categoryFromNaf('99.99Z')).toBeUndefined();
  });
});

describe('sub-labels and custom categories', () => {
  const file = ofx([
    ['1', '20260105', '3000', 'ACME SAS', 'Virement en votre faveur ACME SAS SALAIRE'],
    ['2', '20260116', '-118', 'DIRECTION GENERALE DES FINANCES', 'Prélèvement DIRECTION GENERALE DES FINANCES IMPOT TF'],
    ['3', '20260117', '-900', 'DIRECTION GENERALE DES FINANCES', 'Prélèvement DGFIP SOLDE IMPOT REVENUS 2024'],
    ['4', '20260118', '-175', 'WEB Atelier Partage', 'Virement émis WEB Atelier Partage'],
  ]);
  it('labels taxes and supports custom categories + op sub-label overrides', () => {
    const { data } = addExtract(createEmptyAppData(), 'x.ofx', parseOfx(file));
    data.customCategories.push({ id: 'custom:atelier', label: 'Atelier', color: '#000', icon: 'Hammer', group: 'expense' });
    data.overrides.merchantCategory['P:ATELIER PARTAGE'] = 'custom:atelier';
    const ops = enrich(data);
    const by = Object.fromEntries(ops.map((o) => [o.fitId, o]));
    expect(by['2']!.subLabel).toBe('Taxe foncière');
    expect(by['3']!.subLabel).toBe('Impôt sur le revenu');
    expect(by['4']!.category).toBe('custom:atelier');
    const a = analyze(ops, {}, createCategoryRegistry(data.customCategories));
    expect(a.expensesByCategory.find((c) => c.category === 'custom:atelier')?.total).toBe(175);
    expect(a.expensesByCategory.find((c) => c.category === 'taxes')?.subLabels.map((s) => s.label)).toEqual([
      'Impôt sur le revenu',
      'Taxe foncière',
    ]);
  });
  it('ignores overrides pointing to deleted custom categories', () => {
    const { data } = addExtract(createEmptyAppData(), 'x.ofx', parseOfx(file));
    data.overrides.merchantCategory['P:ATELIER PARTAGE'] = 'custom:gone';
    expect(enrich(data).find((o) => o.fitId === '4')!.category).toBe('transfers-out');
  });
  it('fills new fields on old saves', () => {
    const old = { ...createEmptyAppData() } as Partial<ReturnType<typeof createEmptyAppData>>;
    delete old.subLabelRules;
    delete old.customCategories;
    const n = normalizeAppData(old);
    expect(n.subLabelRules.length).toBeGreaterThan(0);
    expect(n.customCategories).toEqual([]);
  });
});

describe('recurring checks and online results', () => {
  const file = ofx([
    ['1', '20260105', '-175', 'CHEQUE 1234567', 'CHEQUE 1234567'],
    ['2', '20260205', '-175', 'CHEQUE 1234568', 'CHEQUE 1234568'],
    ['3', '20260210', '-42', 'CHEQUE 1234569', 'CHEQUE 1234569'],
    ['4', '20260211', '-8', 'X1234 BOUL PAUL 10/02', 'Paiement par carte X1234 BOUL PAUL 10/02'],
  ]);
  it('groups checks of the same amount so they can be named and categorised', () => {
    const { data } = addExtract(createEmptyAppData(), 'x.ofx', parseOfx(file));
    data.overrides.merchantLabel['CHK:-17500'] = 'Atelier';
    data.overrides.merchantCategory['CHK:-17500'] = 'leisure';
    const by = Object.fromEntries(enrich(data).map((o) => [o.fitId, o]));
    expect(by['1']).toMatchObject({ merchantKey: 'CHK:-17500', merchant: 'Atelier', category: 'leisure' });
    expect(by['2']!.merchantKey).toBe('CHK:-17500');
    expect(by['3']).toMatchObject({ merchantKey: 'CHECKS', category: 'cash' });
  });
  it('uses online NAF activity and logo', () => {
    const { data } = addExtract(createEmptyAppData(), 'x.ofx', parseOfx(file));
    data.lookups['M:BOUL PAUL'] = {
      query: 'BOUL PAUL',
      status: 'found',
      name: 'Paul',
      naf: '10.71C',
      logo: 'paul.png',
      sources: ['r'],
      fetchedAt: '',
      version: 3,
    };
    const op = enrich(data).find((o) => o.fitId === '4')!;
    expect(op).toMatchObject({ merchant: 'Paul', category: 'bakery', logo: { kind: 'url', value: 'paul.png', source: 'auto' } });
  });
});
