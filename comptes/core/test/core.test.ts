import { describe, expect, it } from 'vitest';
import {
  addExtract,
  analyze,
  cleanMerchant,
  createEmptyAppData,
  enrich,
  matchBrand,
  mergeAppData,
  parseAppData,
  removeExtract,
  serializeAppData,
  transferCounterpart,
} from '../src/index';
import { parseOfx } from '@toolbox/ofx';

const trn = (id: string, date: string, amt: string, name: string, memo: string) =>
  `<STMTTRN>\n<TRNTYPE>OTHER\n<DTPOSTED>${date}\n<TRNAMT>${amt}\n<FITID>${id}\n<NAME>${name}\n<MEMO>${memo}\n</STMTTRN>`;

const ofx = (acct: string, trns: string[]) => `OFXHEADER:100
DATA:OFXSGML
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>EUR
<BANKACCTFROM><BANKID>16806<BRANCHID>00100<ACCTID>${acct}<ACCTTYPE>CHECKING</BANKACCTFROM>
<BANKTRANLIST><DTSTART>20260101<DTEND>20260331
${trns.join('\n')}
</BANKTRANLIST>
<LEDGERBAL><BALAMT>+100.00<DTASOF>20260331</LEDGERBAL>
</STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

const A = ofx('111', [
  trn('1', '20260105', '3000.00', 'ACME SAS SALAIRE', 'Virement en votre faveur ACME SAS SALAIRE JANVIER'),
  trn('2', '20260106', '-12.50', 'X1234 STARBUCKS PARIS 05/01', 'Paiement par carte X1234 STARBUCKS PARIS 05/01'),
  trn('3', '20260107', '-500.00', 'VIR INST vers JANE DOE', 'Virement émis VIR INST vers JANE DOE MADAME DOE JANE'),
  trn('4', '20260108', '-40.00', 'X1234 DELIVEROO 75009 PARI 07/01', 'Paiement par carte X1234 DELIVEROO 75009 PARI 07/01'),
  trn('5', '20260109', '10.00', 'CARTE X1234 DELIVEROO 08/01', 'Avoir CARTE X1234 DELIVEROO 08/01'),
  trn('6', '20260110', '-30.00', 'WEB John Smith', 'Virement émis WEB John Smith MADAME DOE JANE'),
]);
const B = ofx('111', [
  trn('6', '20260110', '-30.00', 'WEB John Smith', 'Virement émis WEB John Smith MADAME DOE JANE'),
  trn('7', '20260205', '-20.00', 'X1234 AU PAIN DORE Cl 04/02', 'Paiement par carte X1234 AU PAIN DORE Cl 04/02'),
]);

describe('ofx', () => {
  it('parses SGML statements', () => {
    const p = parseOfx(A);
    expect(p.accounts).toHaveLength(1);
    expect(p.accounts[0]!.operations).toHaveLength(6);
    expect(p.accounts[0]!.balance).toBe(100);
    expect(p.accounts[0]!.operations[1]).toMatchObject({ date: '2026-01-06', amount: -12.5 });
  });
});

describe('normalize', () => {
  it('cleans merchant names', () => {
    expect(cleanMerchant('X1234 AU PAIN DORE Cl 04/02').key).toBe('PAIN DORE');
    expect(cleanMerchant('X1234 FOURNIL ESPRIT CLERM 01/02').key).toBe('FOURNIL ESPRIT');
  });
  it('extracts transfer counterparts', () => {
    expect(transferCounterpart('VIR INST vers JANE DOE')).toBe('JANE DOE');
    expect(transferCounterpart('DE MONSIEUR DOE JOHN')).toBe('DOE JOHN');
    expect(transferCounterpart('MR JOHN SMITH VIREMENT DE')).toBe('JOHN SMITH');
  });
  it('matches brands behind card prefixes', () => {
    expect(matchBrand('X1234 STARBUCKS PARIS 05/01')?.id).toBe('starbucks');
    expect(matchBrand('X1234 JULES ROUBAIX 17/08')?.id).toBe('jules');
    expect(matchBrand('X1234 SPOTIFY P123 S')?.id).toBe('spotify');
    expect(matchBrand('X1234 UBER * EATS PENDING')?.id).toBe('uber-eats');
  });
});

const lcl = (trns: [id: string, date: string, amt: string, type: string, name: string, memo?: string][]) =>
  ofx(
    '222',
    trns.map(
      ([id, date, amt, type, name, memo = '']) =>
        `<STMTTRN>\n<TRNTYPE>${type}\n<DTPOSTED>${date}\n<TRNAMT>${amt}\n<FITID>${id}\n<NAME>${name}\n<MEMO>${memo}\n</STMTTRN>`,
    ),
  );

describe('labels without memo (LCL)', () => {
  const { data } = addExtract(
    createEmptyAppData(),
    'lcl.ofx',
    parseOfx(
      lcl([
        ['1', '20260105', '-622.23', 'DEBIT', 'PRET IMMOBILIER ECH 05/01/26'],
        ['2', '20260126', '-16.00', 'XFER', 'Total Incidents Fonctionnement'],
        ['3', '20260127', '-4.35', 'DEBIT', 'COTISATION MENSUELLE CARTE 4162'],
        ['4', '20260401', '-1.49', 'INT', 'INTERETS DEBITEURS AU 31 03 26'],
        ['5', '20260116', '-20.00', 'ATM', 'CB RETRAIT DU 15/01', 'CB RETRAIT DU 15/01'],
        ['6', '20260112', '-311.17', 'XFER', 'PRLV SEPA SDC MENESTREL'],
        ['7', '20260105', '-200.00', 'XFER', 'VIR.PERMANENT Livret A'],
        ['8', '20260703', '-16.25', 'XFER', 'PRLV SEPA SAVELYS'],
        ['9', '20260120', '-12.00', 'XFER', 'PRLV SEPA MEDIAPART by Adyen'],
        ['10', '20260420', '-12.00', 'XFER', 'PRLV SEPA MEDIAPART'],
        ['11', '20260105', '-6.00', 'XFER', 'PRLV SEPA ACTION CONTRE LA FAIM'],
        ['12', '20260106', '-42.37', 'XFER', 'PRLV SEPA ALS ACTION LOGEMENT S'],
        ['13', '20260125', '-6.00', 'XFER', 'PRLV SEPA SOME LOCAL SHOP'],
      ]),
    ),
  );
  const by = Object.fromEntries(enrich(data).map((o) => [o.fitId, o]));

  it('reads kind from NAME', () => {
    expect(by['1']).toMatchObject({ kind: 'loan', category: 'housing', merchant: 'Pret Immobilier' });
    expect(by['2']).toMatchObject({ kind: 'fee', category: 'bank-fees' });
    expect(by['2']!.brandId).toBeUndefined();
    expect(by['3']).toMatchObject({ kind: 'fee', category: 'bank-fees' });
    expect(by['4']).toMatchObject({ kind: 'interest', category: 'bank-fees' });
    expect(by['5']).toMatchObject({ kind: 'cash', category: 'cash' });
  });

  it('identifies direct debits behind PRLV SEPA', () => {
    expect(by['6']!.category).toBe('housing');
    expect(by['8']).toMatchObject({ brandId: 'savelys', category: 'utilities' });
    expect(by['9']!.merchantKey).toBe(by['10']!.merchantKey);
    expect(by['11']!.category).toBe('donations');
    expect(by['12']!.category).toBe('housing');
    expect(by['13']).toMatchObject({ merchantKey: 'M:SOME LOCAL SHOP', merchant: 'Some Local Shop' });
  });

  it('treats standing orders to savings as internal', () => {
    expect(transferCounterpart('VIR.PERMANENT Livret A')).toBe('LIVRET A');
    expect(by['7']!.category).toBe('internal');
  });

  it('migrates overrides keyed on the old PRLV label', () => {
    const saved = { ...data, overrides: { ...data.overrides, merchantCategory: { 'M:PRLV SEPA SOME LOCAL SHOP': 'leisure' as const } } };
    const ops = enrich(parseAppData(serializeAppData(saved)));
    expect(ops.find((o) => o.fitId === '13')!.category).toBe('leisure');
  });
});

describe('app data', () => {
  it('detects owner, classifies, nets refunds', () => {
    const { data } = addExtract(createEmptyAppData(), 'a.ofx', parseOfx(A));
    expect(data.settings.selfNames).toEqual(['DOE JANE']);
    const ops = enrich(data);
    const by = Object.fromEntries(ops.map((o) => [o.fitId, o]));
    expect(by['1']!.category).toBe('salary');
    expect(by['2']).toMatchObject({ category: 'restaurants', domain: 'starbucks.com' });
    expect(by['3']!.category).toBe('internal');
    expect(by['6']!.category).toBe('transfers-out');
    const a = analyze(ops);
    expect(a.income).toBe(3000);
    expect(a.expenses).toBe(12.5 + 40 - 10 + 30);
    expect(a.internalOut).toBe(500);
    expect(a.byMerchant.find((m) => m.brandId === 'deliveroo')?.total).toBe(30);
  });

  it('merges extracts, dedupes, hides and removes', () => {
    let { data } = addExtract(createEmptyAppData(), 'a.ofx', parseOfx(A));
    const r = addExtract(data, 'b.ofx', parseOfx(B));
    data = r.data;
    expect(r.report).toMatchObject({ added: 1, duplicates: 1 });
    expect(data.operations).toHaveLength(7);
    const [ea, eb] = data.extracts;
    data.extracts[0]!.hidden = true;
    const visible = enrich(data)
      .filter((o) => o.visible)
      .map((o) => o.fitId)
      .sort();
    expect(visible).toEqual(['6', '7']);
    const removed = removeExtract(data, eb!.id);
    expect(removed.operations).toHaveLength(6);
    expect(removed.extracts.map((e) => e.id)).toEqual([ea!.id]);
  });

  describe('overlapping extracts', () => {
    const month = (prefix: string, from: number, to: number, fitId = (d: number) => `${prefix}${d}`) =>
      ofx(
        '333',
        Array.from({ length: to - from + 1 }, (_, i) => {
          const d = from + i;
          const day = `202601${String(d).padStart(2, '0')}`;
          return trn(fitId(d), day, `-${d}.00`, `X1234 SHOP ${d}`, `Paiement par carte X1234 SHOP ${d}`);
        }),
      );
    const base = addExtract(createEmptyAppData(), 'jan.ofx', parseOfx(month('A', 1, 20))).data;

    it('trusts an overlap where every operation is found again', () => {
      const { report, data } = addExtract(base, 'next.ofx', parseOfx(month('A', 11, 30)));
      expect(report).toMatchObject({ added: 10, duplicates: 10, fitIdChanged: 0 });
      expect(report.overlaps).toEqual([
        expect.objectContaining({ from: '2026-01-11', to: '2026-01-20', expected: 10, matched: 10, confidence: 1 }),
      ]);
      expect(data.operations).toHaveLength(30);
    });

    it('skips known operations re-exported under a new FITID', () => {
      const { report, data } = addExtract(base, 'next.ofx', parseOfx(month('B', 11, 30)));
      expect(report).toMatchObject({ added: 10, duplicates: 10, fitIdChanged: 10 });
      expect(report.overlaps[0]!.confidence).toBe(1);
      expect(data.operations).toHaveLength(30);
    });

    it('keeps genuine same-day twins', () => {
      const twin = ofx('333', [trn('A5', '20260105', '-5.00', 'X1234 SHOP 5', 'x'), trn('Z5', '20260105', '-5.00', 'X1234 SHOP 5', 'x')]);
      const { report } = addExtract(base, 'twin.ofx', parseOfx(twin));
      expect(report).toMatchObject({ added: 1, duplicates: 1, fitIdChanged: 0 });
    });

    it('scores a mismatching overlap low', () => {
      const other = ofx(
        '333',
        Array.from({ length: 10 }, (_, i) => trn(`C${i}`, `202601${11 + i}`, '-99.00', `X1234 ELSEWHERE ${i}`, 'x')),
      );
      const [check] = addExtract(base, 'odd.ofx', parseOfx(other)).report.overlaps;
      expect(check).toMatchObject({ expected: 10, matched: 0, confidence: 0 });
    });

    it('reports nothing when dates do not overlap', () => {
      expect(addExtract(base, 'feb.ofx', parseOfx(month('A', 21, 31))).report.overlaps).toEqual([]);
    });
  });

  it('counts a late salary in the next month', () => {
    const late = ofx('444', [
      trn('s1', '20261023', '4000.00', 'ACME SAS SALAIRE', 'Virement en votre faveur ACME SAS SALAIRE'),
      trn('s2', '20261205', '4000.00', 'ACME SAS SALAIRE', 'Virement en votre faveur ACME SAS SALAIRE'),
      trn('d1', '20261110', '-400.00', 'X1234 DELIVEROO', 'Paiement par carte X1234 DELIVEROO'),
    ]);
    const { data } = addExtract(createEmptyAppData(), 'late.ofx', parseOfx(late));
    const nov = { from: '2026-11-01', to: '2026-11-30' };
    const by = Object.fromEntries(enrich(data).map((o) => [o.fitId, o]));
    expect(by['s1']).toMatchObject({ date: '2026-10-23', periodDate: '2026-11-01' });
    expect(by['s2']!.periodDate).toBe('2026-12-05');
    expect(analyze(enrich(data), nov)).toMatchObject({ income: 4000, expenses: 400 });
    expect(analyze(enrich(data), nov).expensesByCategory[0]!.shareOfIncome).toBe(0.1);
    data.settings.salaryNextMonthFromDay = 0;
    expect(analyze(enrich(data), nov).income).toBe(0);
  });

  it('round-trips export/import and merges saves', () => {
    const { data } = addExtract(createEmptyAppData(), 'a.ofx', parseOfx(A));
    data.overrides.merchantCategory['B:starbucks'] = 'leisure';
    const back = parseAppData(serializeAppData(data, { any: 1 }));
    expect(back.operations).toHaveLength(6);
    expect((back as unknown as { analysis?: unknown }).analysis).toBeUndefined();
    expect(enrich(back).find((o) => o.fitId === '2')!.category).toBe('leisure');
    const other = addExtract(createEmptyAppData(), 'b.ofx', parseOfx(B)).data;
    expect(mergeAppData(back, other).operations).toHaveLength(7);
    expect(() => parseAppData('{"format":"x"}')).toThrow();
  });
});
