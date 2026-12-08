"use client"

import { gql, useMutation, useQuery } from "@apollo/client"

export type ClinicalFlagCategory =
  | "PREGNANCY"
  | "STABILITY"
  | "URGENCY"
  | "CHRONIC"
  | "ALLERGY"
  | "ACCESSIBILITY"
  | "SAFETY"
  | "PREP"
  | "OTHER"

export type ClinicalFlagSeverity = "INFO" | "WARNING" | "CRITICAL"
export type ClinicalFlagScope = "PATIENT" | "VISIT"
export type ClinicalFlagStatus = "ACTIVE" | "RESOLVED"

export interface ClinicalFlagLogItem {
  id: string
  flagId: string
  note: string
  authorId?: string | null
  authorName?: string | null
  authorRole?: string | null
  departmentName?: string | null
  createdAt: string
}

export interface ClinicalFlagItem {
  id: string
  patientId: string
  visitId?: string | null
  scope: ClinicalFlagScope
  category: ClinicalFlagCategory
  severity: ClinicalFlagSeverity
  title: string
  details?: string | null
  metadata?: string | null
  status: ClinicalFlagStatus
  createdById?: string | null
  createdByName?: string | null
  createdByRole?: string | null
  createdDepartmentName?: string | null
  resolvedById?: string | null
  resolvedByName?: string | null
  resolvedAt?: string | null
  resolutionNote?: string | null
  createdAt: string
  updatedAt: string
  logs: ClinicalFlagLogItem[]
}

const CLINICAL_FLAG_FIELDS = gql`
  fragment ClinicalFlagFields on ClinicalFlag {
    id
    patientId
    visitId
    scope
    category
    severity
    title
    details
    metadata
    status
    createdById
    createdByName
    createdByRole
    createdDepartmentName
    resolvedById
    resolvedByName
    resolvedAt
    resolutionNote
    createdAt
    updatedAt
    logs {
      id
      flagId
      note
      authorId
      authorName
      authorRole
      departmentName
      createdAt
    }
  }
`

export const GET_CLINICAL_FLAGS_QUERY = gql`
  query GetClinicalFlags($patientId: ID!, $visitId: ID, $includeResolved: Boolean) {
    clinicalFlags(patientId: $patientId, visitId: $visitId, includeResolved: $includeResolved) {
      status
      message
      data {
        ...ClinicalFlagFields
      }
    }
  }
  ${CLINICAL_FLAG_FIELDS}
`

export const CREATE_CLINICAL_FLAG_MUTATION = gql`
  mutation CreateClinicalFlag($input: CreateClinicalFlagInput!) {
    createClinicalFlag(input: $input) {
      status
      message
      data {
        ...ClinicalFlagFields
      }
    }
  }
  ${CLINICAL_FLAG_FIELDS}
`

export const ADD_CLINICAL_FLAG_LOG_MUTATION = gql`
  mutation AddClinicalFlagLog($flagId: ID!, $note: String!, $departmentName: String) {
    addClinicalFlagLog(flagId: $flagId, note: $note, departmentName: $departmentName) {
      status
      message
      data {
        ...ClinicalFlagFields
      }
    }
  }
  ${CLINICAL_FLAG_FIELDS}
`

export const RESOLVE_CLINICAL_FLAG_MUTATION = gql`
  mutation ResolveClinicalFlag($flagId: ID!, $resolutionNote: String) {
    resolveClinicalFlag(flagId: $flagId, resolutionNote: $resolutionNote) {
      status
      message
      data {
        ...ClinicalFlagFields
      }
    }
  }
  ${CLINICAL_FLAG_FIELDS}
`

export const REOPEN_CLINICAL_FLAG_MUTATION = gql`
  mutation ReopenClinicalFlag($flagId: ID!) {
    reopenClinicalFlag(flagId: $flagId) {
      status
      message
      data {
        ...ClinicalFlagFields
      }
    }
  }
  ${CLINICAL_FLAG_FIELDS}
`

export const DELETE_CLINICAL_FLAG_MUTATION = gql`
  mutation DeleteClinicalFlag($flagId: ID!) {
    deleteClinicalFlag(flagId: $flagId) {
      status
      message
      data
    }
  }
`

export function parseFlagMetadata(metadata?: string | null): Record<string, unknown> {
  if (!metadata) return {}
  try {
    const parsed = JSON.parse(metadata)
    return parsed && typeof parsed === "object" ? parsed : {}
  } catch {
    return {}
  }
}

export function computeGestationalWeeks(flag: ClinicalFlagItem): number | null {
  const meta = parseFlagMetadata(flag.metadata)
  if (typeof meta.lmpDate === "string" && meta.lmpDate.trim()) {
    const lmp = new Date(meta.lmpDate)
    if (!Number.isNaN(lmp.getTime())) {
      const diffDays = Math.floor((Date.now() - lmp.getTime()) / (1000 * 60 * 60 * 24))
      if (diffDays >= 0 && diffDays <= 320) return Math.floor(diffDays / 7)
    }
  }
  if (typeof meta.gestationalWeeks === "number" && Number.isFinite(meta.gestationalWeeks)) {
    return meta.gestationalWeeks
  }
  return null
}

export function extractMedLabContextFromFlags(flags: ClinicalFlagItem[]) {
  const active = flags.filter((f) => f.status === "ACTIVE")
  const pregFlag = active.find((f) => f.category === "PREGNANCY" && !/postpartum/i.test(f.title))
  const fastingFlag = active.find((f) => f.category === "PREP" && /fast/i.test(f.title))
  const statFlag = active.find(
    (f) =>
      (f.category === "URGENCY" || f.category === "STABILITY") &&
      (f.severity === "CRITICAL" || /stat|emerg|unstable/i.test(f.title)),
  )
  const urgentFlag = active.find((f) => f.category === "URGENCY" && /urgent/i.test(f.title))

  return {
    isPregnant: Boolean(pregFlag),
    gestationalWeeks: pregFlag ? computeGestationalWeeks(pregFlag) : null,
    fasting: Boolean(fastingFlag),
    priority: (statFlag ? "STAT" : urgentFlag ? "URGENT" : "ROUTINE") as "ROUTINE" | "URGENT" | "STAT",
  }
}

export function useClinicalFlags(
  patientId?: string | null,
  visitId?: string | null,
  includeResolved = false,
) {
  const { data, loading, refetch } = useQuery<{
    clinicalFlags?: { status: string; message?: string; data?: ClinicalFlagItem[] }
  }>(GET_CLINICAL_FLAGS_QUERY, {
    variables: {
      patientId: patientId || "",
      visitId: visitId || null,
      includeResolved,
    },
    skip: !patientId,
    fetchPolicy: "cache-and-network",
  })

  const [createMutation, { loading: creating }] = useMutation(CREATE_CLINICAL_FLAG_MUTATION)
  const [addLogMutation, { loading: addingLog }] = useMutation(ADD_CLINICAL_FLAG_LOG_MUTATION)
  const [resolveMutation, { loading: resolving }] = useMutation(RESOLVE_CLINICAL_FLAG_MUTATION)
  const [reopenMutation, { loading: reopening }] = useMutation(REOPEN_CLINICAL_FLAG_MUTATION)
  const [deleteMutation, { loading: deleting }] = useMutation(DELETE_CLINICAL_FLAG_MUTATION)

  const flags = data?.clinicalFlags?.data || []

  const createFlag = async (input: {
    patientId: string
    visitId?: string | null
    scope?: ClinicalFlagScope
    category: ClinicalFlagCategory
    severity?: ClinicalFlagSeverity
    title: string
    details?: string
    metadata?: string
    departmentName?: string
  }) => {
    const res = await createMutation({ variables: { input } })
    await refetch()
    return res.data?.createClinicalFlag
  }

  const addLog = async (flagId: string, note: string, departmentName?: string) => {
    const res = await addLogMutation({ variables: { flagId, note, departmentName: departmentName || null } })
    await refetch()
    return res.data?.addClinicalFlagLog
  }

  const resolveFlag = async (flagId: string, resolutionNote?: string) => {
    const res = await resolveMutation({ variables: { flagId, resolutionNote: resolutionNote || null } })
    await refetch()
    return res.data?.resolveClinicalFlag
  }

  const reopenFlag = async (flagId: string) => {
    const res = await reopenMutation({ variables: { flagId } })
    await refetch()
    return res.data?.reopenClinicalFlag
  }

  const deleteFlag = async (flagId: string) => {
    const res = await deleteMutation({ variables: { flagId } })
    await refetch()
    return res.data?.deleteClinicalFlag
  }

  return {
    flags,
    loading,
    mutating: creating || addingLog || resolving || reopening || deleting,
    refetch,
    createFlag,
    addLog,
    resolveFlag,
    reopenFlag,
    deleteFlag,
  }
}
