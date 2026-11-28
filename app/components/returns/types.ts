// components/returns/types.ts — نموذج عمليات التبديل والمرتجع
import type { ProductCurrency } from '../products/types';
import type { Invoice, PaymentStatus } from '../invoices/types';

export type ReturnType = 'مرتجع' | 'تبديل';

export const RETURN_TYPES: ReturnType[] = ['مرتجع', 'تبديل'];

// صنف واحد ضمن عملية: إما وارد (مرتجع من الزبون) أو صادر (بديل مسلَّم للزبون)
export interface ReturnItem {
  key: string;
  productId: string | null;
  entryBarcode: string | null;
  name: string;
  currency: ProductCurrency;
  quantity: number;
  price: number;
  notes: string;
}

export interface ReturnItemDraft {
  key: string;
  productId: string | null;
  entryBarcode: string | null;
  name: string;
  query: string;
  currency: ProductCurrency;
  quantity: string;
  price: string;
  notes: string;
}

export function createReturnItemDraft(): ReturnItemDraft {
  return {
    key: crypto.randomUUID(),
    productId: null,
    entryBarcode: null,
    name: '',
    query: '',
    currency: 'SYP',
    quantity: '1',
    price: '',
    notes: '',
  };
}

export interface ReturnRecord {
  id: string;
  number: number;
  type: ReturnType;
  customerId: string | null;
  customerName: string;
  returnedItems: ReturnItem[];
  replacementItems: ReturnItem[];
  returnedSyp: number;
  returnedUsd: number;
  replacementSyp: number;
  replacementUsd: number;
  paidSyp: number;
  paidUsd: number;
  refundedSyp: number;
  refundedUsd: number;
  notes: string;
  createdAt: number;
}

export const RETURNS_STORAGE_KEY = 'sultan_returns';

export function returnTotals(items: ReturnItem[]): { syp: number; usd: number } {
  const totals = { syp: 0, usd: 0 };
  for (const item of items) {
    totals[item.currency === 'USD' ? 'usd' : 'syp'] += Math.max(item.quantity * item.price, 0);
  }
  return totals;
}

// بناء السند المالي المرافق لعملية مرتجع/تبديل ليظهر في الفواتير ودفتر اليومية:
// المرتجع سند مدفوعات بكامل قيمة الوارد (المدفوع منها ما استُرجع نقداً والباقي رصيد للزبون)،
// والتبديل يسجل فرق القيمة فقط — مقبوضات إذا دفع الزبون الفرق، ومدفوعات مستحقة إذا كان الفرق له.
// تعيد null عند غياب الحركة المالية (تبديل متساوي القيمة) — number هو الرقم التسلسلي للسند
export function buildReturnInvoice(record: ReturnRecord, number: number): Invoice | null {
  const base = {
    id: crypto.randomUUID(),
    number,
    partyId: record.customerId,
    partyName: record.customerName,
    returnId: record.id,
    createdAt: record.createdAt,
  };
  const reasonSuffix = record.notes ? ` — ${record.notes}` : '';
  if (record.type === 'مرتجع') {
    const remainingSyp = Math.max(record.returnedSyp - record.refundedSyp, 0);
    const remainingUsd = Math.max(record.returnedUsd - record.refundedUsd, 0);
    const status: PaymentStatus =
      remainingSyp === 0 && remainingUsd === 0
        ? 'مدفوعة'
        : record.refundedSyp > 0 || record.refundedUsd > 0
          ? 'مدفوعة جزئياً'
          : 'غير مدفوعة';
    return {
      ...base,
      type: 'مدفوعات',
      status,
      items: record.returnedItems.map((item) => ({ ...item, discount: 0 })),
      totalSyp: record.returnedSyp,
      totalUsd: record.returnedUsd,
      paidSyp: record.refundedSyp,
      paidUsd: record.refundedUsd,
      remainingSyp,
      remainingUsd,
      notes: `مرتجع رقم ${record.number}${reasonSuffix}`,
    };
  }
  const paidSyp = Math.max(record.replacementSyp - record.returnedSyp, 0);
  const paidUsd = Math.max(record.replacementUsd - record.returnedUsd, 0);
  const dueSyp = Math.max(record.returnedSyp - record.replacementSyp, 0);
  const dueUsd = Math.max(record.returnedUsd - record.replacementUsd, 0);
  if (paidSyp > 0 || paidUsd > 0) {
    return {
      ...base,
      type: 'مقبوضات',
      status: 'مدفوعة',
      items: [],
      totalSyp: paidSyp,
      totalUsd: paidUsd,
      paidSyp,
      paidUsd,
      remainingSyp: 0,
      remainingUsd: 0,
      notes: `تبديل رقم ${record.number} — فرق دفعه الزبون${reasonSuffix}`,
    };
  }
  if (dueSyp > 0 || dueUsd > 0) {
    return {
      ...base,
      type: 'مدفوعات',
      status: 'غير مدفوعة',
      items: [],
      totalSyp: dueSyp,
      totalUsd: dueUsd,
      paidSyp: 0,
      paidUsd: 0,
      remainingSyp: dueSyp,
      remainingUsd: dueUsd,
      notes: `تبديل رقم ${record.number} — فرق مستحق للزبون${reasonSuffix}`,
    };
  }
  return null;
}
