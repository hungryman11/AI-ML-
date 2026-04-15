import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../lib/api';
import toast from 'react-hot-toast';

// ── Types ────────────────────────────────────────────────────
export interface Customer {
  id: string;
  customer_ref: string;
  customer_type: 'individual' | 'corporate';
  display_name: string;
  first_name?: string;
  last_name?: string;
  company_name?: string;
  email?: string;
  phone: string;
  kyc_tier: 'tier1' | 'tier2' | 'tier3';
  kyc_status: 'pending' | 'under_review' | 'approved' | 'rejected' | 'edd_required' | 'expired';
  risk_rating: 'low' | 'medium' | 'high' | 'critical';
  risk_score: number;
  is_pep: boolean;
  is_sanctioned: boolean;
  bvn?: string;
  nin?: string;
  open_alerts: number;
  doc_count: number;
  created_at: string;
  kyc_expiry_date?: string;
}

export interface CustomerDetail extends Customer {
  middle_name?: string;
  date_of_birth?: string;
  gender?: string;
  nationality?: string;
  address_line1?: string;
  address_line2?: string;
  city?: string;
  state?: string;
  country?: string;
  occupation?: string;
  employer_name?: string;
  income_band?: string;
  source_of_funds?: string;
  source_of_wealth?: string;
  purpose_of_account?: string;
  social_media?: Record<string, string>;
  rc_number?: string;
  tin?: string;
  date_incorporated?: string;
  onboarded_by_name?: string;
  reviewed_by_name?: string;
  documents: KYCDocument[];
  reviews: KYCReview[];
  ubos: UBORecord[];
  recent_alerts: any[];
  accounts: any[];
  screening_results: any[];
}

export interface KYCDocument {
  id: string;
  doc_type: string;
  doc_number?: string;
  file_url: string;
  file_name?: string;
  is_verified: boolean;
  verified_at?: string;
  expiry_date?: string;
  created_at: string;
}

export interface KYCReview {
  id: string;
  previous_status: string;
  new_status: string;
  reviewer_name: string;
  notes?: string;
  edd_reason?: string;
  created_at: string;
}

export interface UBORecord {
  id: string;
  first_name: string;
  last_name: string;
  ownership_percentage: number;
  ownership_type: string;
  is_controlling: boolean;
  nationality: string;
  is_pep: boolean;
}

export interface KYCStats {
  total: number;
  approved: number;
  pending: number;
  under_review: number;
  edd_required: number;
  rejected: number;
  tier1: number; tier2: number; tier3: number;
  pep_count: number;
  sanctioned_count: number;
  individuals: number;
  corporates: number;
  expiring_soon: number;
}

export interface ListParams {
  search?: string;
  kyc_status?: string;
  kyc_tier?: string;
  risk_rating?: string;
  customer_type?: string;
  is_pep?: string;
  page?: number;
  limit?: number;
}

// ── Hooks ────────────────────────────────────────────────────

export function useKYCStats() {
  return useQuery<KYCStats>({
    queryKey: ['kyc-stats'],
    queryFn: () => api.get('/customers/stats').then(r => r.data.data),
    staleTime: 60_000,
  });
}

export function useCustomers(params: ListParams = {}) {
  return useQuery<{ data: Customer[]; pagination: any }>({
    queryKey: ['customers', params],
    queryFn: () =>
      api.get('/customers', { params }).then(r => ({
        data: r.data.data,
        pagination: r.data.pagination,
      })),
    placeholderData: (prev) => prev,
  });
}

export function useCustomer(id: string) {
  return useQuery<CustomerDetail>({
    queryKey: ['customer', id],
    queryFn: () => api.get(`/customers/${id}`).then(r => r.data.data),
    enabled: !!id,
  });
}

export function useCreateCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => api.post('/customers', data).then(r => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['customers'] });
      qc.invalidateQueries({ queryKey: ['kyc-stats'] });
      toast.success('Customer created successfully');
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to create customer');
    },
  });
}

export function useKYCReview(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { action: string; tier?: string; notes?: string; edd_reason?: string }) =>
      api.post(`/customers/${customerId}/review`, data).then(r => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['customer', customerId] });
      qc.invalidateQueries({ queryKey: ['customers'] });
      qc.invalidateQueries({ queryKey: ['kyc-stats'] });
      toast.success('KYC review submitted');
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Review failed');
    },
  });
}

export function useAddDocument(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: any) =>
      api.post(`/customers/${customerId}/documents`, data).then(r => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['customer', customerId] });
      toast.success('Document uploaded');
    },
    onError: () => toast.error('Document upload failed'),
  });
}

export function useVerifyDocument(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ docId, notes }: { docId: string; notes?: string }) =>
      api.put(`/customers/${customerId}/documents/${docId}/verify`, { notes }).then(r => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['customer', customerId] });
      toast.success('Document verified');
    },
    onError: () => toast.error('Verification failed'),
  });
}

export function useAddUBO(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: any) =>
      api.post(`/customers/${customerId}/ubo`, data).then(r => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['customer', customerId] });
      toast.success('UBO record added');
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to add UBO');
    },
  });
}

export function useVerifyBVN() {
  return useMutation({
    mutationFn: (data: { bvn: string; first_name?: string; last_name?: string }) =>
      api.post('/verification/bvn', data).then(r => r.data.data),
  });
}
