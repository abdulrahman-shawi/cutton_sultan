// components/invoices/types.ts
import { formatPrice, type Product, type ProductCurrency } from '../products/types';
import type { Subcategory } from '../subcategories/types';

export type InvoiceType = 'مقبوضات' | 'مدفوعات' | 'مصاريف يومية';
export type PaymentStatus = 'مدفوعة' | 'مدفوعة جزئياً' | 'غير مدفوعة';

export const INVOICE_TYPES: InvoiceType[] = ['مقبوضات', 'مدفوعات', 'مصاريف يومية'];
export const PAYMENT_STATUSES: PaymentStatus[] = ['مدفوعة', 'مدفوعة جزئياً', 'غير مدفوعة'];

// أجهزة قراءة الباركود تعمل كلوحة مفاتيح وقد تُدخل أرقاماً عربية/فارسية بحسب لغة النظام — تُحوَّل هنا إلى أرقام لاتينية
const NON_LATIN_DIGITS: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

export function normalizeBarcode(raw: string): string {
  return raw.replace(/[٠-٩۰-۹]/g, (ch) => NON_LATIN_DIGITS[ch] ?? ch).replace(/\D/g, '');
}

export interface InvoiceItem {
  key: string;
  productId: string | null;
  entryBarcode: string | null;
  name: string;
  currency: ProductCurrency;
  quantity: number;
  price: number;
  discount: number;
  notes: string;
  // بند أُضيف عبر عرض مُباع — أساس احتساب خصم العرض
  offerId?: string | null;
}

export interface ItemDraft {
  key: string;
  productId: string | null;
  entryBarcode: string | null;
  name: string;
  query: string;
  currency: ProductCurrency;
  quantity: string;
  price: string;
  discount: string;
  notes: string;
}

export function createItemDraft(): ItemDraft {
  return {
    key: crypto.randomUUID(),
    productId: null,
    entryBarcode: null,
    name: '',
    query: '',
    currency: 'SYP',
    quantity: '1',
    price: '',
    discount: '',
    notes: '',
  };
}

export interface Invoice {
  id: string;
  number: number;
  type: InvoiceType;
  partyId: string | null;
  partyName: string;
  status: PaymentStatus;
  items: InvoiceItem[];
  totalSyp: number;
  totalUsd: number;
  paidSyp: number;
  paidUsd: number;
  remainingSyp: number;
  remainingUsd: number;
  // عرض مُختار عند الإصدار: خصم على مستوى الفاتورة يُطرح من الإجمالي في حساب المدفوع والمتبقي
  offerId?: string | null;
  offerTitle?: string;
  offerDiscountSyp?: number;
  offerDiscountUsd?: number;
  // سند مُصدَر تلقائياً من عملية مرتجع/تبديل — المخزون مرتبط بسجل العملية لا بهذا السند
  returnId?: string | null;
  notes: string;
  createdAt: number;
}

export const INVOICES_STORAGE_KEY = 'sultan_invoices';

// كل تفصيلة (لون/مقاس) كخيار قابل للبحث والاختيار في الفاتورة
export interface EntryOption {
  barcode: string;
  productId: string;
  productName: string;
  modelNumber: string;
  subcategoryName: string;
  color: string;
  size: string;
  currency: ProductCurrency;
  retailPrice: number;
  wholesalePrice: number;
  stock: number;
}

export function buildEntryOptions(products: Product[], subcategories: Subcategory[]): EntryOption[] {
  const options: EntryOption[] = [];
  for (const product of products) {
    for (const entry of product.entries) {
      options.push({
        barcode: entry.barcode,
        productId: product.id,
        productName: product.name,
        modelNumber: product.modelNumber,
        subcategoryName: subcategories.find((subcategory) => subcategory.id === entry.subcategoryId)?.name ?? '',
        color: entry.color,
        size: entry.size,
        currency: entry.currency,
        retailPrice: entry.salePrice,
        wholesalePrice: entry.wholesalePrice,
        stock: entry.quantity,
      });
    }
  }
  return options;
}

export function optionLabel(option: EntryOption): string {
  const variant = [option.color, option.size].filter(Boolean).join(' / ');
  return variant ? `${option.productName} — ${variant}` : option.productName;
}

// مطابقة البحث: الاسم ورقم الموديل باحتواء جزئي، والباركود من بدايته فقط حتى لا تظهر
// نتائج مربكة عند إدخال أرقام تحدث صدفةً في وسط الباركود
export function optionMatches(option: EntryOption, query: string): boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;
  const nameAndModel = `${option.productName} ${option.modelNumber}`.toLowerCase();
  return words.every((word) => nameAndModel.includes(word) || option.barcode.startsWith(word));
}

// ترتيب النتائج: الموديل المطابق من بدايته أولاً ثم المحتوى ثم الاسم ثم الباركود
export function optionMatchScore(option: EntryOption, query: string): number {
  const q = query.trim().toLowerCase();
  const model = option.modelNumber.toLowerCase();
  const name = option.productName.toLowerCase();
  if (model.startsWith(q)) return 0;
  if (model.includes(q)) return 1;
  if (name.startsWith(q)) return 2;
  if (name.includes(q)) return 3;
  return 4;
}

export function currencySymbol(currency: ProductCurrency): string {
  return currency === 'USD' ? '$' : 'ل.س';
}

export function formatMoney(value: number, currency: ProductCurrency): string {
  return `${formatPrice(value)} ${currencySymbol(currency)}`;
}

// تحويل سعر الدولار إلى ما يعادله بالليرة السورية حسب سعر الصرف
export function convertUsdToSyp(priceUsd: number, rate: number): number {
  return rate > 0 ? Math.round(priceUsd * rate * 100) / 100 : priceUsd;
}
