import { addExtract, createEmptyAppData, type AppData } from '@toolbox/comptes-core';
import { parseOfx } from '@toolbox/ofx';

type Trn = [date: string, amount: string, name: string, memo: string];

const MERCHANTS: [name: string, amount: string][] = [
  ['X1234 STARBUCKS PARIS', '-4.80'],
  ['X1234 SPOTIFY', '-11.99'],
  ['X1234 CARREFOUR MARKET', '-62.40'],
  ['X1234 BOULANGERIE DU COIN', '-6.20'],
  ['X1234 PHARMACIE CENTRALE', '-18.90'],
];

/** Synthetic year of operations: salary, card payments, recurring and one-off checks, taxes. */
export function fixtureOfx(months = 12): string {
  const trns: Trn[] = [];
  for (let m = 1; m <= months; m++) {
    const mm = String(m).padStart(2, '0');
    trns.push([`2026${mm}02`, '3200.00', 'ACME SAS SALAIRE', 'Virement en votre faveur ACME SAS SALAIRE']);
    trns.push([`2026${mm}05`, '-175.00', `CHEQUE 10000${mm}`, `CHEQUE 10000${mm}`]);
    trns.push([`2026${mm}15`, '-118.00', 'DIRECTION GENERALE DES FINANCES', 'Prélèvement DIRECTION GENERALE DES FINANCES IMPOT TF']);
    MERCHANTS.forEach(([name, amount], i) =>
      trns.push([`2026${mm}${String(10 + i).padStart(2, '0')}`, amount, name, `Paiement par carte ${name}`]),
    );
  }
  trns.push(['20260320', '-42.00', 'CHEQUE 2000001', 'CHEQUE 2000001']);
  const body = trns
    .map(([d, a, n, memo], i) => `<STMTTRN><TRNTYPE>OTHER<DTPOSTED>${d}<TRNAMT>${a}<FITID>F${i}<NAME>${n}<MEMO>${memo}</STMTTRN>`)
    .join('\n');
  return `<OFX><STMTRS><CURDEF>EUR<BANKACCTFROM><BANKID>16806<BRANCHID>1<ACCTID>111<ACCTTYPE>CHECKING</BANKACCTFROM>
<BANKTRANLIST>${body}</BANKTRANLIST></STMTRS></OFX>`;
}

/** App data as the app would have saved it, with online lookups off so tests never hit the network. */
export function fixtureData(months = 12): AppData {
  const { data } = addExtract(createEmptyAppData(), 'fixture.ofx', parseOfx(fixtureOfx(months)));
  data.settings.onlineLookup = false;
  data.settings.logoProvider = 'off';
  return data;
}
