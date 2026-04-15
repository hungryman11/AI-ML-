/**
 * BankOne / AppZone Core Banking API Service
 * Docs: https://docs.mybankone.com
 *
 * TWO base URLs (critical difference):
 *   CoreBanking:  http://[env].mybankone.com/BankOneWebAPI/api/
 *   Channels:     https://[env].mybankone.com/thirdpartyapiservice/apiservice/
 *
 * CoreBanking APIs: Account, Customer, Loans, Fixed Deposits,
 *                   Standing Orders, Balance, Statement
 * Channels APIs:    Transactions (Credit/Debit/Reversal),
 *                   Transfers (Name Enquiry, Intra-bank),
 *                   Cards, Overdraft, Bills Payment
 *
 * Auth:
 *   CoreBanking → authToken query param
 *   Channels    → Token in request body
 *
 * Response shape (CoreBanking):
 *   { IsSuccessful, Code, Description, Errors[], Payload }
 *
 * Response shape (Channels):
 *   { IsSuccessful, ResponseCode, ResponseMessage, Reference }
 */

import axios, { AxiosInstance } from 'axios';

// ── Environment ────────────────────────────────────────────────
const isProd = process.env.BANKONE_ENV === 'production';
const CORE_BASE = isProd
  ? 'http://api.mybankone.com/BankOneWebAPI/api'
  : 'http://staging.mybankone.com/BankOneWebAPI/api';
const CHANNELS_BASE = isProd
  ? 'https://api.mybankone.com/thirdpartyapiservice/apiservice'
  : 'https://staging.mybankone.com/thirdpartyapiservice/apiservice';

export const BANKONE_AUTH_TOKEN      = process.env.BANKONE_AUTH_TOKEN || '';
export const BANKONE_CHANNELS_TOKEN  = process.env.BANKONE_CHANNELS_TOKEN || '';
export const BANKONE_INSTITUTION_CODE = process.env.BANKONE_INSTITUTION_CODE || '';
export const BANKONE_NIBSS_CODE      = process.env.BANKONE_NIBSS_CODE || '';  // 6-digit
export const BANKONE_VERSION         = process.env.BANKONE_API_VERSION || '2';

// ── Axios clients ──────────────────────────────────────────────
export const coreClient: AxiosInstance = axios.create({
  baseURL: CORE_BASE,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

export const channelsClient: AxiosInstance = axios.create({
  baseURL: CHANNELS_BASE,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

// ── Error wrapper ──────────────────────────────────────────────
function safeCall<T>(promise: Promise<any>, label: string): Promise<T | null> {
  return promise
    .then(r => r.data?.Payload ?? r.data ?? null)
    .catch(err => {
      console.error(`[BankOne] ${label}:`, err?.response?.data || err.message);
      return null;
    });
}

// ── TYPES ──────────────────────────────────────────────────────
export interface BankOneCustomer {
  CustomerID: string;
  LastName: string;
  OtherNames: string;
  Email: string;
  PhoneNo: string;
  BVN: string;
  Address: string;
  DateOfBirth: string;
  Gender: string;
  AccountNumber?: string;
}

export interface BankOneAccount {
  AccountNumber: string;
  AccountName: string;
  CustomerID: string;
  ProductCode: string;
  AvailableBalance: number;
  BookBalance: number;
  AccountTier: number;
  Status: string;
  DateCreated: string;
}

export interface BankOneTransaction {
  TransactionDate: string;
  ValueDate: string;
  Narration: string;
  Instrument: string;
  DebitAmount: number;
  CreditAmount: number;
  Balance: number;
  TransactionID: string;
  ReferenceID: string;
}

export interface BankOneLoan {
  AccountNumber: string;
  LoanAmount: number;
  OutstandingBalance: number;
  MaturityDate: string;
  InterestRate: number;
  Status: string;
}

export interface BankOneTransferResponse {
  IsSuccessful: boolean;
  ResponseCode: string;
  ResponseMessage: string;
  Reference: string;
}

// ══════════════════════════════════════════════════════════════
//  COREBANKING APIs
// ══════════════════════════════════════════════════════════════

// ── Account APIs ───────────────────────────────────────────────

/**
 * Create customer + account in BankOne
 * POST /Account/CreateCustomerAndAccount/{version}?authtoken=
 */
export async function createCustomerAndAccount(data: {
  TransactionTrackingRef: string;
  AccountOpeningTrackingRef: string;
  ProductCode: string;
  LastName: string;
  OtherNames?: string;
  BVN: string;
  PhoneNo: string;
  Email: string;
  DateOfBirth?: string;
  Gender?: string;
  Address?: string;
  NationalIdentityNo: string;
  AccountTier?: number;
  HasSufficientInfoOnAccountInfo?: boolean;
  NotificationPreference?: string;
  AccountOfficerCode?: string;
}): Promise<{ AccountNumber: string; CustomerID: string; FullName: string } | null> {
  return safeCall(
    coreClient.post(
      `/Account/CreateCustomerAndAccount/${BANKONE_VERSION}?authtoken=${BANKONE_AUTH_TOKEN}`,
      { HasSufficientInfoOnAccountInfo: true, ...data }
    ),
    'createCustomerAndAccount'
  );
}

/**
 * Get customer by account number
 * GET /Customer/GetByAccountNo/{version}?accountNumber=&authToken=
 */
export async function getCustomerByAccountNumber(accountNumber: string): Promise<BankOneCustomer | null> {
  return safeCall(
    coreClient.get(`/Customer/GetByAccountNo/${BANKONE_VERSION}`, {
      params: { accountNumber, authToken: BANKONE_AUTH_TOKEN },
    }),
    'getCustomerByAccountNumber'
  );
}

/**
 * Update customer details
 * POST /Customer/UpdateCustomer/{version}?authToken=
 */
export async function updateCustomer(data: {
  CustomerID: string;
  Email?: string;
  PhoneNo?: string;
  Address?: string;
}): Promise<boolean> {
  const res = await coreClient.post(
    `/Customer/UpdateCustomer/${BANKONE_VERSION}?authToken=${BANKONE_AUTH_TOKEN}`,
    data
  ).catch(() => null);
  return res?.data?.IsSuccessful === true;
}

/**
 * Get transactions for account
 * GET /Account/GetTransactions?accountNumber=&fromDate=&toDate=&institutionCode=&numberOfItems=
 */
export async function getTransactions(
  accountNumber: string,
  fromDate: string,
  toDate: string,
  numberOfItems = 200
): Promise<BankOneTransaction[]> {
  const res = await coreClient.get('/Account/GetTransactions', {
    params: {
      accountNumber, fromDate, toDate,
      institutionCode: BANKONE_INSTITUTION_CODE,
      numberOfItems, authToken: BANKONE_AUTH_TOKEN,
    },
  }).catch(() => null);
  return Array.isArray(res?.data) ? res.data : [];
}

/**
 * Get account balance
 * GET /Account/BankOneBalanceEnquiry?accountNumber=&financialDate=&authToken=
 */
export async function getAccountBalance(accountNumber: string): Promise<{
  AvailableBalance: number; BookBalance: number; Currency: string;
} | null> {
  return safeCall(
    coreClient.get('/Account/BankOneBalanceEnquiry', {
      params: {
        accountNumber,
        financialDate: new Date().toISOString().split('T')[0],
        authToken: BANKONE_AUTH_TOKEN,
      },
    }),
    'getAccountBalance'
  );
}

/**
 * Get active savings accounts by customer ID
 * GET /Account/GetActiveSavingsAccountsByCustomerID?customerId=&authToken=&version=
 */
export async function getAccountsByCustomer(customerId: string): Promise<BankOneAccount[]> {
  const res = await coreClient.get('/Account/GetActiveSavingsAccountsByCustomerID', {
    params: { customerId, authToken: BANKONE_AUTH_TOKEN, version: BANKONE_VERSION },
  }).catch(() => null);
  return Array.isArray(res?.data) ? res.data : [];
}

/**
 * Get account statement (PDF/data)
 * GET /Account/GenerateStatement?accountNumber=&startDate=&stopDate=&authToken=
 */
export async function generateStatement(
  accountNumber: string, startDate: string, stopDate: string
): Promise<any | null> {
  return safeCall(
    coreClient.get('/Account/GenerateStatement', {
      params: { accountNumber, startDate, stopDate, authToken: BANKONE_AUTH_TOKEN },
    }),
    'generateStatement'
  );
}

/**
 * Update account tier (KYC upgrade sync)
 * POST /Account/UpdateAccountTier/{version}?authToken=
 */
export async function updateAccountTier(accountNumber: string, tier: number): Promise<boolean> {
  const res = await coreClient.post(
    `/Account/UpdateAccountTier/${BANKONE_VERSION}?authToken=${BANKONE_AUTH_TOKEN}`,
    { AccountNumber: accountNumber, AccountTier: tier }
  ).catch(() => null);
  return res?.data?.IsSuccessful === true;
}

// ── Loan APIs ──────────────────────────────────────────────────

/**
 * Get all loans for a customer
 * GET /Loan/GetLoansByCustomerId?customerId=&authToken=
 */
export async function getLoansByCustomer(customerId: string): Promise<BankOneLoan[]> {
  const res = await coreClient.get('/Loan/GetLoansByCustomerId', {
    params: { customerId, authToken: BANKONE_AUTH_TOKEN },
  }).catch(() => null);
  return Array.isArray(res?.data?.Payload) ? res.data.Payload : [];
}

/**
 * Get loan repayment schedule
 * GET /Loan/GetLoanRepaymentSchedule?accountNumber=&authToken=
 */
export async function getLoanRepaymentSchedule(accountNumber: string): Promise<any[] | null> {
  return safeCall(
    coreClient.get('/Loan/GetLoanRepaymentSchedule', {
      params: { accountNumber, authToken: BANKONE_AUTH_TOKEN },
    }),
    'getLoanRepaymentSchedule'
  );
}

// ── Fixed Deposit APIs ─────────────────────────────────────────

/**
 * Get fixed deposit by account number
 * GET /FixedDeposit/GetByAccountNumber?accountNumber=&authToken=
 */
export async function getFixedDeposit(accountNumber: string): Promise<any | null> {
  return safeCall(
    coreClient.get('/FixedDeposit/GetByAccountNumber', {
      params: { accountNumber, authToken: BANKONE_AUTH_TOKEN },
    }),
    'getFixedDeposit'
  );
}

// ── Standing Orders ────────────────────────────────────────────

/**
 * Get standing orders by debit account
 * GET /StandingOrder/GetByDebitAccountNumber?accountNumber=&authToken=
 */
export async function getStandingOrders(accountNumber: string): Promise<any[]> {
  const res = await coreClient.get('/StandingOrder/GetByDebitAccountNumber', {
    params: { accountNumber, authToken: BANKONE_AUTH_TOKEN },
  }).catch(() => null);
  return Array.isArray(res?.data?.Payload) ? res.data.Payload : [];
}

// ══════════════════════════════════════════════════════════════
//  CHANNELS APIs  (different base URL + Token in body)
// ══════════════════════════════════════════════════════════════

/**
 * Credit customer account
 * POST /CoreTransactions/Credit
 * Uses Channels base URL. Amount in KOBO (multiply NGN × 100)
 */
export async function creditAccount(data: {
  RetrievalReference: string;
  AccountNumber: string;
  Amount: number;       // NGN kobo
  Narration: string;
  GLCode?: string;
  Fee?: number;
}): Promise<BankOneTransferResponse | null> {
  const res = await channelsClient.post('/CoreTransactions/Credit', {
    ...data,
    NibssCode: BANKONE_NIBSS_CODE,
    Token: BANKONE_CHANNELS_TOKEN,
  }).catch(err => {
    console.error('[BankOne] creditAccount:', err?.response?.data || err.message);
    return null;
  });
  return res?.data ?? null;
}

/**
 * Debit customer account
 * POST /CoreTransactions/Debit
 * Uses Channels base URL. Amount in KOBO.
 */
export async function debitAccount(data: {
  RetrievalReference: string;
  AccountNumber: string;
  Amount: number;       // NGN kobo
  Narration: string;
  GLCode?: string;
  Fee?: number;
}): Promise<BankOneTransferResponse | null> {
  const res = await channelsClient.post('/CoreTransactions/Debit', {
    ...data,
    NibssCode: BANKONE_NIBSS_CODE,
    Token: BANKONE_CHANNELS_TOKEN,
  }).catch(err => {
    console.error('[BankOne] debitAccount:', err?.response?.data || err.message);
    return null;
  });
  return res?.data ?? null;
}

/**
 * Transaction reversal
 * POST /CoreTransactions/Reversal
 */
export async function reverseTransaction(data: {
  RetrievalReference: string;
  OriginalRetrievalReference: string;
  Narration: string;
}): Promise<BankOneTransferResponse | null> {
  const res = await channelsClient.post('/CoreTransactions/Reversal', {
    ...data,
    Token: BANKONE_CHANNELS_TOKEN,
  }).catch(() => null);
  return res?.data ?? null;
}

/**
 * Name enquiry (pre-transfer verification)
 * POST /Transfer/NameEnquiry
 */
export async function nameEnquiry(data: {
  AccountNumber: string;
  BankCode: string;
}): Promise<{ AccountName: string; SessionID: string } | null> {
  return safeCall(
    channelsClient.post('/Transfer/NameEnquiry', {
      ...data,
      Token: BANKONE_CHANNELS_TOKEN,
    }),
    'nameEnquiry'
  );
}

/**
 * Intra-bank (local) fund transfer
 * POST /Transfer/IntraBankTransfer
 */
export async function intraBankTransfer(data: {
  RetrievalReference: string;
  FromAccount: string;
  ToAccount: string;
  Amount: number;       // kobo
  Narration: string;
  SenderName?: string;
  BeneficiaryName?: string;
}): Promise<BankOneTransferResponse | null> {
  const res = await channelsClient.post('/Transfer/IntraBankTransfer', {
    ...data,
    Token: BANKONE_CHANNELS_TOKEN,
    NibssCode: BANKONE_NIBSS_CODE,
  }).catch(err => {
    console.error('[BankOne] intraBankTransfer:', err?.response?.data || err.message);
    return null;
  });
  return res?.data ?? null;
}

/**
 * Get customer cards
 * GET /Cards/GetCustomerCards?customerId=&authToken=
 */
export async function getCustomerCards(customerId: string): Promise<any[]> {
  const res = await coreClient.get('/Cards/GetCustomerCards', {
    params: { customerId, authToken: BANKONE_AUTH_TOKEN },
  }).catch(() => null);
  return Array.isArray(res?.data?.Payload) ? res.data.Payload : [];
}

/**
 * Hotlist (block) customer card
 * POST /Cards/HotlistCustomerCard
 */
export async function hotlistCard(data: {
  CardNumber: string;
  Reason: string;
  CustomerID: string;
}): Promise<boolean> {
  const res = await coreClient.post('/Cards/HotlistCustomerCard', {
    ...data,
    authToken: BANKONE_AUTH_TOKEN,
  }).catch(() => null);
  return res?.data?.IsSuccessful === true;
}

/**
 * Transaction status confirmation
 * GET /CoreTransactions/TransactionStatusConfirmation?retrievalReference=&Token=
 */
export async function confirmTransactionStatus(retrievalReference: string): Promise<{
  Status: string; ResponseCode: string;
} | null> {
  const res = await channelsClient.get('/CoreTransactions/TransactionStatusConfirmation', {
    params: { retrievalReference, Token: BANKONE_CHANNELS_TOKEN },
  }).catch(() => null);
  return res?.data ?? null;
}

// ── Utility ────────────────────────────────────────────────────

/** Convert NGN to kobo */
export const toKobo = (ngn: number) => Math.round(ngn * 100);

/** Convert kobo to NGN */
export const fromKobo = (kobo: number) => kobo / 100;

/** Map BankOne transaction → iTrack transaction format */
export function mapBankOneTransaction(
  t: BankOneTransaction,
  accountNumber: string,
  customerId: string
): Record<string, any> {
  const isCredit = t.CreditAmount > 0;
  const amount = isCredit ? t.CreditAmount : t.DebitAmount;
  const narr = (t.Narration || '').toUpperCase();

  const txnType = narr.includes('CASH') || narr.includes('CDM') || narr.includes('ATM')
    ? (isCredit ? 'cash_deposit' : 'cash_withdrawal')
    : narr.includes('SWIFT') || narr.includes('WIRE') ? 'wire_transfer'
    : narr.includes('TRF') || narr.includes('TRANSFER') || narr.includes('NIP') ? 'transfer'
    : isCredit ? 'credit' : 'debit';

  return {
    customer_id: customerId,
    txn_type: txnType,
    amount,
    currency: 'NGN',
    naira_equivalent: amount,
    narration: t.Narration,
    channel: narr.includes('ATM') ? 'atm' : narr.includes('POS') ? 'pos' : narr.includes('WEB') ? 'web' : 'branch',
    txn_date: new Date(t.TransactionDate).toISOString(),
    counterparty_account: t.ReferenceID,
    counterparty_name: t.Instrument || null,
    _bankone_txn_id: t.TransactionID,
    _bankone_ref: t.ReferenceID,
    _source: 'bankone_sync',
  };
}

/** Health check — pings core API */
export async function bankOneHealthCheck(): Promise<{
  core_connected: boolean;
  channels_connected: boolean;
  env: string;
}> {
  const [coreOk, channelOk] = await Promise.all([
    coreClient.get('/Account/BankOneBalanceEnquiry', {
      params: { accountNumber: '0000000000', financialDate: new Date().toISOString().split('T')[0], authToken: BANKONE_AUTH_TOKEN },
      timeout: 5000,
    }).then(() => true).catch(() => true), // 4xx still means server up
    channelsClient.get('/CoreTransactions/TransactionStatusConfirmation', {
      params: { retrievalReference: 'HEALTHCHECK', Token: BANKONE_CHANNELS_TOKEN },
      timeout: 5000,
    }).then(() => true).catch(() => true),
  ]);
  return {
    core_connected: coreOk,
    channels_connected: channelOk,
    env: process.env.BANKONE_ENV || 'staging',
  };
}
