/** Raw transaction parsed from a bank extract. */
export interface RawOperation {
  fitId: string;
  date: string; // YYYY-MM-DD
  amount: number;
  name: string;
  memo: string;
  trnType: string;
}

export interface ParsedAccount {
  bankId: string;
  branchId: string;
  acctId: string;
  acctType: string;
  currency: string;
  balance?: number;
  balanceDate?: string;
  dtStart?: string;
  dtEnd?: string;
  operations: RawOperation[];
}

export interface ParsedExtract {
  serverDate?: string;
  accounts: ParsedAccount[];
}
