export type DashboardRole = "owner" | "employee";

export type Employee = {
  id: string;
  name: string;
  email?: string;
  accent: string;
  onboarding?: boolean;
  accessReady?: boolean;
  compensation?: { type: "pending" } | { type: "hourly"; hourlyCents: number } | { type: "commission"; rate: number };
};

export type EmployeePayout = {
  rentalDeductionCents?: number;
  amountCents: number;
  paidAmountCents?: number;
  recordedPaidAmountCents?: number;
  cashPaidCents?: number;
  advanceAppliedCents?: number;
  outstandingCents?: number;
  compensationLabel?: string;
  compensationConfigured?: boolean;
  paid: boolean;
  paidAt?: string;
};

export type StripePaymentMatch = {
  receivedCents: number;
  grossCents: number;
  refundedCents: number;
  feeCents: number;
  netCents: number;
  paymentCount: number;
  matchConfidence: "manual" | "acuity-id" | "high";
  disputed: boolean;
};

export type StripeSummary = {
  generatedAt: string;
  paymentCount: number;
  grossCents: number;
  refundedCents: number;
  feeCents: number;
  netCents: number;
  bankPayoutCents: number;
  pendingPayoutCents: number;
  matchedPaymentCount: number;
  unmatchedPaymentCount: number;
  unmatchedCents: number;
  disputedPaymentCount: number;
};

export type UnmatchedStripePayment = {
  matchKey: string;
  reference: string;
  created: string;
  amountCents: number;
  refundedCents: number;
  customerName: string | null;
  customerEmail: string | null;
  description: string | null;
  disputed: boolean;
};

export type StudioGuideline = {
  id: string;
  title: string;
  category: string;
  body: string;
  tags: string[];
};

export type StudioRulebook = {
  version: 1;
  updatedAt: string | null;
  entries: StudioGuideline[];
};

export type Rental = {
  cancelled?: boolean; cancelledForStaffing?: boolean; cancellationReason?: string; teamRenterId?: string; rentalDeductionWaived?: boolean; ownerAccepted?: boolean;
  calendarInvitations?: { employeeId: string; status: "accepted" | "tentative" | "needsAction" | "declined" }[];
  rentalDetails?: string;
  id: string;
  stripeMatchKey?: string;
  title: string;
  categoryId?: string;
  category?: string;
  customer: string;
  start: string;
  end: string;
  priceCents: number;
  paidOnlineCents: number | null;
  calendarPaidOnlineCents?: number | null;
  tipCents?: number;
  fullyPaid: boolean;
  paymentSource?: "stripe" | "acuity" | "calendar" | "manual" | "none";
  stripePayment?: StripePaymentMatch;
  paymentOverride?: boolean;
  paymentNeedsReview?: boolean;
  acuityRefundCents?: number;
  acuityReview?: "refund" | "reversal" | "dispute" | "duplicate" | "verify";
  assignedEmployeeIds: string[];
  employeePayouts: Record<string, EmployeePayout>;
};

export type UnpricedAppointment = Pick<Rental, "id" | "title" | "customer" | "start" | "end" | "category" | "categoryId" | "assignedEmployeeIds" | "teamRenterId" | "ownerAccepted" | "cancelled" | "cancelledForStaffing"> & {
  priceCents: null; fullyPaid: false; employeePayouts: Record<string, EmployeePayout>;
};

export type AdvanceBalance = { employeeId: string; totalCents: number; appliedCents: number; remainingCents: number };
export type PayrollAccount = { employeeId:string; grossOwedCents:number; rentalBalanceCents:number; netCents:number; payableCents:number; carryForwardCents:number; reviewCount:number };
export type PaymentReceipt = { items?: {kind:string; sourceId:string; outstandingCents:number; deductionCents?:number; cashCents?:number}[]; depositDate?:string; depositConfirmedAt?:string; id:string; employeeId:string; through:string; recordedAt:string; method:string; note:string; grossCents:number; deductionCents:number; cashCents:number; remainingPayableCents:number; carryForwardCents:number };
export type PayrollState = {
  accountRevision?: number;
  rentalPolicies?: { employeeId: string; startDate: string }[];
  accounts?: PayrollAccount[];
  earnings?: {employeeId:string;kind:string;sourceId:string;amountCents?:number;outstandingCents:number}[];
  rentalCharges?: {employeeId:string;rentalId:string;title:string;startAt?:string;earnedAt:string;priceCents:number;paidOnlineCents:number;amountCents:number;appliedCents:number;discountCents?:number;creditCents?:number;outstandingCents:number;needsReview:boolean}[];
  rentalPayments?: {employeeId:string;rentalId:string;recordedPaidAmountCents:number;rentalDeductionCents:number}[];
  paymentReceipts?: PaymentReceipt[];
  suggestedPaymentThrough?: string;
  version: 1; syncedAt: string | null; balances: AdvanceBalance[];
  allocations: { employeeId: string; kind: "rental" | "creative"; sourceId: string; amountCents: number; cashFloorCents: number }[];
  reviewCount: number;
  reviewPeople?: { employeeId: string; count: number }[];
};

export type PayrollReview = {
  employeeId: string; kind: "rental" | "creative"; sourceId: string;
  title: string; customer: string | null; start: string | null; end: string | null;
  sourceAvailable: boolean; appliedCents: number; cashFloorCents: number;
  currentAmountCents: number | null; creditedAt: string;
  code: string; reason: string; nextStep: string;
};

export type DashboardPayload = {
  payroll?: PayrollState;
  version: 1;
  source: "sample" | "google-calendar";
  generatedAt: string;
  calendarName: string;
  integrations?: { calendar: boolean; stripe: boolean };
  calendarAssignmentSync?: {
    status: "synced" | "needs_access" | "retrying";
    updated: number;
    failed: number;
    checkedAt: string;
    serviceAccountEmail?: string;
  };
  role: DashboardRole;
  user: Employee | { id: "owner"; name: string; accent: string };
  employees: Employee[];
  rentals: Rental[];
  unpricedAppointments?: UnpricedAppointment[];
  stripeSummary?: StripeSummary;
  unmatchedStripePayments?: UnmatchedStripePayment[];
  rulebook?: StudioRulebook;
  teamAccess?: Record<string, { password: string }>;
  workflowAccess?: {
    provider: "github";
    repository: string;
    allowedLogin: string;
    accessToken: string;
  };
};

export type AccessProfile = {
  id: string;
  label: string;
  role: DashboardRole;
};

export type EncryptedEnvelope = {
  version: 1;
  algorithm: "AES-GCM";
  kdf: "PBKDF2-SHA256";
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
};
