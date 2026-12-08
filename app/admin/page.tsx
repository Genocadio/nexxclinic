"use client"

import FloatingHeader from "@/components/floating-header"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/lib/auth-context"
import { Package, ShieldCheck, Building2, Users, BadgeInfo, FileText, Settings, FlaskConical } from "lucide-react"
import { useRouter } from "@/lib/navigation"


const adminActions = [
  { label: "Clinic Profile", icon: BadgeInfo, path: "/admin/clinic-profile" },
  { label: "Settings", icon: Settings, path: "/admin/settings" },
  { label: "Manage Insurances", icon: ShieldCheck, path: "/admin/insurances" },
  { label: "Manage Products", icon: Package, path: "/admin/products" },
  { label: "Manage Laboratory", icon: FlaskConical, path: "/admin/lab" },
  { label: "Manage Departments", icon: Building2, path: "/admin/departments" },
  { label: "Manage Users", icon: Users, path: "/admin/users" },
  { label: "Manage Forms", icon: FileText, path: "/admin/formbuilder" },
]

export default function AdminDashboardPage() {
  const { doctor } = useAuth()
  const router = useRouter()
  const visibleAdminActions = adminActions

  return (
    <div className="h-screen overflow-hidden bg-background flex flex-col">
      <FloatingHeader doctor={doctor} />
      <main className="w-[92%] max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8 flex flex-col [justify-content:safe_center] items-center flex-1 min-h-0 min-w-0 overflow-y-auto">
        {/* Centered header aligned with dashboard-header */}
        <div className="text-center space-y-2 mb-2 w-full">
          <h1 className="text-3xl sm:text-4xl font-bold text-foreground block w-full">
            Admin Dashboard
          </h1>
          <p className="text-muted-foreground text-sm sm:text-base">
            Manage system configuration and settings.
          </p>
        </div>

        {/* Admin action cards optimized for 50% reduced empty space across screen */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6 w-full">
          {visibleAdminActions.map(({ label, icon: Icon, path }) => (
            <div
              key={label}
              className="bg-card/60 backdrop-blur-xl border border-border/50 rounded-3xl p-6 shadow-lg flex items-center justify-between cursor-pointer hover:border-primary/50 hover:shadow-xl hover:scale-[1.02] active:scale-95 transition-all duration-200"
              onClick={() => router.push(path)}
            >
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                  <Icon className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-base font-semibold text-foreground">{label}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {label === "Clinic Reports" ? "Clinic overview, revenue, loans & waivers" :
                      label === "Clinic Profile" ? "Read and update clinic branding and details" :
                      label === "Settings" ? "Invoice paper sizes, printing & system config" :
                      label === "Manage Insurances" ? "Create, edit, and delete insurances" :
                      label === "Manage Products" ? "Create, edit, and delete products" :
                      label === "Manage Laboratory" ? "Configure lab departments, specimens, units & exams" :
                      label === "Manage Departments" ? "Organize hospital departments" :
                      label === "Manage Forms" ? "Build and manage clinic forms" :
                      "Manage system users and permissions"}
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                className="rounded-full bg-white dark:bg-slate-950 font-medium"
              >
                Open
              </Button>
            </div>
          ))}
        </div>
      </main>
    </div>
  )
}
