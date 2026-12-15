export type SegmentType = 'SPOT' | 'FUTURES' | 'ALPHA' | 'EQUITY' | 'ETF';
export type WatchlistColor = 'emerald' | 'indigo' | 'amber' | 'rose';
export type KycStatus = 'unverified' | 'otp_verified' | 'kyc_pending' | 'verified';
export type OrderSide = 'BUY' | 'SELL';
export type OrderType = 'MARKET' | 'LIMIT';
export type ProductType = 'DELIVERY' | 'INTRADAY';
export type OrderStatus = 'EXECUTED' | 'OPEN' | 'CANCELLED';

export type PaymentPurpose = 'deposit' | 'stock_purchase' | 'pro_subscription';
export type DirectPaymentChannel =
  | 'CARD_VISA'
  | 'CARD_MASTERCARD'
  | 'UPI'
  | 'BANK_TRANSFER';

export interface MarketIndex {
  symbol: string;
  name: string;
  value: number;
  prevClose: number;
  change: number;
  changePct: number;
  high: number;
  low: number;
  sparkline: number[];
}

export interface StockInstrument {
  symbol: string;
  pairSymbol?: string;
  name: string;
  exchange: 'BINANCE' | 'BYBIT' | 'OKX' | 'NSE' | 'BSE';
  segment: SegmentType;
  sector: string;
  quoteAsset?: string;
  basePrice: number;
  lastPrice: number;
  prevClose: number;
  dayOpen: number;
  dayHigh: number;
  dayLow: number;
  change: number;
  changePct: number;
  volume: number;
  marketCapCr: number;
  peRatio: number | null;
  isLiveFeed?: boolean;
  sparkline: number[];
}

export interface MarketTickSnapshot {
  timestamp: string;
  tickCount: number;
  indices: MarketIndex[];
  stocks: StockInstrument[];
}

export interface UserProfile {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  kycStatus: KycStatus;
  panMasked: string | null;
  aadhaarLast4: string | null;
  bankMasked: string | null;
  planTier: 'free' | 'pro';
  isSuspended?: boolean;
  otpVerifiedAt: string | null;
  createdAt: string;
}

export interface WalletBalance {
  userId: string;
  availableBalanceInr: number;
  marginUsedInr: number;
  totalDepositedInr: number;
  updatedAt: string;
}

export interface HoldingItem {
  id: string;
  symbol: string;
  name: string;
  exchange: string;
  sector: string;
  quantity: number;
  avgPrice: number;
  lastPrice: number;
  investedValue: number;
  currentValue: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  dayPnl: number;
}

export interface WatchlistItem {
  id: string;
  symbol: string;
  colorTag: WatchlistColor;
  createdAt: string;
}

export interface OrderRecord {
  id: string;
  userId: string;
  symbol: string;
  side: OrderSide;
  orderType: OrderType;
  product: ProductType;
  quantity: number;
  price: number;
  totalAmount: number;
  status: OrderStatus;
  createdAt: string;
}

export interface TransactionRecord {
  id: string;
  userId: string;
  adminAccountId: string;
  purpose: PaymentPurpose;
  amountInr: number;
  currency: 'INR';
  paymentOrderId: string;
  paymentRefId: string | null;
  paymentChannel: DirectPaymentChannel;
  signatureVerified: boolean;
  creditedToAdmin: boolean;
  status: 'created' | 'verified' | 'failed';
  metadata: Record<string, string | number | boolean | null>;
  createdAt: string;
}

export interface AdminLedgerEntry {
  id: string;
  adminAccountId: string;
  transactionId: string;
  sourceUserId: string;
  purpose: PaymentPurpose;
  amountInr: number;
  paymentRefId: string;
  treasuryAccountId: string;
  notes: Record<string, string | number | boolean | null>;
  createdAt: string;
}

export interface AdminAccountSummary {
  id: string;
  accountLabel: string;
  ownerName: string;
  email: string;
  treasuryAccountId: string;
  upiId: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  settlementAccountMasked: string;
  routingPolicy: 'SINGLE_ADMIN_BENEFICIARY';
  totalCreditedInr: number;
}

export type KycDocumentType = 'PAN_CARD' | 'AADHAAR_CARD' | 'PASSPORT';

export interface KycVerificationRecord {
  userId: string;
  documentType: KycDocumentType;
  documentSha256: string;
  documentImageData?: string | null;
  secondaryDocumentType?: KycDocumentType | null;
  secondaryDocumentSha256?: string | null;
  secondaryDocumentImageData?: string | null;
  ocrExtractedPan: string | null;
  ocrConfidence: number;
  ocrRawText?: string | null;
  fullPanNumber?: string | null;
  aadhaarMasked?: string | null;
  fullBankAccount?: string | null;
  livenessPassed: boolean;
  livenessScore: number;
  selfieSha256: string;
  selfieImageData?: string | null;
  faceMatchScore: number;
  ifscCode: string | null;
  verificationProvider: string;
  status: 'pending' | 'verified' | 'rejected';
  verifiedAt: string;
}

export interface PortfolioSnapshot {
  authenticated: boolean;
  storageMode: 'supabase' | 'memory';
  paymentGatewayMode: 'direct-bank-upi-card';
  user: UserProfile | null;
  kycVerification: KycVerificationRecord | null;
  wallet: WalletBalance | null;
  holdings: HoldingItem[];
  watchlist: WatchlistItem[];
  orders: OrderRecord[];
  transactions: TransactionRecord[];
  adminLedger: AdminLedgerEntry[];
  adminAccount: AdminAccountSummary;
}

export type P2PPaymentMethod =
  | 'UPI'
  | 'Google Pay'
  | 'PhonePe'
  | 'Paytm'
  | 'IMPS'
  | 'Bank Transfer';

export type P2POrderStatus =
  | 'PENDING_PAYMENT'
  | 'PROOF_SUBMITTED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'DISPUTED';

export interface P2POffer {
  id: string;
  merchantName: string;
  fullName: string;
  upiId: string;
  phone: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  ordersCount: number;
  completionRatePct: number;
  releaseMinutes: number;
  isTopPick: boolean;
  isFastRelease: boolean;
  isActive: boolean;
  side: 'BUY' | 'SELL';
  assetSymbol: string;
  unitLabel: string;
  priceInr: number;
  minLimitInr: number;
  maxLimitInr: number;
  availableUnits: number;
  paymentMethods: P2PPaymentMethod[];
  createdAt?: string;
}

export interface P2PChatMessage {
  id: string;
  sender: 'buyer' | 'merchant' | 'system';
  text: string;
  attachmentName?: string;
  timestamp: string;
}

export interface P2POrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  offerId: string;
  merchantName: string;
  side: 'BUY' | 'SELL';
  assetSymbol: string;
  unitLabel: string;
  fiatAmountInr: number;
  unitPriceInr: number;
  quantityUnits: number;
  paymentMethod: P2PPaymentMethod;
  beneficiaryUpi: string;
  beneficiaryName: string;
  beneficiaryPhone: string;
  beneficiaryBankName: string;
  beneficiaryAccountNumber: string;
  beneficiaryIfsc: string;
  status: P2POrderStatus;
  paymentProofName: string | null;
  paymentProofData: string | null;
  paymentProofSha256: string | null;
  utrReference: string | null;
  rating: number | null;
  reviewNote: string | null;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
  chatMessages: P2PChatMessage[];
}

export interface EarnPoolConfig {
  id: string;
  name: string;
  assetSymbol: string;
  badge: string;
  apyPct: number;
  durationDays: number;
  minStakeInr: number;
  totalPoolInr: number;
  description: string;
}

export interface EarnSubscriptionRecord {
  id: string;
  userId: string;
  poolId: string;
  poolName: string;
  assetSymbol: string;
  amountInr: number;
  apyPct: number;
  durationDays: number;
  status: 'ACTIVE' | 'REDEEMED';
  estimatedDailyRewardInr: number;
  createdAt: string;
  redeemedAt: string | null;
}

export interface WithdrawLimitsConfig {
  minWithdrawUsdt: number;
  maxWithdrawUsdt: number;
}

export interface WithdrawalRequestRecord {
  id: string;
  userId: string;
  amountInr: number;
  assetSymbol?: string;
  network?: string;
  withdrawType?: 'ADDRESS' | 'NEXCOIN_USER';
  payoutMethod: string;
  destination: string;
  status: 'PROCESSING' | 'SETTLED' | 'FAILED';
  referenceId: string;
  createdAt: string;
}

export type SupportTicketStatus = 'OPEN' | 'REPLIED' | 'RESOLVED';

export interface SupportChatMessage {
  id: string;
  sender: 'user' | 'admin';
  senderName: string;
  text: string;
  attachmentName?: string | null;
  attachmentData?: string | null;
  timestamp: string;
}

export interface SupportTicketRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  subject: string;
  status: SupportTicketStatus;
  messages: SupportChatMessage[];
  createdAt: string;
  updatedAt: string;
}
