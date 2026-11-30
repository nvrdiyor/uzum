import { z } from 'zod';
import { strictIsoDay } from './schemas.js';

export const SUPPLY_CHECK_MINUTES = 30;
export const SUPPLY_PLAN_STATUSES = [
  'waiting', 'checking', 'creating', 'paused', 'booked', 'expired', 'auth_required', 'uncertain', 'failed',
] as const;
export type SupplyPlanStatus = (typeof SUPPLY_PLAN_STATUSES)[number];

export interface SupplyPlanItem {
  skuId: string;
  sku: string;
  title: string;
  imageUrl: string | null;
  quantity: number;
  purchasePrice: number;
}

export interface SupplyPlanRow {
  id: string;
  storeId: string;
  storeTitle: string;
  from: string;
  to: string;
  status: SupplyPlanStatus;
  items: SupplyPlanItem[];
  lastCheckedAt: string | null;
  nextCheckAt: string | null;
  lastError: string | null;
  invoiceId: string | null;
  invoiceCode: string | null;
  slotAt: string | null;
  updatedAt: string;
}

export interface SupplyConnection {
  accountId: string;
  label: string;
  connected: boolean;
  lastError: string | null;
  accessIssue?: 'portal_browser_verification' | 'portal_access_denied' | null;
  storeIds: string[];
}

export interface SupplyPlanListResponse {
  plans: SupplyPlanRow[];
  connections: SupplyConnection[];
  canEdit: boolean;
  isOwner: boolean;
  intervalMinutes: number;
}

export const supplyPlanCreateSchema = z.object({
  clientRequestId: z.string().uuid(),
  storeId: z.string().trim().min(1),
  from: strictIsoDay,
  to: strictIsoDay,
  items: z.array(z.object({
    skuId: z.string().trim().min(1),
    quantity: z.number().int().min(1).max(1_000_000),
    purchasePrice: z.number().finite().min(0).max(1_000_000_000),
  })).min(1).max(100),
}).superRefine((value, context) => {
  if (value.from > value.to)
    context.addIssue({ code: 'custom', path: ['to'], message: 'Oxirgi sana boshlanish sanasidan oldin bo‘lmasin' });
  if (new Set(value.items.map(item => item.skuId)).size !== value.items.length)
    context.addIssue({ code: 'custom', path: ['items'], message: 'Bitta SKU faqat bir marta tanlanadi' });
});

export const supplyPlanControlSchema = z.object({
  status: z.enum(['paused', 'waiting']),
  expectedUpdatedAt: z.string().datetime(),
});

export const supplyPortalConnectSchema = z.object({
  accountId: z.string().trim().min(1),
  login: z.string().trim().min(1).max(200),
  password: z.string().min(1).max(2000),
});

export type SupplyPlanCreateInput = z.infer<typeof supplyPlanCreateSchema>;
