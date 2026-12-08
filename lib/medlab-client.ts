/**
 * Typed same-origin REST client for the standalone MedLab service
 * proxied via Next.js rewrite `/api/lab/:path*` -> `${LAB_API_BASE_URL}/api/lab/:path*`.
 */

export interface PatientContextSnapshot {
  date_of_birth: string
  sex: string
  is_pregnant?: boolean | null
  gestational_weeks?: number | null
  fasting?: boolean | null
  encounter_type?: string | null
}

export type BillingStatus = "PENDING_BILLING" | "BILLED" | "WAIVED" | "CANCELLED"
export type OrderPriority = "ROUTINE" | "URGENT" | "STAT"
export type OrderStatus =
  | "ORDERED"
  | "ACCEPTED"
  | "IN_PROGRESS"
  | "PARTIALLY_RELEASED"
  | "COMPLETED"
  | "CANCELLED"
export type OrderItemStatus =
  | "ORDERED"
  | "ACCEPTED"
  | "IN_PROGRESS"
  | "RESULTED"
  | "VERIFIED"
  | "RELEASED"
  | "CANCELLED"
  | "DISMISSED"
export type SpecimenStatus =
  | "PENDING_COLLECTION"
  | "COLLECTED"
  | "RECEIVED"
  | "ACCEPTED"
  | "PROCESSING"
  | "COMPLETED"
  | "REJECTED"
export type ResultArchetype =
  | "NUMERIC"
  | "TEXT"
  | "BOOLEAN"
  | "QUALITATIVE"
  | "ENUM"
  | "RATIO"
  | "RANGE"
  | "DATE"
  | "DATETIME"
  | "NARRATIVE"
  | "ORGANISM"
  | "SUSCEPTIBILITY"
  | "PANEL"
  | "CALCULATED"

export interface LabDepartment {
  id: string
  code: string
  name: string
  description?: string | null
  status: string
}

export interface LabSpecimenType {
  id: string
  code: string
  name: string
  snomedCode?: string | null
  description?: string | null
  status: string
}

export interface LabUnit {
  id: string
  code: string
  displayName: string
  ucumCode: string
  description?: string | null
}

export interface LabExamination {
  id: string
  code: string
  name: string
  description?: string | null
  externalProductId?: string | null
  linkedProductIds?: string[]
  requiresFastingContext?: boolean
  requiresPregnancyContext?: boolean
  departmentId: string
  loincCode?: string | null
  status: string
}

export interface LabExaminationVersion {
  id: string
  examinationId: string
  versionNumber: number
  defaultSpecimenTypeId?: string | null
  status: "DRAFT" | "ACTIVE" | "RETIRED"
  effectiveFrom?: string | null
}

export interface LabComponentDefinition {
  id: string
  componentKey: string
  code: string
  name: string
  description?: string | null
  defaultArchetype: ResultArchetype
  loincCode?: string | null
}

export interface LabComponentVersion {
  id: string
  componentDefinitionId: string
  versionNumber: number
  archetype: ResultArchetype
  dataType: string
  defaultUnitId?: string | null
  precision?: number | null
  status: "DRAFT" | "ACTIVE" | "RETIRED"
}

export interface LabExamComponent {
  id: string
  examinationVersionId: string
  componentDefinitionId: string
  componentVersionId: string
  displayOrder: number
  required: boolean
  visible: boolean
  sectionName?: string | null
}

export interface LabOrderItem {
  id: string
  examinationId: string
  examinationVersionId: string
  externalOrderItemRef?: string | null
  billingStatus: BillingStatus
  billingOverrideReason?: string | null
  priority: OrderPriority
  status: OrderItemStatus
  orderedAt: string
  instructions?: string | null
  cancellationReason?: string | null
  cancelledAt?: string | null
}

export interface LabOrder {
  id: string
  orderNumber: string
  patientId: string
  visitId?: string | null
  encounterId?: string | null
  patientContextSnapshot: PatientContextSnapshot
  orderedBy: string
  orderedAt: string
  priority: OrderPriority
  clinicalInformation?: string | null
  status: OrderStatus
  items: LabOrderItem[]
}

export interface LabSpecimen {
  id: string
  orderId: string
  accessionNumber: string
  specimenTypeId: string
  collectedAt?: string | null
  receivedAt?: string | null
  status: SpecimenStatus
  rejectionReason?: string | null
  notes?: string | null
}

export interface LabTestRun {
  id: string
  orderItemId: string
  examinationVersionId: string
  runNumber: number
  status: "IN_PROGRESS" | "COMPLETED" | "FAILED" | "CANCELLED"
  startedAt: string
  completedAt?: string | null
}

export interface LabResultSet {
  id: string
  testRunId: string
  examinationVersionId: string
  readingNumber: number
  revisionNumber: number
  status: "PRELIMINARY" | "VERIFIED" | "RELEASED" | "CANCELLED"
  revisionState: "PENDING" | "CURRENT" | "SUPERSEDED"
  supersedesResultSetId?: string | null
  amendmentReason?: string | null
  verifiedAt?: string | null
  releasedAt?: string | null
}

export interface LabResult {
  id: string
  resultSetId: string
  componentDefinitionId: string
  componentVersionId: string
  valueType: ResultArchetype
  numericValue?: number | null
  textValue?: string | null
  booleanValue?: boolean | null
  codedValue?: string | null
  originalUnitId?: string | null
  normalizedUnitId?: string | null
  abnormalFlag?: "NORMAL" | "LOW" | "HIGH" | "ABNORMAL" | "INDETERMINATE" | null
  criticalFlag: "NONE" | "CRITICAL_LOW" | "CRITICAL_HIGH" | "CRITICAL"
  referenceRangeSnapshot?: Record<string, unknown> | null
  observedAt: string
}

export interface CreateLabOrderItemPayload {
  examinationId?: string
  externalProductId?: string
  externalOrderItemRef?: string
  billingStatus?: BillingStatus
  priority?: OrderPriority
  instructions?: string
}

export interface CreateLabOrderPayload {
  patientId: string
  visitId?: string
  encounterId?: string
  patientContextSnapshot: PatientContextSnapshot
  priority?: OrderPriority
  clinicalInformation?: string
  idempotencyKey?: string
  items: CreateLabOrderItemPayload[]
}

export interface MedLabApiResponse<T> {
  status: string
  message?: string
  data?: T
  timestamp?: string
}

async function medlabFetch<T>(path: string, init: RequestInit = {}): Promise<MedLabApiResponse<T>> {
  const token = typeof window !== "undefined" ? localStorage.getItem("authToken") : null
  const headers = new Headers(init.headers || {})
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json")
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`)
  }

  const res = await fetch(`/api/lab/v1${path}`, {
    ...init,
    headers,
  })

  const json = (await res.json().catch(() => ({}))) as MedLabApiResponse<T>
  if (!res.ok) {
    throw new Error(json?.message || `MedLab request failed (${res.status})`)
  }
  return json
}

// ── Orders ───────────────────────────────────────────────────────────────────
export const createLabOrder = (payload: CreateLabOrderPayload) =>
  medlabFetch<LabOrder>("/orders", { method: "POST", body: JSON.stringify(payload) })

export const listLabQueue = (statuses?: OrderStatus[]) => {
  const qs = statuses && statuses.length > 0 ? `?${statuses.map((s) => `status=${s}`).join("&")}` : ""
  return medlabFetch<LabOrder[]>(`/orders/queue${qs}`)
}

export const getLabOrder = (orderId: string) => medlabFetch<LabOrder>(`/orders/${orderId}`)

export const listLabOrdersByEncounter = (encounterId: string) =>
  medlabFetch<LabOrder[]>(`/orders?encounterId=${encodeURIComponent(encounterId)}`)

export const overrideItemBilling = (orderItemId: string, reason: string) =>
  medlabFetch<LabOrderItem>(`/orders/items/${orderItemId}/billing-override`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  })

export const cancelLabOrderItem = (orderItemId: string, reason?: string) =>
  medlabFetch<LabOrderItem>(`/orders/items/${orderItemId}/cancel`, {
    method: "POST",
    body: JSON.stringify({ reason: reason || "" }),
  })

export const deleteLabOrderItem = (orderItemId: string) =>
  medlabFetch<void>(`/orders/items/${orderItemId}`, {
    method: "DELETE",
  })

// ── Specimens ────────────────────────────────────────────────────────────────
export const listOrderSpecimens = (orderId: string) =>
  medlabFetch<LabSpecimen[]>(`/specimens?orderId=${encodeURIComponent(orderId)}`)

export const listOrderItemSpecimens = (orderItemId: string) =>
  medlabFetch<LabSpecimen[]>(`/specimens/by-order-item/${encodeURIComponent(orderItemId)}`)

export const collectSpecimen = (payload: {
  orderId: string
  specimenTypeId: string
  orderItemIds: string[]
  notes?: string
}) => medlabFetch<LabSpecimen>("/specimens/collect", { method: "POST", body: JSON.stringify(payload) })

export const receiveSpecimen = (specimenId: string) =>
  medlabFetch<LabSpecimen>(`/specimens/${specimenId}/receive`, { method: "POST" })

export const acceptSpecimen = (specimenId: string) =>
  medlabFetch<LabSpecimen>(`/specimens/${specimenId}/accept`, { method: "POST" })

export const rejectSpecimen = (specimenId: string, reason: string) =>
  medlabFetch<LabSpecimen>(`/specimens/${specimenId}/reject`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  })

// ── Test Runs & Result Sets ──────────────────────────────────────────────────
export const listTestRuns = (orderItemId: string) =>
  medlabFetch<LabTestRun[]>(`/test-runs?orderItemId=${encodeURIComponent(orderItemId)}`)

export const startTestRun = (payload: {
  orderItemId: string
  specimens: Array<{ specimenId: string; role?: string; sequenceNumber?: number; timepointLabel?: string }>
}) => medlabFetch<LabTestRun>("/test-runs", { method: "POST", body: JSON.stringify(payload) })

export const listResultSets = (testRunId: string) =>
  medlabFetch<LabResultSet[]>(`/result-sets?testRunId=${encodeURIComponent(testRunId)}`)

export const createResultSet = (testRunId: string, readingNumber = 1) =>
  medlabFetch<LabResultSet>("/result-sets", {
    method: "POST",
    body: JSON.stringify({ testRunId, readingNumber }),
  })

export const listObservations = (resultSetId: string) =>
  medlabFetch<LabResult[]>(`/result-sets/${resultSetId}/observations`)

export type RecordObservationPayload = {
  componentDefinitionId: string
  numericValue?: number | null
  textValue?: string | null
  booleanValue?: boolean | null
  codedValue?: string | null
  originalUnitId?: string | null
  resultSource?: "MANUAL" | "ANALYZER" | "CALCULATED" | "EXTERNAL_LAB" | "HISTORICAL_IMPORT"
}

export const recordObservation = (
  resultSetId: string,
  payload: RecordObservationPayload,
) =>
  medlabFetch<LabResult>(`/result-sets/${resultSetId}/observations`, {
    method: "POST",
    body: JSON.stringify(payload),
  })

export const recordObservationsBatch = (
  resultSetId: string,
  observations: RecordObservationPayload[],
) =>
  medlabFetch<LabResult[]>(`/result-sets/${resultSetId}/observations/batch`, {
    method: "POST",
    body: JSON.stringify({ observations }),
  })

export const verifyResultSet = (resultSetId: string) =>
  medlabFetch<LabResultSet>(`/result-sets/${resultSetId}/verify`, { method: "POST" })

export const releaseResultSet = (resultSetId: string) =>
  medlabFetch<LabResultSet>(`/result-sets/${resultSetId}/release`, { method: "POST" })

export const releaseAllOrderResults = (orderId: string) =>
  medlabFetch<LabResultSet[]>(`/result-sets/orders/${orderId}/release-all`, { method: "POST" })

export const amendResultSet = (resultSetId: string, amendmentReason: string) =>
  medlabFetch<LabResultSet>(`/result-sets/${resultSetId}/amend`, {
    method: "POST",
    body: JSON.stringify({ amendmentReason }),
  })

// ── Catalogue Admin ──────────────────────────────────────────────────────────
export const listLabDepartments = () => medlabFetch<LabDepartment[]>("/catalogue/departments")
export const createLabDepartment = (payload: { code: string; name: string; description?: string }) =>
  medlabFetch<LabDepartment>("/catalogue/departments", { method: "POST", body: JSON.stringify(payload) })

export const listSpecimenTypes = () => medlabFetch<LabSpecimenType[]>("/catalogue/specimen-types")
export const createSpecimenType = (payload: { code: string; name: string; snomedCode?: string }) =>
  medlabFetch<LabSpecimenType>("/catalogue/specimen-types", { method: "POST", body: JSON.stringify(payload) })

export const listUnits = () => medlabFetch<LabUnit[]>("/catalogue/units")
export const createUnit = (payload: { code: string; displayName: string; ucumCode: string }) =>
  medlabFetch<LabUnit>("/catalogue/units", { method: "POST", body: JSON.stringify(payload) })

export const listExaminations = () => medlabFetch<LabExamination[]>("/catalogue/examinations")
export const createExamination = (payload: {
  code: string
  name: string
  departmentId: string
  externalProductId?: string | null
  loincCode?: string | null
}) => medlabFetch<LabExamination>("/catalogue/examinations", { method: "POST", body: JSON.stringify(payload) })

export const linkExaminationProduct = (examinationId: string, externalProductId: string | null) =>
  medlabFetch<LabExamination>(`/catalogue/examinations/${examinationId}/product`, {
    method: "PATCH",
    body: JSON.stringify({ externalProductId }),
  })

export const setExaminationProducts = (examinationId: string, externalProductIds: string[]) =>
  medlabFetch<LabExamination>(`/catalogue/examinations/${examinationId}/products`, {
    method: "PUT",
    body: JSON.stringify({ externalProductIds }),
  })

export const createExamDraftVersion = (examinationId: string, defaultSpecimenTypeId?: string) =>
  medlabFetch<LabExaminationVersion>(`/catalogue/examinations/${examinationId}/versions`, {
    method: "POST",
    body: JSON.stringify({ defaultSpecimenTypeId: defaultSpecimenTypeId || null, configuration: {} }),
  })

export const activateExamVersion = (versionId: string) =>
  medlabFetch<LabExaminationVersion>(`/catalogue/examination-versions/${versionId}/activate`, {
    method: "POST",
  })

export const listComponents = () => medlabFetch<LabComponentDefinition[]>("/catalogue/components")
export const createComponent = (payload: {
  componentKey: string
  code: string
  name: string
  defaultArchetype: ResultArchetype
}) => medlabFetch<LabComponentDefinition>("/catalogue/components", { method: "POST", body: JSON.stringify(payload) })

export const createComponentVersion = (
  componentDefId: string,
  payload: {
    archetype: ResultArchetype
    dataType: string
    defaultUnitId?: string | null
    precision?: number | null
    validationConfiguration?: Record<string, unknown>
  },
) =>
  medlabFetch<LabComponentVersion>(`/catalogue/components/${componentDefId}/versions`, {
    method: "POST",
    body: JSON.stringify(payload),
  })

export const activateComponentVersion = (versionId: string) =>
  medlabFetch<LabComponentVersion>(`/catalogue/component-versions/${versionId}/activate`, {
    method: "POST",
  })

export const listExamComponents = (examVersionId: string) =>
  medlabFetch<LabExamComponent[]>(`/catalogue/examination-versions/${examVersionId}/components`)

export const attachExamComponent = (
  examVersionId: string,
  payload: { componentDefinitionId: string; componentVersionId: string; displayOrder?: number; required?: boolean },
) =>
  medlabFetch<LabExamComponent>(`/catalogue/examination-versions/${examVersionId}/components`, {
    method: "POST",
    body: JSON.stringify(payload),
  })

export const addReferenceRange = (
  componentVersionId: string,
  payload: {
    sexContext?: string
    ageMinDays?: number | null
    ageMaxDays?: number | null
    pregnancyContext?: string
    gestationalMinWeeks?: number | null
    gestationalMaxWeeks?: number | null
    fastingContext?: string
    lowerLimit?: number | null
    upperLimit?: number | null
    unitId?: string | null
    interpretationText?: string | null
  },
) =>
  medlabFetch<LabReferenceRange>(`/catalogue/component-versions/${componentVersionId}/reference-ranges`, {
    method: "POST",
    body: JSON.stringify(payload),
  })

export interface LabComponentOption {
  id: string
  componentVersionId: string
  code: string
  displayName: string
  snomedCode?: string | null
  displayOrder: number
  status: string
}

export interface LabReferenceRange {
  id: string
  componentVersionId: string
  specimenTypeId?: string | null
  methodId?: string | null
  sexContext: string
  ageMinDays?: number | null
  ageMaxDays?: number | null
  pregnancyContext: string
  gestationalMinWeeks?: number | null
  gestationalMaxWeeks?: number | null
  fastingContext: string
  lowerLimit?: number | null
  upperLimit?: number | null
  lowerInclusive: boolean
  upperInclusive: boolean
  unitId?: string | null
  interpretationText?: string | null
  status: string
}

export interface LabCriticalThreshold {
  id: string
  componentVersionId: string
  sexContext: string
  criticalLow?: number | null
  criticalHigh?: number | null
  unitId?: string | null
  requireAckBeforeRelease: boolean
  status: string
}

export interface ExamFieldDetail {
  examComponentId: string
  displayOrder: number
  required: boolean
  visible: boolean
  sectionName?: string | null
  componentDefinition: LabComponentDefinition
  componentVersion: LabComponentVersion
  allowedUnitIds?: string[]
  options: LabComponentOption[]
  referenceRanges: LabReferenceRange[]
  criticalThresholds: LabCriticalThreshold[]
}

export interface ExaminationDetailResponse {
  examination: LabExamination
  activeVersion: LabExaminationVersion | null
  fields: ExamFieldDetail[]
}

export interface ComponentDetailResponse {
  definition: LabComponentDefinition
  activeVersion: LabComponentVersion | null
  allowedUnitIds?: string[]
  options: LabComponentOption[]
  referenceRanges: LabReferenceRange[]
  criticalThresholds: LabCriticalThreshold[]
  usedInExaminations: Array<{ id: string; code: string; name: string }>
}

export const getExaminationDetail = (examinationId: string) =>
  medlabFetch<ExaminationDetailResponse>(`/catalogue/examinations/${examinationId}/detail`)

export const updateExamination = (
  examinationId: string,
  payload: {
    name?: string
    description?: string
    departmentId?: string
    loincCode?: string
    defaultSpecimenTypeId?: string | null
  },
) =>
  medlabFetch<ExaminationDetailResponse>(`/catalogue/examinations/${examinationId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })

export const addExamField = (
  examinationId: string,
  payload: {
    componentDefinitionId: string
    displayOrder?: number
    required?: boolean
    visible?: boolean
    sectionName?: string
  },
) =>
  medlabFetch<ExaminationDetailResponse>(`/catalogue/examinations/${examinationId}/fields`, {
    method: "POST",
    body: JSON.stringify(payload),
  })

export const updateExamField = (
  examinationId: string,
  examComponentId: string,
  payload: { displayOrder?: number; required?: boolean; visible?: boolean; sectionName?: string },
) =>
  medlabFetch<ExaminationDetailResponse>(`/catalogue/examinations/${examinationId}/fields/${examComponentId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })

export const removeExamField = (examinationId: string, examComponentId: string) =>
  medlabFetch<ExaminationDetailResponse>(`/catalogue/examinations/${examinationId}/fields/${examComponentId}`, {
    method: "DELETE",
  })

export const getComponentDetail = (componentDefId: string) =>
  medlabFetch<ComponentDetailResponse>(`/catalogue/components/${componentDefId}/detail`)

export const updateComponent = (
  componentDefId: string,
  payload: {
    name?: string
    description?: string
    loincCode?: string
    defaultArchetype?: ResultArchetype
    defaultUnitId?: string | null
    allowedUnitIds?: string[]
    precision?: number | null
  },
) =>
  medlabFetch<ComponentDetailResponse>(`/catalogue/components/${componentDefId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })

export const addComponentOption = (
  componentVersionId: string,
  payload: { code: string; displayName: string; displayOrder?: number },
) =>
  medlabFetch<LabComponentOption>(`/catalogue/component-versions/${componentVersionId}/options`, {
    method: "POST",
    body: JSON.stringify(payload),
  })

export interface LoincSuggestion {
  code: string
  component: string
  displayName: string
  longCommonName: string
  shortName?: string | null
  system?: string | null
  scale?: string | null
  archetype?: string | null
  labClass?: string | null
  orderObs?: string | null
  panel?: boolean
  exampleUcumUnits?: string | null
  answerOptions?: string[]
  commonScore?: number
  releaseVersion?: string | null
  score?: number
}

export const searchLoincTerms = (params: { q: string; kind?: "exam" | "component"; scale?: string; limit?: number }) => {
  const sp = new URLSearchParams()
  sp.set("q", params.q)
  if (params.kind) sp.set("kind", params.kind)
  if (params.scale) sp.set("scale", params.scale)
  if (params.limit) sp.set("limit", String(params.limit))
  return medlabFetch<{ results: LoincSuggestion[]; total: number; unavailable?: boolean }>(
    `/terminology/loinc/search?${sp.toString()}`,
  )
}

export interface LoincPanelMember {
  code: string
  component: string
  displayName: string
  longCommonName: string
  shortName?: string | null
  scale?: string | null
  archetype?: string | null
  exampleUcumUnits?: string | null
  answerOptions?: string[]
  required: boolean
  sequence: number
}

export interface LoincPanelResponse {
  panelCode: string
  panelName?: string | null
  members: LoincPanelMember[]
  unavailable?: boolean
}

export const getLoincPanel = (panelCode: string) =>
  medlabFetch<LoincPanelResponse>(`/terminology/loinc/panels/${encodeURIComponent(panelCode)}`)

export interface UcumSuggestion {
  ucumCode: string
  displayName: string
  property: string
  usageCount: number
  releaseVersion?: string | null
  score?: number
}

export const searchUcumUnits = (params: { q?: string; limit?: number }) => {
  const sp = new URLSearchParams()
  if (params.q) sp.set("q", params.q)
  if (params.limit) sp.set("limit", String(params.limit))
  return medlabFetch<{ results: UcumSuggestion[]; total: number; unavailable?: boolean }>(
    `/terminology/ucum/search?${sp.toString()}`,
  )
}

export interface SnomedLabSuggestion {
  id: string
  preferred: string
  synonyms: string[]
  fsn: string
  category: "specimen" | "organism"
  releaseVersion?: string | null
  system?: string | null
  score?: number
}

export const searchSnomedSpecimens = (q: string, limit = 12) =>
  medlabFetch<{ results: SnomedLabSuggestion[]; total: number; unavailable?: boolean }>(
    `/terminology/snomed/specimens/search?q=${encodeURIComponent(q)}&limit=${limit}`,
  )

export const searchSnomedOrganisms = (q: string, limit = 12) =>
  medlabFetch<{ results: SnomedLabSuggestion[]; total: number; unavailable?: boolean }>(
    `/terminology/snomed/organisms/search?q=${encodeURIComponent(q)}&limit=${limit}`,
  )

export const deleteExamination = (examinationId: string) =>
  medlabFetch<{ deleted: boolean; archived: boolean; message: string }>(`/catalogue/examinations/${examinationId}`, {
    method: "DELETE",
  })

export const deleteComponent = (componentDefId: string) =>
  medlabFetch<{ deleted: boolean; archived: boolean; message: string }>(`/catalogue/components/${componentDefId}`, {
    method: "DELETE",
  })

export const updateLabDepartment = (id: string, payload: { name?: string; description?: string }) =>
  medlabFetch<LabDepartment>(`/catalogue/departments/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })

export const deleteLabDepartment = (id: string) =>
  medlabFetch<{ deleted: boolean; archived: boolean; message: string }>(`/catalogue/departments/${id}`, {
    method: "DELETE",
  })

export const updateSpecimenType = (id: string, payload: { name?: string; snomedCode?: string; description?: string }) =>
  medlabFetch<LabSpecimenType>(`/catalogue/specimen-types/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })

export const deleteSpecimenType = (id: string) =>
  medlabFetch<{ deleted: boolean; archived: boolean; message: string }>(`/catalogue/specimen-types/${id}`, {
    method: "DELETE",
  })

export const updateUnit = (id: string, payload: { displayName?: string; ucumCode?: string; description?: string }) =>
  medlabFetch<LabUnit>(`/catalogue/units/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })

export const deleteUnit = (id: string) =>
  medlabFetch<{ deleted: boolean; archived: boolean; message: string }>(`/catalogue/units/${id}`, {
    method: "DELETE",
  })

export const addCriticalThreshold = (
  componentVersionId: string,
  payload: {
    sexContext?: string
    criticalLow?: number | null
    criticalHigh?: number | null
    unitId?: string | null
    requireAckBeforeRelease?: boolean
  },
) =>
  medlabFetch<LabCriticalThreshold>(`/catalogue/component-versions/${componentVersionId}/critical-thresholds`, {
    method: "POST",
    body: JSON.stringify(payload),
  })

export const deleteCriticalThreshold = (thresholdId: string) =>
  medlabFetch<{ deleted: boolean }>(`/catalogue/critical-thresholds/${thresholdId}`, { method: "DELETE" })

export const listLabOrdersByVisit = (visitId: string) =>
  medlabFetch<LabOrder[]>(`/orders?visitId=${encodeURIComponent(visitId)}`)

export const deleteReferenceRange = (rangeId: string) =>
  medlabFetch<{ deleted: boolean }>(`/catalogue/reference-ranges/${rangeId}`, { method: "DELETE" })

export const deleteComponentOption = (optionId: string) =>
  medlabFetch<{ deleted: boolean }>(`/catalogue/component-options/${optionId}`, { method: "DELETE" })

// ── Phase 5: Critical Notifications & Immutable PDF Reports ──────────────────
export interface LabCriticalNotification {
  id: string
  resultId: string
  resultSetId: string
  patientId: string
  orderId: string
  severity: "CRITICAL_LOW" | "CRITICAL_HIGH" | "CRITICAL"
  detectedAt: string
  notifiedTo?: string | null
  notificationChannel?: string | null
  acknowledgedAt?: string | null
  status: "PENDING" | "NOTIFIED" | "ACKNOWLEDGED" | "ESCALATED" | "RESOLVED"
  notes?: string | null
}

export interface LabReport {
  id: string
  reportNumber: string
  orderId: string
  patientId: string
  visitId?: string | null
  encounterId?: string | null
  status: "PRELIMINARY" | "FINAL" | "CORRECTED" | "AMENDED" | "CANCELLED"
  latestVersionNumber: number
}

export interface LabReportVersion {
  id: string
  reportId: string
  versionNumber: number
  status: "PRELIMINARY" | "FINAL" | "CORRECTED" | "AMENDED" | "CANCELLED"
  contentChecksum: string
  amendmentReason?: string | null
  issuedAt: string
}

export interface LabReportSummary {
  report: LabReport
  latestVersion: LabReportVersion | null
}

export const listCriticalNotifications = (params: { orderId?: string; resultSetId?: string }) => {
  const sp = new URLSearchParams()
  if (params.orderId) sp.set("orderId", params.orderId)
  if (params.resultSetId) sp.set("resultSetId", params.resultSetId)
  const qs = sp.toString()
  return medlabFetch<LabCriticalNotification[]>(`/critical-notifications${qs ? `?${qs}` : ""}`)
}

export const acknowledgeCriticalNotification = (
  notificationId: string,
  payload: { notifiedTo: string; notificationChannel: string; notes?: string },
) =>
  medlabFetch<LabCriticalNotification>(`/critical-notifications/${notificationId}/acknowledge`, {
    method: "POST",
    body: JSON.stringify(payload),
  })

export const issueLabReport = (orderId: string, amendmentReason?: string) =>
  medlabFetch<LabReportSummary>(`/reports/orders/${orderId}/issue`, {
    method: "POST",
    body: JSON.stringify(amendmentReason ? { amendmentReason } : {}),
  })

export const getLabReportByOrder = (orderId: string) =>
  medlabFetch<LabReportSummary>(`/reports/by-order/${orderId}`)

export const listLabReportsByEncounter = (encounterId: string) =>
  medlabFetch<LabReportSummary[]>(`/reports/by-encounter/${encounterId}`)

export async function fetchLabReportPdfBlobUrl(reportVersionId: string): Promise<string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("authToken") : null
  const headers = new Headers()
  if (token) {
    headers.set("Authorization", `Bearer ${token}`)
  }
  const res = await fetch(`/api/lab/v1/reports/versions/${reportVersionId}/pdf`, { headers })
  if (!res.ok) {
    throw new Error(`Failed to fetch laboratory report PDF (${res.status})`)
  }
  const blob = await res.blob()
  return URL.createObjectURL(blob)
}
