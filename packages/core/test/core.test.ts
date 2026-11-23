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
import { parseOfx } from '@comptes/ofx';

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
