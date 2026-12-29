export type VoucherCustomerGroup = 'individual' | 'organization' | 'partner';
export type VoucherRegistrationStatus = 'pending' | 'approved' | 'rejected';
export type VoucherRawStatus = 'unused' | 'used' | 'revoked';
export type VoucherEffectiveStatus = 'unused' | 'used' | 'expired';

export interface VoucherShowcaseTier {
  id: string;
  title: string;
  priceLabel: string;
  amount: number;
  orchidSummary: string;
  img: string;
  active: boolean;
}

export interface VoucherEventConfig {
  brandName: string;
  eyebrow: string;
  headline: string;
  subtitle: string;
  heroImage: string;
  tiers: VoucherShowcaseTier[];
}

export interface VoucherType {
  id: string;
  name: string;
  codePrefix: string;
  customerGroups: VoucherCustomerGroup[];
  benefitLabel: string;
  discountMin: number;
  discountMax: number;
  extraNote: string;
  minOrderAmount: number;
  maxOrderAmount: number | null;
  validDays: number | null;
  description: string;
  active: boolean;
  sortOrder: number;
  deletedAt?: string;
}

export interface VoucherSuggestion {
  type: VoucherType;
  score: number;
  matchedAmount: boolean;
  matchedGroup: boolean;
  matchedSource: boolean;
  reason: string;
}

export const voucherCustomerGroups: Record<VoucherCustomerGroup, string>;
export const voucherCustomerGroupOrder: VoucherCustomerGroup[];
export const voucherRegistrationStatuses: Record<VoucherRegistrationStatus, string>;
export const voucherIssuedStatuses: Record<VoucherEffectiveStatus, string>;
export const defaultVoucherEventConfig: VoucherEventConfig;
export const voucherBudgetPresets: { id: string; label: string; amount: number }[];
export const defaultVoucherTypes: VoucherType[];

export function normalizeVoucherEventConfig(raw?: unknown): VoucherEventConfig;
export function formatMoneyRange(min: number | null | undefined, max?: number | null | undefined): string;
export function formatBenefitSummary(type?: Partial<VoucherType> | null, override?: string | null): string;
export function formatOrderRange(minOrderAmount?: number | null, maxOrderAmount?: number | null): string;
export function effectiveVoucherStatus(voucher: { status?: string; expiresAt?: string | Date | null } | null | undefined, nowMs?: number): VoucherEffectiveStatus;
export function normalizeSearchText(s: unknown): string;
export function normalizeDigits(s: unknown): string;
export function normalizeCode(s: unknown): string;
export function matchesVoucherLookup(item: { code?: string; customerName?: string; customerOrg?: string; customerPhone?: string; status?: string; expiresAt?: string | Date | null; effectiveStatus?: VoucherEffectiveStatus }, query?: string, statusFilter?: string, nowMs?: number): boolean;
export function suggestVoucherTypes(types: VoucherType[], input: { desiredAmount?: number | null; customerGroup?: string; sourceVoucherTypeId?: string }): { recommended: VoucherSuggestion | null; candidates: VoucherSuggestion[] };
