/**
 * Phase 7 — BankOne Customer & Account Management
 *
 * Bridges iTrack KYC data ↔ BankOne core banking:
 * - Push new KYC-approved customers to BankOne (create account)
 * - Sync KYC tier upgrades to BankOne account tier
 * - Pull live balances, loans, statements on demand
 * - Initiate intra-bank transfers (compliance holds)
 * - Name enquiry before transfers
 * - Card management (view, hotlist)
 * - Loan portfolio visibility
 * - Transaction sync with full risk scoring
 */

import { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { query } from '../config/db';
import { AuthRequest } from '../middleware/auth';
import * as bankOne from '../services/bankOneService';
import { createTransaction } from './tmsController';

const generateRef = () =>
  `TRK-${Date.now()}-${Math.floor(Math.random() * 9999).toString().padStart(4, '0')}`;

// ── 1. Push KYC-approved customer to BankOne ──────────────────
export const pushCustomerToBankOne = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { product_code, account_officer_code } = req.body;

    const custRes = await query(
      `SELECT * FROM customers WHERE id=$1 OR customer_ref=$1`,
      [id]
    );
    if (!custRes.rows.length)
      return res.status(404).json({ success: false, message: 'Customer not found' });

    const c = custRes.rows[0];
    if (c.kyc_status !== 'approved')
      return res.status(400).json({ success: false, message: 'Customer must be KYC-approved before creating BankOne account' });

    const tierMap: Record<string, number> = { tier1: 1, tier2: 2, tier3: 3 };

    const result = await bankOne.createCustomerAndAccount({
      TransactionTrackingRef: generateRef(),
      AccountOpeningTrackingRef: generateRef(),
      ProductCode: product_code || process.env.BANKONE_DEFAULT_PRODUCT_CODE || 'SB001',
      LastName: c.last_name || c.company_name || 'Unknown',
      OtherNames: c.customer_type === 'individual'
        ? `${c.first_name || ''} ${c.middle_name || ''}`.trim()
        : undefined,
      BVN: c.bvn || '',
      NationalIdentityNo: c.nin || '',
      PhoneNo: c.phone,
      Email: c.email || '',
      DateOfBirth: c.date_of_birth
        ? new Date(c.date_of_birth).toISOString().split('T')[0]
        : undefined,
      Gender: c.gender ? c.gender.charAt(0).toUpperCase() : undefined,
      Address: [c.address_line1, c.city, c.state].filter(Boolean).join(', '),
      AccountTier: tierMap[c.kyc_tier] || 1,
      AccountOfficerCode: account_officer_code || undefined,
      NotificationPreference: 'Email',
    });

    if (!result) {
      return res.status(502).json({ success: false, message: 'BankOne account creation failed. Check credentials and try again.' });
    }

    // Store BankOne account number against customer
    await query(`
      INSERT INTO accounts (id, account_ref, customer_id, account_number, account_name, bank_code, bank_name, account_type, currency)
      VALUES ($1, $2, $3, $4, $5, $6, 'Infinity MFB', 'savings', 'NGN')
      ON CONFLICT (account_number) DO NOTHING
    `, [
      uuidv4(),
      `ACC-${result.AccountNumber}`,
      c.id,
      result.AccountNumber,
      result.FullName,
      bankOne.BANKONE_INSTITUTION_CODE,
    ]);

    // Log audit
    await query(`INSERT INTO audit_logs (id,user_id,action,entity_type,entity_id,new_values) VALUES ($1,$2,'BANKONE_ACCOUNT_CREATED','customer',$3,$4)`, [
      uuidv4(), req.user!.id, c.id,
      JSON.stringify({ bankone_account: result.AccountNumber, bankone_customer_id: result.CustomerID }),
    ]);

    res.json({
      success: true,
      data: { account_number: result.AccountNumber, customer_id: result.CustomerID, full_name: result.FullName },
      message: `BankOne account ${result.AccountNumber} created successfully`,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to push customer to BankOne' });
  }
};

// ── 2. Sync KYC tier upgrade to BankOne ───────────────────────
export const syncTierUpgrade = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const accRes = await query(
      `SELECT a.account_number, c.kyc_tier FROM accounts a JOIN customers c ON c.id=a.customer_id WHERE c.id=$1 OR c.customer_ref=$1 LIMIT 1`,
      [id]
    );
    if (!accRes.rows.length)
      return res.status(404).json({ success: false, message: 'No BankOne account linked to this customer' });

    const { account_number, kyc_tier } = accRes.rows[0];
    const tierMap: Record<string, number> = { tier1: 1, tier2: 2, tier3: 3 };
    const tier = tierMap[kyc_tier] || 1;

    const ok = await bankOne.updateAccountTier(account_number, tier);
    if (!ok)
      return res.status(502).json({ success: false, message: 'BankOne tier update failed' });

    res.json({ success: true, message: `BankOne account tier updated to ${kyc_tier}` });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Tier sync failed' });
  }
};

// ── 3. Get customer BankOne profile ───────────────────────────
export const getBankOneProfile = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    // Get iTrack accounts for this customer
    const accRes = await query(
      `SELECT a.account_number FROM accounts a JOIN customers c ON c.id=a.customer_id WHERE c.id=$1 OR c.customer_ref=$1`,
      [id]
    );
    if (!accRes.rows.length)
      return res.json({ success: true, data: null, message: 'No BankOne account linked yet' });

    const accountNumber = accRes.rows[0].account_number;

    // Parallel fetch from BankOne
    const [customer, balance] = await Promise.all([
      bankOne.getCustomerByAccountNumber(accountNumber),
      bankOne.getAccountBalance(accountNumber),
    ]);

    // Get all accounts for that customer
    const accounts = customer?.CustomerID
      ? await bankOne.getAccountsByCustomer(customer.CustomerID)
      : [];

    // Get loans
    const loans = customer?.CustomerID
      ? await bankOne.getLoansByCustomer(customer.CustomerID)
      : [];

    // Get cards
    const cards = customer?.CustomerID
      ? await bankOne.getCustomerCards(customer.CustomerID)
      : [];

    res.json({
      success: true,
      data: { customer, balance, accounts, loans, cards, account_number: accountNumber },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch BankOne profile' });
  }
};

// ── 4. Get live account balance ────────────────────────────────
export const getLiveBalance = async (req: AuthRequest, res: Response) => {
  try {
    const { account_number } = req.params;
    const balance = await bankOne.getAccountBalance(account_number);
    if (!balance)
      return res.status(502).json({ success: false, message: 'BankOne balance enquiry failed' });
    res.json({ success: true, data: balance });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Balance enquiry failed' });
  }
};

// ── 5. Sync transactions from BankOne → iTrack TMS ────────────
export const syncTransactions = async (req: AuthRequest, res: Response) => {
  try {
    const { account_number, customer_id, from_date, to_date, number_of_items } = req.body;

    if (!account_number || !customer_id || !from_date || !to_date)
      return res.status(400).json({ success: false, message: 'account_number, customer_id, from_date, to_date required' });

    const bankOneTxns = await bankOne.getTransactions(account_number, from_date, to_date, number_of_items || 200);

    if (!bankOneTxns.length)
      return res.json({ success: true, data: { imported: 0, skipped: 0, total: 0 }, message: 'No transactions in date range' });

    let imported = 0, skipped = 0, alerts_generated = 0;

    for (const boTxn of bankOneTxns) {
      // De-duplicate by BankOne reference + date
      const exists = await query(
        `SELECT id FROM transactions WHERE counterparty_account=$1 AND txn_date::date=$2`,
        [boTxn.ReferenceID, new Date(boTxn.TransactionDate).toISOString().split('T')[0]]
      );
      if (exists.rows.length) { skipped++; continue; }

      const mapped = bankOne.mapBankOneTransaction(boTxn, account_number, customer_id);

      // Pipe through TMS risk engine
      const fakeReq = { body: mapped, user: req.user, ip: req.ip, headers: req.headers } as any;
      let alertCount = 0;
      const fakeRes = {
        status: (code: number) => ({ json: (d: any) => { if (d?.data?.alerts) alertCount = d.data.alerts.length; } }),
        json: (d: any) => { if (d?.data?.alerts) alertCount = d.data.alerts.length; return fakeRes; },
      } as any;

      try {
        await createTransaction(fakeReq, fakeRes);
        imported++;
        alerts_generated += alertCount;
      } catch { skipped++; }
    }

    res.json({
      success: true,
      data: { imported, skipped, alerts_generated, total: bankOneTxns.length },
      message: `Sync complete: ${imported} imported, ${skipped} skipped, ${alerts_generated} alerts generated`,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Transaction sync failed' });
  }
};

// ── 6. Name enquiry ───────────────────────────────────────────
export const nameEnquiry = async (req: AuthRequest, res: Response) => {
  try {
    const { account_number, bank_code } = req.body;
    if (!account_number || !bank_code)
      return res.status(400).json({ success: false, message: 'account_number and bank_code required' });

    const result = await bankOne.nameEnquiry({ AccountNumber: account_number, BankCode: bank_code });
    if (!result)
      return res.status(502).json({ success: false, message: 'Name enquiry failed — check account number and bank code' });

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Name enquiry failed' });
  }
};

// ── 7. Intra-bank transfer (compliance hold/release) ──────────
export const transferFunds = async (req: AuthRequest, res: Response) => {
  try {
    const { from_account, to_account, amount_ngn, narration, sender_name, beneficiary_name } = req.body;

    if (!from_account || !to_account || !amount_ngn)
      return res.status(400).json({ success: false, message: 'from_account, to_account, amount_ngn required' });

    const result = await bankOne.intraBankTransfer({
      RetrievalReference: generateRef(),
      FromAccount: from_account,
      ToAccount: to_account,
      Amount: bankOne.toKobo(amount_ngn),
      Narration: narration || 'iTrack Compliance Transfer',
      SenderName: sender_name,
      BeneficiaryName: beneficiary_name,
    });

    if (!result?.IsSuccessful)
      return res.status(502).json({ success: false, message: result?.ResponseMessage || 'Transfer failed' });

    // Log in iTrack audit
    await query(`INSERT INTO audit_logs (id,user_id,action,entity_type,new_values) VALUES ($1,$2,'BANKONE_TRANSFER',NULL,$3)`, [
      uuidv4(), req.user!.id,
      JSON.stringify({ from: from_account, to: to_account, amount: amount_ngn, ref: result.Reference }),
    ]);

    res.json({ success: true, data: result, message: `Transfer successful. Reference: ${result.Reference}` });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Transfer failed' });
  }
};

// ── 8. Credit account (e.g. refund) ───────────────────────────
export const creditAccount = async (req: AuthRequest, res: Response) => {
  try {
    const { account_number, amount_ngn, narration, gl_code } = req.body;
    const result = await bankOne.creditAccount({
      RetrievalReference: generateRef(),
      AccountNumber: account_number,
      Amount: bankOne.toKobo(amount_ngn),
      Narration: narration || 'iTrack Credit',
      GLCode: gl_code,
    });
    if (!result?.IsSuccessful)
      return res.status(502).json({ success: false, message: result?.ResponseMessage || 'Credit failed' });
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Credit failed' });
  }
};

// ── 9. Hotlist card ───────────────────────────────────────────
export const hotlistCard = async (req: AuthRequest, res: Response) => {
  try {
    const { card_number, customer_id, reason } = req.body;
    if (!card_number || !customer_id)
      return res.status(400).json({ success: false, message: 'card_number and customer_id required' });

    const ok = await bankOne.hotlistCard({ CardNumber: card_number, Reason: reason || 'Compliance hold — iTrack AML', CustomerID: customer_id });
    if (!ok)
      return res.status(502).json({ success: false, message: 'Card hotlist failed' });

    await query(`INSERT INTO audit_logs (id,user_id,action,entity_type,new_values) VALUES ($1,$2,'BANKONE_CARD_HOTLISTED',NULL,$3)`, [
      uuidv4(), req.user!.id, JSON.stringify({ card_number, customer_id, reason }),
    ]);

    res.json({ success: true, message: `Card ${card_number} hotlisted` });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Card hotlist failed' });
  }
};

// ── 10. Get account statement ──────────────────────────────────
export const getStatement = async (req: AuthRequest, res: Response) => {
  try {
    const { account_number } = req.params;
    const { start_date, stop_date } = req.query;
    if (!start_date || !stop_date)
      return res.status(400).json({ success: false, message: 'start_date and stop_date required' });

    const statement = await bankOne.generateStatement(
      account_number, String(start_date), String(stop_date)
    );
    if (!statement)
      return res.status(502).json({ success: false, message: 'Statement generation failed' });

    res.json({ success: true, data: statement });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Statement failed' });
  }
};

// ── 11. Lookup BankOne account (for reports) ──────────────────
export const lookupBankOneAccount = async (req: AuthRequest, res: Response) => {
  try {
    const { account_number } = req.params;
    const [customer, balance] = await Promise.all([
      bankOne.getCustomerByAccountNumber(account_number),
      bankOne.getAccountBalance(account_number),
    ]);
    res.json({ success: true, data: { customer, balance } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Lookup failed' });
  }
};

// ── 12. Transaction status confirmation ───────────────────────
export const confirmTransactionStatus = async (req: AuthRequest, res: Response) => {
  try {
    const { retrieval_reference } = req.params;
    const result = await bankOne.confirmTransactionStatus(retrieval_reference);
    if (!result)
      return res.status(502).json({ success: false, message: 'Status check failed' });
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Status check failed' });
  }
};
