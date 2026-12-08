"use client"

import { useAuth } from "@/lib/auth-context"
import FloatingHeader from "@/components/floating-header"
import { LabWorkspace } from "@/components/lab/lab-workspace"
import { hasLabAccess, canManageLab } from "@/lib/role-utils"
import { ShieldAlert } from "lucide-react"

export default function AdminLabPage() {
  const { doctor } = useAuth()
  const roles = ((doctor as unknown as { roles?: string[] } | null)?.roles || []) as string[]
  const allowed = hasLabAccess(roles)
  const canManage = canManageLab(roles)

  return (
    <div className="min-h-screen bg-background text-foreground">
      <FloatingHeader doctor={doctor} />
      {allowed ? (
        <LabWorkspace canManage={canManage} />
      ) : (
        <div className="mx-auto max-w-md pt-32 px-4 text-center space-y-3">
          <ShieldAlert className="h-10 w-10 text-destructive mx-auto" />
          <h1 className="text-lg font-bold">Laboratory Configuration Restricted</h1>
          <p className="text-sm text-muted-foreground">
            Your account does not have <strong>LAB_MANAGER</strong> or <strong>ADMIN</strong> permissions.
          </p>
        </div>
      )}
    </div>
  )
}
