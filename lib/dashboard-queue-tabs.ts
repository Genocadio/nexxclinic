export interface DashboardQueueTab {
  id: string
  label: string
}

interface DashboardRoleFlags {
  hasReceptionistRole: boolean
  hasNurseRole: boolean
  hasFinanceRole: boolean
  hasClinicianOrDoctorRole: boolean
  hasLabRole?: boolean
}

export function getDashboardQueueTabs({
  hasReceptionistRole,
  hasNurseRole,
  hasFinanceRole,
  hasClinicianOrDoctorRole,
  hasLabRole = false,
}: DashboardRoleFlags): DashboardQueueTab[] {
  const tabs: DashboardQueueTab[] = []

  if (hasReceptionistRole) {
    tabs.push(
      { id: "all", label: "All Active" },
      { id: "TRIAGE", label: "Waiting Triage" },
    )
  } else if (hasLabRole) {
    tabs.push({ id: "all", label: "All Active" })
  }

  if (hasClinicianOrDoctorRole || hasLabRole) {
    tabs.push(
      { id: "NEEDS_ME", label: hasLabRole ? "Needs Care" : "Needs Me" },
      { id: "IN_CARE", label: "In Care" },
    )
  }

  if (hasNurseRole) {
    if (!hasReceptionistRole) {
      tabs.push({ id: "TRIAGE", label: "Triage" })
    }
    if (!hasClinicianOrDoctorRole && !hasLabRole) {
      tabs.push({ id: "IN_PROGRESS", label: "In Progress" })
    }
  }

  if (hasFinanceRole) {
    tabs.push(
      { id: "TO_BILL", label: "To Bill" },
      { id: "OUTSTANDING", label: "Outstanding" },
    )
  }

  if (hasClinicianOrDoctorRole || hasLabRole) {
    tabs.push({ id: "ON_HOLD", label: "On Hold" })
  }

  if (tabs.length === 0) {
    tabs.push({ id: "all", label: "All Active" })
  }

  tabs.push({ id: "COMPLETED", label: hasLabRole ? "Completed" : "Discharged" })
  return tabs
}
