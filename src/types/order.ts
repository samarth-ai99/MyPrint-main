import type { BindingType, PrintMode, PromoCode, SeparatorOption, StapleCount } from '../utils/pricing';

export type OrderStage =
  | 'Order Placed'
  | 'Sent to Press'
  | 'Spiral Bound & Boxed'
  | 'Shipped'
  | 'Delivered';

export type AdminOrderStatus = 'Pending' | 'Printed' | 'Shipped' | 'Delivered';

export const ORDER_STAGES: OrderStage[] = [
  'Order Placed',
  'Sent to Press',
  'Spiral Bound & Boxed',
  'Shipped',
  'Delivered',
];

export const ADMIN_TO_TRACK_STAGE: Record<AdminOrderStatus, OrderStage> = {
  Pending: 'Order Placed',
  Printed: 'Spiral Bound & Boxed',
  Shipped: 'Shipped',
  Delivered: 'Delivered',
};

export interface PrintClubOrder {
  orderId: string;
  userId: string;
  userEmail: string;
  customerName: string;
  phone: string;
  phoneHash: string;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  status: OrderStage;
  adminStatus: AdminOrderStatus;
  trackingId: string;
  totalPages: number;
  volumes: number;
  volumeBreakdown: number[];
  printMode: PrintMode;
  gsmLabel: string;
  bindingType: BindingType;
  bindingSpec: string;
  boxIncluded: boolean;
  promoCode: PromoCode;
  discountAmount: number;
  printingCost: number;
  bindingCost: number;
  boxFee: number;
  setupFee: number;
  deliveryFee: number;
  finalPayable: number;
  effectivePerPage: number;
  paymentId: string;
  razorpayOrderId: string;
  paymentStatus: 'paid' | 'sandbox_paid';
  pdfFileName: string;
  /** Legacy permanent Firebase download URL; migrated orders only. */
  pdfDownloadUrl?: string;
  /** Private Storage object path used by the authorized download endpoint. */
  pdfStoragePath?: string;
  createdAt?: { seconds: number; nanoseconds?: number } | Date | string;
  updatedAt?: { seconds: number; nanoseconds?: number } | Date | string;
}

export interface PublicTrackingDoc {
  orderId: string;
  userId: string;
  status: OrderStage;
  adminStatus: AdminOrderStatus;
  trackingId: string;
  totalPages: number;
  volumes: number;
  gsmLabel: string;
  bindingSpec: string;
  city: string;
  createdAt?: { seconds: number; nanoseconds?: number } | Date | string;
  updatedAt?: { seconds: number; nanoseconds?: number } | Date | string;
}

export interface UploadedPdfItem {
  id: string;
  name: string;
  pageCount: number;
  included: boolean;
  file?: File;
  blob?: Blob;
  sizeBytes: number;
}

export interface CartBookletItem {
  id: string;
  label: string;
  totalPages: number;
  printMode: PrintMode;
  bindingType: BindingType;
  stapleCount: StapleCount;
  separatorOption: SeparatorOption;
  trimLimitPages: number | null;
  convertedBlob: Blob | null;
  uploadedItems: UploadedPdfItem[];
  addedAt: number;
}

export const AVATAR_EMOJIS = ['😎', '🧠', '🚀', '📚', '🔥', '🐼'] as const;
export type AvatarEmoji = (typeof AVATAR_EMOJIS)[number];

export interface UserProfileData {
  uid: string;
  displayName: string;
  phone: string;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  avatarEmoji: AvatarEmoji;
  photoDataUrl: string;
  updatedAt?: { seconds: number; nanoseconds?: number } | Date | string;
}
