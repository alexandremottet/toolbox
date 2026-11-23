import { firstMatch, type Rule } from '@comptes/rules';
import type { ParsedAccount, ParsedExtract, RawOperation } from './types';

const ENCODING_RULES: Rule<string, string>[] = [
  { when: (h) => /encoding="[^"]+"/i.test(h), then: (h) => /encoding="([^"]+)"/i.exec(h)![1]!.toLowerCase() },
  { when: (h) => /CHARSET:\s*(1252|WINDOWS-1252)\b/i.test(h), then: 'windows-1252' },
  { when: (h) => /CHARSET:\s*\S*(8859-?1|LATIN)/i.test(h), then: 'iso-8859-1' },
  { when: (h) => /ENCODING:\s*USASCII/i.test(h), then: 'windows-1252' },
];

/** Decode extract bytes honoring the OFX CHARSET / XML encoding header. */
export function decodeOfx(bytes: Uint8Array): string {
  const head = new TextDecoder('ascii').decode(bytes.subarray(0, 600));
  const enc = firstMatch(ENCODING_RULES, head) ?? 'utf-8';
  try {
    return new TextDecoder(enc).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

const tag = (block: string, name: string): string | undefined => {
  const m = new RegExp(`<${name}>([^<\\r\\n]*)`, 'i').exec(block);
  return m?.[1]?.trim();
};

const blocks = (src: string, name: string): string[] => {
  const re = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, 'gi');
  return [...src.matchAll(re)].map((m) => m[1] ?? '');
};

const ofxDate = (v?: string): string | undefined => {
  if (!v || v.length < 8) return undefined;
  return `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;
};

const amount = (v?: string): number => Number((v ?? '0').replace(',', '.').replace(/\s/g, ''));

const fallbackId = (o: Omit<RawOperation, 'fitId'>): string => {
  let h = 2166136261;
  for (const c of `${o.date}|${o.amount}|${o.name}|${o.memo}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return `h${(h >>> 0).toString(36)}`;
};

function parseStatement(stmt: string, ccard: boolean): ParsedAccount {
  const from = blocks(stmt, ccard ? 'CCACCTFROM' : 'BANKACCTFROM')[0] ?? '';
  const list = blocks(stmt, 'BANKTRANLIST')[0] ?? stmt;
  const bal = blocks(stmt, 'LEDGERBAL')[0];
  const seen = new Map<string, number>();
  const operations = blocks(list, 'STMTTRN').map((t): RawOperation => {
    const base = {
      date: ofxDate(tag(t, 'DTPOSTED')) ?? '1970-01-01',
      amount: amount(tag(t, 'TRNAMT')),
      name: (tag(t, 'NAME') ?? tag(t, 'PAYEE') ?? '').replace(/\s+/g, ' '),
      memo: (tag(t, 'MEMO') ?? '').replace(/\s+/g, ' '),
      trnType: tag(t, 'TRNTYPE') ?? 'OTHER',
    };
    let fitId = tag(t, 'FITID') || fallbackId(base);
    const n = seen.get(fitId) ?? 0;
    seen.set(fitId, n + 1);
    if (n > 0) fitId = `${fitId}#${n}`;
    return { fitId, ...base };
  });
  return {
    bankId: tag(from, 'BANKID') ?? (ccard ? 'CARD' : 'UNKNOWN'),
    branchId: tag(from, 'BRANCHID') ?? '',
    acctId: tag(from, 'ACCTID') ?? 'UNKNOWN',
    acctType: ccard ? 'CREDITCARD' : (tag(from, 'ACCTTYPE') ?? 'CHECKING'),
    currency: tag(stmt, 'CURDEF') ?? 'EUR',
    balance: bal ? amount(tag(bal, 'BALAMT')) : undefined,
    balanceDate: bal ? ofxDate(tag(bal, 'DTASOF')) : undefined,
    dtStart: ofxDate(tag(list, 'DTSTART')),
    dtEnd: ofxDate(tag(list, 'DTEND')),
    operations,
  };
}

/** Parse OFX 1.x (SGML) or 2.x (XML) bank and credit-card statements. */
export function parseOfx(text: string): ParsedExtract {
  if (!/<OFX>/i.test(text)) throw new Error('Not an OFX file');
  const accounts = [
    ...blocks(text, 'STMTRS').map((s) => parseStatement(s, false)),
    ...blocks(text, 'CCSTMTRS').map((s) => parseStatement(s, true)),
  ];
  if (!accounts.length) throw new Error('No statement found in OFX file');
  return { serverDate: ofxDate(tag(text, 'DTSERVER')), accounts };
}
