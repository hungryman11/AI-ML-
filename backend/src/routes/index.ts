import { Router } from 'express';
import * as authController from '../controllers/authController';
import * as dashboardController from '../controllers/dashboardController';
import * as usersController from '../controllers/usersController';
import * as kycController from '../controllers/kycController';
import * as tmsController from '../controllers/tmsController';
import * as screeningController from '../controllers/screeningController';
import * as reportsController from '../controllers/reportsController';
import * as regulatoryController from '../controllers/regulatoryController';
import * as bankOneController from '../controllers/bankOneController';
import { authenticate, isAdmin, isComplianceOfficer, isAnalyst, canRead, auditLog } from '../middleware/auth';

const router = Router();

// Health
router.get('/health', dashboardController.getSystemHealth);

// Auth
router.post('/auth/login', authController.login);
router.post('/auth/refresh', authController.refreshToken);
router.post('/auth/logout', authenticate, authController.logout);
router.get('/auth/profile', authenticate, authController.getProfile);
router.put('/auth/change-password', authenticate, authController.changePassword);

// Dashboard
router.get('/dashboard/stats', authenticate, canRead, dashboardController.getDashboardStats);

// Users
router.get('/users', authenticate, isAdmin, usersController.getUsers);
router.post('/users', authenticate, isAdmin, usersController.createUser);
router.put('/users/:id/status', authenticate, isAdmin, usersController.updateUserStatus);

// Phase 2 — KYC
router.get('/customers/stats', authenticate, canRead, kycController.getKYCStats);
router.get('/customers', authenticate, canRead, kycController.listCustomers);
router.get('/customers/:id', authenticate, canRead, kycController.getCustomer);
router.post('/customers', authenticate, isAnalyst, auditLog('CUSTOMER_CREATED','customer'), kycController.createCustomer);
router.put('/customers/:id', authenticate, isAnalyst, auditLog('CUSTOMER_UPDATED','customer'), kycController.updateCustomer);
router.post('/customers/:id/review', authenticate, isComplianceOfficer, auditLog('KYC_REVIEWED','customer'), kycController.reviewKYC);
router.post('/customers/:id/documents', authenticate, isAnalyst, auditLog('DOCUMENT_ADDED','kyc_document'), kycController.addDocument);
router.put('/customers/:id/documents/:docId/verify', authenticate, isComplianceOfficer, auditLog('DOCUMENT_VERIFIED','kyc_document'), kycController.verifyDocument);
router.post('/customers/:id/ubo', authenticate, isAnalyst, auditLog('UBO_ADDED','ubo_record'), kycController.addUBO);
router.post('/customers/:id/screen', authenticate, isAnalyst, auditLog('CUSTOMER_SCREENED','customer'), screeningController.screenCustomer);
// Phase 7 per-customer BankOne
router.post('/customers/:id/push-to-bankone', authenticate, isComplianceOfficer, auditLog('BANKONE_ACCOUNT_CREATED','customer'), bankOneController.pushCustomerToBankOne);
router.post('/customers/:id/sync-tier', authenticate, isComplianceOfficer, auditLog('BANKONE_TIER_SYNCED','customer'), bankOneController.syncTierUpgrade);
router.get('/customers/:id/bankone-profile', authenticate, canRead, bankOneController.getBankOneProfile);
router.post('/verification/bvn', authenticate, isAnalyst, kycController.verifyBVN);

// Phase 3 — TMS + Alerts
router.get('/transactions/stats', authenticate, canRead, tmsController.getTMSStats);
router.get('/transactions', authenticate, canRead, tmsController.listTransactions);
router.get('/transactions/:id', authenticate, canRead, tmsController.getTransaction);
router.post('/transactions', authenticate, isAnalyst, auditLog('TRANSACTION_CREATED','transaction'), tmsController.createTransaction);
router.get('/alerts', authenticate, canRead, tmsController.listAlerts);
router.get('/alerts/:id', authenticate, canRead, tmsController.getAlert);
router.put('/alerts/:id', authenticate, isAnalyst, auditLog('ALERT_UPDATED','alert'), tmsController.updateAlert);

// Phase 4 — Screening
router.get('/screening/stats', authenticate, canRead, screeningController.getScreeningStats);
router.get('/screening/results', authenticate, canRead, screeningController.listScreeningResults);
router.put('/screening/results/:id/review', authenticate, isComplianceOfficer, auditLog('SCREENING_REVIEWED','screening_result'), screeningController.reviewScreeningResult);
router.post('/screening/batch', authenticate, isComplianceOfficer, screeningController.batchScreen);
router.get('/screening/watchlist', authenticate, canRead, screeningController.listWatchlist);
router.post('/screening/watchlist', authenticate, isAdmin, auditLog('WATCHLIST_ENTRY_ADDED','watchlist'), screeningController.addWatchlistEntry);
router.post('/screening/pep', authenticate, isComplianceOfficer, auditLog('PEP_RECORD_ADDED','pep_record'), screeningController.addPEPRecord);

// Phase 5 — Reports (SAR/CTR/FTR)
router.get('/reports/stats', authenticate, canRead, reportsController.getReportStats);
router.get('/reports', authenticate, canRead, reportsController.listReports);
router.get('/reports/:id', authenticate, canRead, reportsController.getReport);
router.post('/reports', authenticate, isAnalyst, auditLog('REPORT_CREATED','report'), reportsController.createReport);
router.put('/reports/:id/status', authenticate, isComplianceOfficer, auditLog('REPORT_STATUS_UPDATED','report'), reportsController.updateReportStatus);
router.post('/reports/:id/comment', authenticate, isAnalyst, reportsController.addComment);
router.post('/reports/:id/submit-nfiu', authenticate, isComplianceOfficer, auditLog('NFIU_SUBMITTED','report'), reportsController.submitToNFIU);

// Phase 6 — Regulatory Dashboard
router.get('/regulatory/dashboard', authenticate, canRead, regulatoryController.getRegulatoryDashboard);
router.get('/regulatory/submissions', authenticate, canRead, regulatoryController.listSubmissions);
router.post('/regulatory/submissions', authenticate, isComplianceOfficer, auditLog('REGULATORY_SUBMISSION','submission'), regulatoryController.createSubmission);
router.get('/regulatory/bankone-status', authenticate, canRead, regulatoryController.getBankOneStatus);
router.get('/regulatory/audit-logs', authenticate, isComplianceOfficer, regulatoryController.getAuditLogs);

// Phase 7 — BankOne Integration
router.post('/bankone/sync', authenticate, isAnalyst, auditLog('BANKONE_SYNC','transaction'), bankOneController.syncTransactions);
router.get('/bankone/balance/:account_number', authenticate, isAnalyst, bankOneController.getLiveBalance);
router.get('/bankone/account/:account_number', authenticate, isAnalyst, bankOneController.lookupBankOneAccount);
router.get('/bankone/statement/:account_number', authenticate, isAnalyst, bankOneController.getStatement);
router.post('/bankone/name-enquiry', authenticate, isAnalyst, bankOneController.nameEnquiry);
router.post('/bankone/transfer', authenticate, isComplianceOfficer, auditLog('BANKONE_TRANSFER','transaction'), bankOneController.transferFunds);
router.post('/bankone/credit', authenticate, isComplianceOfficer, auditLog('BANKONE_CREDIT','transaction'), bankOneController.creditAccount);
router.post('/bankone/hotlist-card', authenticate, isComplianceOfficer, auditLog('BANKONE_CARD_HOTLISTED','card'), bankOneController.hotlistCard);
router.get('/bankone/txn-status/:retrieval_reference', authenticate, isAnalyst, bankOneController.confirmTransactionStatus);

export default router;
