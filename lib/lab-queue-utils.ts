import type { Visit } from "./api-types"
import { flattenVisitDepartments } from "./visit-product-utils"

export interface MedlabRequestSummaryItem {
  name: string
  billingRequired: boolean
  billed: boolean
  status?: string
  orderedAt?: string | null
}

export function isLabVisitDepartment(
  d: { department?: { kind?: string; name?: string } } | null | undefined,
): boolean {
  return (
    d?.department?.kind === "LABORATORY" ||
    /\blab(oratory)?\b/i.test(d?.department?.name || "")
  )
}

export function getLabDeptsForVisit(visit: Visit) {
  return flattenVisitDepartments(visit.departments || []).filter(
    (d) =>
      isLabVisitDepartment(d) &&
      String(d.status || "").toUpperCase() !== "CANCELLED",
  )
}

export function isLabCompleted(
  visit: Visit,
  medlabItems: MedlabRequestSummaryItem[] = [],
): boolean {
  if (visit.status === "CANCELLED") return false
  const labDepts = getLabDeptsForVisit(visit)
  if (labDepts.length === 0 && medlabItems.length === 0) return false

  if (medlabItems.length > 0) {
    const hasPendingOrOngoing = medlabItems.some(
      (it) => it.status && it.status !== "RELEASED" && it.status !== "CANCELLED",
    )
    return !hasPendingOrOngoing
  }

  return labDepts.every((d) => {
    const s = String(d.status || "").toUpperCase()
    return s === "COMPLETED" || s === "FINALISED"
  })
}

export function isLabOnHold(
  visit: Visit,
  medlabItems: MedlabRequestSummaryItem[] = [],
): boolean {
  if (visit.status === "CANCELLED" || isLabCompleted(visit, medlabItems)) return false
  const labDepts = getLabDeptsForVisit(visit)
  if (labDepts.length === 0 && medlabItems.length === 0) return false

  if ((visit.status as string) === "PAUSED" || (visit.status as string) === "ON_HOLD") {
    return true
  }
  if (
    labDepts.some((d) => {
      const s = String(d.status || "").toUpperCase()
      return s === "ON_HOLD" || s === "BILLING" || d.awaitingRole === "FINANCE"
    })
  ) {
    return true
  }

  if (
    medlabItems.some(
      (it) =>
        it.billingRequired &&
        !it.billed &&
        it.status !== "RELEASED" &&
        it.status !== "CANCELLED",
    )
  ) {
    return true
  }

  return labDepts.some((d) =>
    (d.products || []).some(
      (p) =>
        String(
          (p as unknown as { billingState?: string }).billingState || p.status || "",
        ).toUpperCase() !== "BILLED",
    ),
  )
}

export function isLabInCare(
  visit: Visit,
  medlabItems: MedlabRequestSummaryItem[] = [],
): boolean {
  if (
    visit.status === "CANCELLED" ||
    isLabCompleted(visit, medlabItems) ||
    isLabOnHold(visit, medlabItems)
  ) {
    return false
  }
  const labDepts = getLabDeptsForVisit(visit)
  if (labDepts.length === 0 && medlabItems.length === 0) return false

  if (
    medlabItems.some(
      (it) =>
        it.status === "IN_PROGRESS" ||
        it.status === "RESULTED" ||
        it.status === "VERIFIED",
    )
  ) {
    return true
  }

  return labDepts.some((d) => {
    const s = String(d.status || "").toUpperCase()
    return s === "IN_PROGRESS" || s === "DEPARTMENT_EDITING"
  })
}

export function isLabNeedsMe(
  visit: Visit,
  medlabItems: MedlabRequestSummaryItem[] = [],
): boolean {
  if (
    visit.status === "CANCELLED" ||
    isLabCompleted(visit, medlabItems) ||
    isLabOnHold(visit, medlabItems) ||
    isLabInCare(visit, medlabItems)
  ) {
    return false
  }
  const labDepts = getLabDeptsForVisit(visit)
  return (
    labDepts.length > 0 ||
    medlabItems.some(
      (it) => !it.status || it.status === "ORDERED" || it.status === "ACCEPTED",
    )
  )
}
