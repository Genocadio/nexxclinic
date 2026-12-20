/**
 * api-types.ts - Canonical TypeScript types aligned with GraphQL schema
 * This is the single source of truth for all entity types in the application.
 * All other type files should import and re-export from here to maintain consistency.
 */

// ============================================
// ENUMS - Aligned with GraphQL schema
// ============================================

export enum ResponseStatus {
  SUCCESS = "SUCCESS",
  ERROR = "ERROR",
  UNAUTHENTICATED = "UNAUTHENTICATED",
  UNAUTHORISED = "UNAUTHORISED",
  PARTIAL_SUCCESS = "PARTIAL_SUCCESS",
}

export enum RoleName {
  MANAGER = "MANAGER",
  CLINIC_ADMIN = "CLINIC_ADMIN",
  FINANCE = "FINANCE",
  STAFF = "STAFF",
  RECEPTION = "RECEPTION",
  NURSE = "NURSE",
  CLINICIAN = "CLINICIAN",
  LAB_TECHNICIAN = "LAB_TECHNICIAN",
  LAB_MANAGER = "LAB_MANAGER",
  ADMIN = "ADMIN",
  MEDICAL_REPORTS = "MEDICAL_REPORTS",
  FINANCE_REPORTS = "FINANCE_REPORTS",
}

export enum AccountStatus {
  PENDING = "PENDING",
  ACTIVE = "ACTIVE",
  DISABLED = "DISABLED",
}

export enum Gender {
  MALE = "MALE",
  FEMALE = "FEMALE",
  OTHER = "OTHER",
}

export enum DocumentType {
  LICENSE = "LICENSE",
  DIPLOMA_CERTIFICATE = "DIPLOMA_CERTIFICATE",
  DEGREE_CERTIFICATE = "DEGREE_CERTIFICATE",
  TRAINING_CERTIFICATE = "TRAINING_CERTIFICATE",
  NATIONAL_ID = "NATIONAL_ID",
  PASSPORT = "PASSPORT",
  BACKGROUND_CHECK = "BACKGROUND_CHECK",
  WORK_PERMIT = "WORK_PERMIT",
  OTHER = "OTHER",
}

export enum ProductType {
  DRUG = "DRUG",
  MEDICAL_ACT = "MEDICAL_ACT",
  BIOLOGICAL_ACT = "BIOLOGICAL_ACT",
  CONSUMABLE_DEVICE = "CONSUMABLE_DEVICE",
}

export enum ProductUnit {
  TABLET = "TABLET",
  CAPSULE = "CAPSULE",
  PESSARY = "PESSARY",
  SUPPOSITORY = "SUPPOSITORY",
  BOX_OF_6_TABLETS = "BOX_OF_6_TABLETS",
  BOX_OF_7_PESSARIES = "BOX_OF_7_PESSARIES",
  BOX_OF_9_TABLETS = "BOX_OF_9_TABLETS",
  BOX_OF_12_TABLETS = "BOX_OF_12_TABLETS",
  BOX_OF_12_PESSARIES = "BOX_OF_12_PESSARIES",
  BOX_OF_14_TABLETS = "BOX_OF_14_TABLETS",
  BOX_OF_18_TABLETS = "BOX_OF_18_TABLETS",
  BOX_OF_18_PESSARIES = "BOX_OF_18_PESSARIES",
  BOX_OF_24_TABLETS = "BOX_OF_24_TABLETS",
  BOX_OF_1_PESSARY = "BOX_OF_1_PESSARY",
  BOX_OF_3_PESSARIES = "BOX_OF_3_PESSARIES",
  BOX_OF_6_PESSARIES = "BOX_OF_6_PESSARIES",
  BOTTLE = "BOTTLE",
  VIAL = "VIAL",
  AMPOULE = "AMPOULE",
  TUBE = "TUBE",
  TUBE_OF_15_TABLETS = "TUBE_OF_15_TABLETS",
  TUBE_OF_20_TABLETS = "TUBE_OF_20_TABLETS",
  TUBE_OF_50_STRIPS = "TUBE_OF_50_STRIPS",
  BOX = "BOX",
  SACHET = "SACHET",
  POT = "POT",
  ROLL = "ROLL",
  PIECE = "PIECE",
  DOSE = "DOSE",
  KIT_OF_ONE_DAY_DOSE = "KIT_OF_ONE_DAY_DOSE",
  PCS = "PCS",
  UNKNOWN = "UNKNOWN",
}

export enum MustPrescribedBy {
  ALL = "ALL",
}

export enum DrugAdministrationFrequency {
  CUSTOM_HOURS = "CUSTOM_HOURS",
}

export enum DepartmentInsurancePolicyMode {
  ALL = "ALL",
  ONLY = "ONLY",
  EXCEPT = "EXCEPT",
}

export enum DepartmentKind {
  CONSULTATION = "CONSULTATION",
  TRIAGE = "TRIAGE",
  LABORATORY = "LABORATORY",
  IMAGING = "IMAGING",
  WARD = "WARD",
  PHARMACY = "PHARMACY",
  PROCEDURE_ROOM = "PROCEDURE_ROOM",
  OTHER = "OTHER",
}

export enum VisitStatus {
  CREATED = "CREATED",
  IN_PROGRESS = "IN_PROGRESS",
  CANCELLED = "CANCELLED",
  COMPLETED = "COMPLETED",
  FINALISED = "FINALISED",
}

export enum VisitProductStatus {
  BILLED = "BILLED",
  EXEMPTED = "EXEMPTED",
  /**
   * The patient's share was waived but insurance still covers its normal amount.
   * Distinct from EXEMPTED where the entire line is zeroed.
   */
  PATIENT_SHARE_EXEMPTED = "PATIENT_SHARE_EXEMPTED",
  /** Was BILLED/EXEMPTED and reset by the edit-billing correction flow. Not settable by clients. */
  CORRECTION_PENDING = "CORRECTION_PENDING",
  UNPAID = "UNPAID",
  PENDING = "PENDING",
}

/**
 * Billing lifecycle state of a product line, separated from the exemption mode.
 * - UNBILLED: needs billing (legacy PENDING/UNPAID)
 * - BILLED: billed; `exemptionMode` records how (NONE = normal charge)
 * - CORRECTING: under an active billing correction (legacy CORRECTION_PENDING)
 */
export enum BillingState {
  UNBILLED = "UNBILLED",
  BILLED = "BILLED",
  CORRECTING = "CORRECTING",
}

export enum VisitDepartmentProductSource {
  USER = "USER",
  PROFILE = "PROFILE",
}

export enum BillingConfirmationStatus {
  CONFIRMED = "CONFIRMED",
  PENDING_OPERATOR_CONFIRMATION = "PENDING_OPERATOR_CONFIRMATION",
  REJECTED = "REJECTED",
}

export enum VisitDepartmentStatus {
  ACTIVE = "ACTIVE",
  PENDING = "PENDING",
  ON_HOLD = "ON_HOLD",
  BILLING = "BILLING",
  COMPLETED = "COMPLETED",
  FINALISED = "FINALISED",
  CANCELLED = "CANCELLED",
  DEPARTMENT_EDITING = "DEPARTMENT_EDITING",
}

export enum VisitDepartmentDiagnosisType {
  FINAL = "FINAL",
  HYPOTHESIS = "HYPOTHESIS",
}

export enum EncounterType {
  OUTPATIENT = "OUTPATIENT",
  INPATIENT_OBSERVATION = "INPATIENT_OBSERVATION",
  INPATIENT_ADMISSION = "INPATIENT_ADMISSION",
  FOLLOWUP = "FOLLOWUP",
}

export enum SearchIndexType {
  PRODUCTS = "PRODUCTS",
  PATIENTS = "PATIENTS",
  WORKERS = "WORKERS",
}

export enum VisitBillingStatus {
  UNPAID = "UNPAID",
  PARTIALLY_PAID = "PARTIALLY_PAID",
  PAID = "PAID",
}

/**
 * How a billed product line is covered. There is NO automatic insurance
 * assignment per product — each line must be explicit:
 * - PRIVATE: billed without insurance; patientInsuranceId must NOT be provided.
 * - INSURANCE: billed against an explicit insurance; patientInsuranceId is
 *   required and must be linked to the visit, belong to the visit's patient,
 *   be active (policy period covers today) and cover the product.
 */
export enum CoverageType {
  PRIVATE = "PRIVATE",
  INSURANCE = "INSURANCE",
}

export enum ClinicContactType {
  PHONE = "PHONE",
  EMAIL = "EMAIL",
  POBOX = "POBOX",
}

export enum FormStatus {
  DRAFT = "DRAFT",
  FINAL = "FINAL",
}

export enum FieldType {
  text = "text",
  email = "email",
  number = "number",
  date = "date",
  textarea = "textarea",
  actionListener = "actionListener",
  ordersListener = "ordersListener",
  select = "select",
  radio = "radio",
  checkbox = "checkbox",
  table = "table",
  labRecord = "labRecord",
  signature = "signature",
  file = "file",
  heading = "heading",
  paragraph = "paragraph",
  diagnosticRecord = "diagnosticRecord",
  medicationLongForm = "medicationLongForm",
  medicationMiniForm = "medicationMiniForm",
}

export enum TableMode {
  STATIC = "STATIC",
  DYNAMIC = "DYNAMIC",
}

export enum ConditionalCondition {
  equals = "equals",
  not_equals = "not_equals",
  contains = "contains",
  not_contains = "not_contains",
  greater_than = "greater_than",
  less_than = "less_than",
  is_empty = "is_empty",
  is_not_empty = "is_not_empty",
  hasItem = "hasItem",
}

export enum AnswerStatus {
  DRAFT = "DRAFT",
  FINAL = "FINAL",
  SUBMITTED = "SUBMITTED",
}

export enum NoteType {
  BILLING = "BILLING",
  FORMS = "FORMS",
  CONSULTATION = "CONSULTATION",
  ADMIN = "ADMIN",
  PUBLIC = "PUBLIC",
}

export enum VisitPreInstructionProductStatus {
  PENDING = "PENDING",
  ONGOING = "ONGOING",
  COMPLETED = "COMPLETED",
  REJECTED = "REJECTED",
}

export enum PaymentMethod {
  CASH = "CASH",
  MOBILE_MONEY = "MOBILE_MONEY",
  CARD = "CARD",
  BANK_TRANSFER = "BANK_TRANSFER",
  CHEQUE = "CHEQUE",
  MIXED = "MIXED",
  NONE = "NONE",
}

/**
 * Indicates the source of the patient share percentage applied to a billing line.
 */
export enum ExemptionType {
  NONE = "NONE",
  PATIENT_SHARE = "PATIENT_SHARE",
  FULL = "FULL",
}

export enum PatientShareSource {
  /** Per-line override provided during billing (highest priority). */
  OVERRIDE = "OVERRIDE",
  /** Matched an InsuranceCoverage (dept + encounter type). */
  RULE = "RULE",
  /** Fell back to PatientInsurance.patientSharePercentage (patient-specific default). */
  PATIENT_DEFAULT = "PATIENT_DEFAULT",
  /** Fell back to getBasePatientSharePercentage(InsuranceProvider). */
  PROVIDER_DEFAULT = "PROVIDER_DEFAULT",
  /** Line was exempted (FULL or PATIENT_SHARE exemption). */
  EXEMPTED = "EXEMPTED",
}

// ============================================
// COVERAGE RULES
// ============================================

/**
 * InsuranceCoverage - Per-department/encounter-type patient share override
 * for an insurance provider. Nullable dept/encounterType means "applies to all".
 */
export interface InsuranceCoverage {
  id: string;
  insuranceProviderId: string;
  insuranceProviderName: string;
  departmentId?: string | null;
  departmentName?: string | null;
  encounterType?: EncounterType | null;
  patientSharePercentage: number;
  createdAt: string;
  updatedAt: string;
}

// ============================================
// RESPONSE INTERFACES
// ============================================

export interface ApiMessage {
  text: string;
  type: string;
}

export interface ApiResponse<T = unknown> {
  status: ResponseStatus | string;
  message?: string;
  data?: T;
  messages?: ApiMessage[];
}

export interface PaginationInfo {
  total: number;
  perPage: number;
  currentPage: number;
  totalPages: number;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination?: PaginationInfo;
}

// ============================================
// CORE ENTITIES
// ============================================

export type FontSizePreference = 'sm' | 'md' | 'lg' | 'xl';

export interface UserSetting {
  id?: string | null;
  workerId?: string | null;
  fontSize?: FontSizePreference | string | null;
  theme?: string | null;
  settingsJson?: any;
  createdAt?: string | null;
  updatedAt?: string | null;
}

/**
 * Worker - Represents a clinic staff member
 * Replaces legacy "User" type - aligned with GraphQL schema
 */
export interface Worker {
  id: string;
  firstName: string;
  lastName?: string | null;
  email?: string | null;
  phoneNumber?: string | null;
  username?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  profilePhotoUrl?: string | null;
  accountStatus: AccountStatus;
  roles: RoleName[];
  departments: Department[];
  settings?: UserSetting | null;
  createdAt: string;
  updatedAt: string;
  // Legacy field compatibility
  name?: string;
  title?: string;
}

/**
 * Patient - Represents a clinic patient
 */
export interface Patient {
  id: string;
  firstName: string;
  middleName?: string | null;
  lastName?: string | null;
  fullName?: string | null;
  patientIdentifier?: string | null;
  dateOfBirth: string;
  age?: number | null;
  gender: Gender;
  primaryPhoneNumber?: string | null;
  alternativePhone?: string | null;
  cell?: string | null;
  village?: string | null;
  city?: string | null;
  district?: string | null;
  postalAddress?: string | null;
  nationalIdNumber?: string | null;
  passportNumber?: string | null;
  emergencyContactName?: string | null;
  emergencyContactRelationship?: string | null;
  emergencyContactPhoneNumber?: string | null;
  patientInsurances: PatientInsurance[];
  lastVisit?: Visit | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * DepartmentProfile - A named set of products a department can be configured with.
 * One profile per department is marked as the default (isDefault).
 */
export interface DepartmentProfile {
  id: string;
  name: string;
  encounterType: EncounterType;
  isDefault: boolean;
  products: Product[];
  createdAt: string;
  updatedAt: string;
}

/**
 * Department - Represents a clinic department (e.g., Pediatrics, Maternity)
 */
export interface Department {
  id: string;
  name: string;
  kind: DepartmentKind;
  insurancePolicyMode: DepartmentInsurancePolicyMode;
  insurancePolicies: InsuranceProvider[];
  profiles: DepartmentProfile[];
  nursing: boolean;
  supportRequests: boolean;
  requestsProducts: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * InsuranceProvider - Health insurance company
 */
export interface InsuranceProvider {
  id: string;
  insuranceName: string;
  acronym?: string | null;
  coverages: InsuranceCoverage[];
  supportedByClinic: boolean;
  iconUrl?: string | null;
  createdAt: string;
  updatedAt: string;
  // Legacy field compatibility
  name?: string;
}

/** Helper to get the base (no-conditions) coverage percentage from a provider. */
export function getBasePatientSharePercentage(provider: InsuranceProvider): number {
  return provider.coverages.find(
    (c) => !c.departmentId && !c.encounterType,
  )?.patientSharePercentage ?? 0;
}

/**
 * PatientInsurance - Link between patient and insurance provider
 */
export interface PatientInsurance {
  id: string;
  patient: Patient;
  insuranceProvider: InsuranceProvider;
  insuranceCardNumber: string;
  providingCompanyOrEmployer?: string | null;
  principalMember: boolean;
  principalMemberName?: string | null;
  principalMemberPhoneNumber?: string | null;
  validFrom: string;
  validUntil: string;
  deactivated: boolean;
  /** Optional patient-specific default patient share percentage (0-100). Null = use rules then provider default. */
  patientSharePercentage?: number | null;
  /** Reference to an InsuranceCoverage record that defines the patient's share. */
  patientShareCoverageId?: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Fixed standardized product categories for clinical inventory, act cataloging, and department alignment.
 */
export const FIXED_PRODUCT_CATEGORIES = [
  "Consultations",
  "Ophthalmology",
  "Dental",
  "Imaging / Radiology",
  "Laboratory",
  "Pharmacy / Medicines",
  "Surgery / Procedures",
  "Consumables & Devices",
  "Physiotherapy & Rehabilitation",
  "Maternity & Obstetrics",
  "Emergency & Critical Care",
  "General & Administrative",
] as const;

export type FixedProductCategory = (typeof FIXED_PRODUCT_CATEGORIES)[number];

/**
 * Product - Medical product, drug, or consumable
 */
export interface Product {
  id: string;
  name: string;
  genericName?: string | null;
  code: string;
  description: string;
  type: ProductType;
  unit: ProductUnit;
  metadata?: Record<string, unknown> | null;
  privateRhicPrice?: number | null;
  clinicPrice?: number | null;
  notPaid: boolean;
  quantifiable?: boolean;
  insuranceCoverages: ProductInsuranceCoverage[];
  createdAt: string;
  updatedAt: string;
}

/**
 * ProductInsuranceCoverage - Insurance coverage details for a product
 */
export interface ProductInsuranceCoverage {
  id: string;
  insuranceProvider: InsuranceProvider;
  cost: number;
  covered: boolean;
  notPaid: boolean;
  requireMedicalAdvisor: boolean;
  mustPrescribedBy: MustPrescribedBy;
  drugAdministrationFrequency: DrugAdministrationFrequency;
  authorizationRequestReasons: string[];
  createdAt: string;
  updatedAt: string;
}

// ============================================
// VISIT ENTITIES
// ============================================

/**
 * Visit - Represents a patient's visit/encounter
 */
export interface Visit {
  id: string;
  patient: Patient;
  status: VisitStatus;
  visitDate: string;
  linkedInsurances: PatientInsurance[];
  departments: VisitDepartment[];
  vitalSigns: VisitVitalSignsGroup[];
  estimatedTotal?: number | null;
  estimatedInsurancePay?: number | null;
  estimatedPatientPay?: number | null;
  quickBillEligible?: boolean | null;
  currentLocations?: string | null;
  nextLocations?: string | null;
  activeEpisodeCount?: number | null;
  isDischarged?: boolean | null;
  hasReturnedFromBilling?: boolean | null;
  lastReturnReason?: string | null;
  hasPendingResults?: boolean | null;
  lastFlowActivityAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface VisitPriceEstimate {
  id: string;
  visitDepartmentProduct: VisitDepartmentProduct;
  appliedPatientInsurance?: PatientInsurance | null;
  resolvedPatientSharePct: number;
  patientShareSource?: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  insuranceCoveredAmount: number;
  patientPayableAmount: number;
  createdAt: string;
}

export interface LastDepartmentVisitInfo {
  visitId: string;
  visitDepartment: VisitDepartment;
}

export interface LastPatientDepartmentVisitOutput {
  lastVisit?: Visit | null;
  lastDepartmentVisit?: LastDepartmentVisitInfo | null;
}

/**
 * VisitDepartmentNotesSummary - Summary of notes for a visit department
 */
export interface VisitDepartmentNotesSummary {
  totalNotes: number;
  newNotes: number;
}

/**
 * VisitDepartment - Department services rendered during a visit
 */
export interface VisitDepartment {
  id: string;
  department: Department;
  status: VisitDepartmentStatus;
  encounterType: EncounterType;
  profile?: DepartmentProfile | null;
  startedAt?: string | null;
  completedAt?: string | null;
  addedBy?: Worker | null;
  completedBy?: Worker | null;
  processors: Worker[];
  childVisitDepartments: VisitDepartment[];
  products: VisitDepartmentProduct[];
  diagnostics?: VisitDepartmentDiagnosis[] | null;
  symptoms?: VisitDepartmentSymptom[] | null;
  hasFinalizedConsultationAnswers?: boolean | null;
  hasBillableProducts?: boolean | null;
  medications?: VisitDepartmentMedication[] | null;
  preInstructions: VisitPreInstruction[];
  notes?: VisitDepartmentNotesSummary | null;
  billing?: VisitDepartmentBilling | null;
  answerId?: string | null;
  awaitingRole?: string | null;
  awaitingSince?: string | null;
  lastRoutingAction?: string | null;
  previousDepartment?: Department | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * VisitDepartmentProduct - Product/service billed during a visit
 */
export interface VisitDepartmentProduct {
  id: string;
  product: Product;
  quantity: number;
  status: VisitProductStatus;
  /** Billing lifecycle state — preferred over `status` for billed checks. */
  billingState?: BillingState | null;
  /** Exemption mode — only meaningful when billingState is BILLED. */
  exemptionMode?: ExemptionType | null;
  source?: VisitDepartmentProductSource | null;
  addedBy?: Worker | null;
  billedBy?: Worker | null;
  confirmedBy?: Worker | null;
  billingConfirmationStatus?: BillingConfirmationStatus | null;
  processor?: Worker | null;
  billingItem?: VisitBillingItem | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * VisitDepartmentDiagnosis - Diagnosis for a department visit
 */
export interface VisitDepartmentDiagnosis {
  id: string;
  diagnosisName: string;
  icd11Code?: string | null;
  type: VisitDepartmentDiagnosisType;
  notes: string;
  createdAt: string;
}

export interface VisitDepartmentSymptom {
  id: string;
  symptomName: string;
  sonomedId?: string | null;
  notes: string;
  createdAt: string;
}

/**
 * VisitDepartmentMedication - Medication prescribed during a visit
 */
export interface VisitDepartmentMedication {
  id: string;
  medicationName: string;
  instructions: string;
  createdAt: string;
}

/**
 * VisitVitalSignsGroup - Group of vital signs recorded at a point in time
 */
export interface VisitVitalSignsGroup {
  id: string;
  addedBy?: Worker | null;
  createdAt: string;
  measurements: VitalMeasurement[];
}

/**
 * VitalMeasurement - Individual vital sign measurement
 */
export interface VitalMeasurement {
  id: string;
  measurementName: string;
  value: string;
  unit: string;
  createdAt: string;
}

/**
 * VisitPreInstruction - Pre-discharge instructions with medications or products
 */
export interface VisitPreInstruction {
  id: string;
  type: string;
  note?: string | null;
  addedBy?: Worker | null;
  medications: VisitPreInstructionMedication[];
  products: VisitPreInstructionProduct[];
  createdAt: string;
}

/**
 * VisitPreInstructionMedication - Medication in pre-discharge instruction
 */
export interface VisitPreInstructionMedication {
  id: string;
  medName: string;
  dosage?: string | null;
  route?: string | null;
  frequency?: string | null;
  duration?: string | null;
  quantity?: string | null;
  otherInstructions?: string | null;
  createdAt: string;
}

/**
 * VisitPreInstructionProduct - Product in pre-discharge instruction
 */
export interface VisitPreInstructionProduct {
  id: string;
  product?: Product | null;
  quantity?: number | null;
  requestedBy?: Worker | null;
  status: VisitPreInstructionProductStatus;
  processedBy?: Worker | null;
  createdAt: string;
  updatedAt: string;
}

// ============================================
// BILLING ENTITIES
// ============================================

/**
 * VisitBilling - Main billing record for a visit (one per billing version)
 */
export interface VisitBilling {
  id: string;
  visitId: string;
  departments: VisitDepartmentBilling[];
  version?: VisitBillingVersion | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * VisitBillingVersion - Immutable billing version marker. The "current bill"
 * is always the latest version; older versions exist for audit only.
 */
export interface VisitBillingVersion {
  id: string;
  version: number;
}

/**
 * VisitDepartmentBilling - Billing for a department visit
 */
export interface VisitDepartmentBilling {
  id: string;
  visitDepartment: VisitDepartment;
  status: VisitBillingStatus;
  totalAmount: number;
  insuranceCoveredAmount: number;
  patientPayableAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  payments: VisitBillingPayment[];
  insuranceBillings: DepartmentInsuranceBilling[];
  version?: VisitBillingVersion | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * DepartmentInsuranceBilling - Insurance-specific billing for a department
 */
export interface DepartmentInsuranceBilling {
  id: string;
  patientInsurance?: PatientInsurance | null;
  status: VisitBillingStatus;
  totalAmount: number;
  insuranceCoveredAmount: number;
  patientPayableAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  outstandingType?: string | null;
  outstandingReason?: string | null;
  items: VisitBillingItem[];
  billingDate?: string | null;
  invoiceUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * VisitBillingItem - Individual item in billing
 */
export interface VisitBillingItem {
  id: string;
  visitDepartmentProductId: string;
  productId: string;
  productName: string;
  unitPriceSnapshot: number;
  quantitySnapshot: number;
  insuranceCoveredAmount: number;
  patientPayableAmount: number;
  /** Applied patient share percentage (0-100) for this line. */
  appliedPatientSharePct?: number | null;
  /** Source of the applied percentage. */
  patientShareSource?: PatientShareSource | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * VisitBillingPayment - Payment record for billing
 */
export interface VisitBillingPayment {
  id: string;
  amount: number;
  paymentMethod: PaymentMethod;
  reference?: string | null;
  createdAt: string;
  updatedAt: string;
}

// ============================================
// FORM ENTITIES
// ============================================

/**
 * Form - Medical consultation form
 */
export interface Form {
  id: string;
  departmentId: string;
  title: string;
  description?: string | null;
  status: FormStatus;
  version: string;
  createdAt: string;
  updatedAt: string;
  sections?: FormSection[] | null;
  fields?: FormField[] | null;
  actions?: FormAction[] | null;
}

/**
 * FormVersion - Version of a form
 */
export interface FormVersion {
  id: string;
  formId: string;
  departmentId: string;
  title: string;
  description?: string | null;
  status: FormStatus;
  version: string;
  createdAt: string;
  updatedAt: string;
  sections?: FormSection[] | null;
  fields?: FormField[] | null;
  actions?: FormAction[] | null;
}

/**
 * FormSection - Section within a form
 */
export interface FormSection {
  id: string;
  title: string;
  boldTitle: boolean;
  italicTitle: boolean;
  underlineTitle: boolean;
  centerTitle: boolean;
  columns: number;
  order: number;
  fields?: FormField[] | null;
}

/**
 * FormField - Field within a form section
 */
export interface FormField {
  id: string;
  label: string;
  type: FieldType;
  placeholder?: string | null;
  required: boolean;
  order: number;
  hideLabel: boolean;
  boldLabel: boolean;
  italicLabel: boolean;
  underlineLabel: boolean;
  centerLabel: boolean;
  options?: string[] | null;
  tableConfig?: TableConfig | null;
  conditionalRendering?: ConditionalRendering | null;
}

/**
 * FormAction - Action associated with a form (e.g., procedures, products)
 */
export interface FormAction {
  id: string;
  name: string;
  type: string;
  quantity: number;
  price: number;
  isQuantifiable: boolean;
  backendId?: string | null;
  billingConfirmationStatus?: BillingConfirmationStatus | null;
  confirmedByName?: string | null;
}

/**
 * TableConfig - Configuration for table fields in forms
 */
export interface TableConfig {
  mode: TableMode;
  rows?: number | null;
  columns?: number | null;
  headerPlacement?: string | null;
  columnHeaders?: string[] | null;
  rowHeaders?: string[] | null;
}

/**
 * ConditionalRendering - Conditional logic for form fields
 */
export interface ConditionalRendering {
  dependsOn: string;
  condition: ConditionalCondition;
  value?: string | null;
  itemType?: string | null;
}

/**
 * ConsultationAnswer - Answers to a consultation form
 */
export interface ConsultationAnswer {
  id?: string | null;
  consultationId?: string | null;
  visitId?: string | null;
  patientId?: string | null;
  departmentId?: string | null;
  status?: AnswerStatus | null;
  answers?: string | null;
  submittedAt?: string | null;
  updatedAt?: string | null;
  dedicatedForm: Form;
}

// ============================================
// CLINIC ENTITIES
// ============================================

/**
 * ClinicProfile - Clinic information and metadata
 */
export interface ClinicProfile {
  id: string;
  name?: string | null;
  username?: string | null;
  address?: string | null;
  contacts: ClinicContact[];
  tinNumber?: string | null;
  logoUrl?: string | null;
  metadata?: ClinicMetadata[] | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * ClinicContact - Contact information for clinic
 */
export interface ClinicContact {
  contactType: ClinicContactType;
  value: string;
  description?: string | null;
}

/**
 * ClinicMetadata - Metadata for clinic
 */
export interface ClinicMetadata {
  key: string;
  value: string;
}

// ============================================
// AUDIT
// ============================================

/**
 * AuditLog - Record of system actions
 */
export interface AuditLog {
  id: string;
  action: string;
  details?: string | null;
  timestamp: string;
}

export interface DischargeVisitInput {
  visitId: string;
  departmentId?: string | null;
  note?: string | null;
}

export interface SendBackVisitInput {
  visitId: string;
  fromDepartmentId: string;
  targetDepartmentId?: string | null;
  note?: string | null;
}

export interface SendVisitToNextInput {
  visitId: string;
  fromDepartmentId: string;
  targetDepartmentId: string;
  note?: string | null;
}

// ============================================
// LEGACY TYPE ALIASES FOR BACKWARD COMPATIBILITY
// ============================================

/**
 * @deprecated Use Worker instead
 */
export type User = Worker;

/**
 * @deprecated Use InsuranceProvider instead
 */
export type Insurance = InsuranceProvider;
