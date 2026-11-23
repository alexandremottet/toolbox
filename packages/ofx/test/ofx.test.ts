import { describe, expect, it } from 'vitest';
import { decodeOfx, parseOfx } from '../src/index';

const sgml = `OFXHEADER:100
CHARSET:1252
<OFX><CREDITCARDMSGSRSV1><CCSTMTRS><CURDEF>EUR<CCACCTFROM><ACCTID>4970</CCACCTFROM>
<BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20260105120000<TRNAMT>-4,50<FITID>A<NAME>CAF\xc9</STMTTRN>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20260106<TRNAMT>-1.00<FITID>A<NAME>BIS</STMTTRN></BANKTRANLIST></CCSTMTRS></CREDITCARDMSGSRSV1></OFX>`;

describe('ofx', () => {
  it('decodes windows-1252, parses card statements and disambiguates duplicate FITIDs', () => {
    const bytes = Uint8Array.from([...sgml].map((c) => c.charCodeAt(0)));
    const [acct] = parseOfx(decodeOfx(bytes)).accounts;
    expect(acct!.acctId).toBe('4970');
    expect(acct!.operations.map((o) => [o.fitId, o.date, o.amount, o.name])).toEqual([
      ['A', '2026-01-05', -4.5, 'CAFÉ'],
      ['A#1', '2026-01-06', -1, 'BIS'],
    ]);
  });
});
