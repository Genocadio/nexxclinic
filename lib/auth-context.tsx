"use client"
import type React from "react"
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,          // <‑‑ added
} from "react"
import type { Worker, ClinicProfile } from "@/lib/api-types"
import {
  useLogin,
  useRegister,
  type LoginResponse,
  type RegisterResponse,
} from "@/hooks/auth-hooks"
import {
  getStoredClinicProfile,
  normalizeClinicProfile,
  setStoredClinicProfile,
} from "@/lib/clinic-profile"
import {
  initAuthSessionManager,
  parseJwtExp,
  isUserInactiveFor,
  executeSilentTokenRefresh,
  STORAGE_KEY_LAST_ACTIVITY,
} from "@/lib/auth-session-manager"
import { resetApolloCache } from "@/lib/apollo-client"
interface AuthContextType {
  doctor: Worker | null
  clinicProfile: ClinicProfile | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (email: string, password: string) => Promise<{
    success: boolean
    message?: string
    requiresPasswordSetup?: boolean
  }>
  register: (
    name: string,
    email: string,
    password: string,
    phoneNumber: string,
    gender: string,
    title?: string
  ) => Promise<{ success: boolean; message?: string }>
  logout: () => void
  setClinicProfile: (clinicProfile: ClinicProfile | null) => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)
function clearLocalAuthStorage() {
  if (typeof window === "undefined") return
  localStorage.removeItem("authToken")
  localStorage.removeItem("refreshToken")
  localStorage.removeItem("doctor")
  localStorage.removeItem(STORAGE_KEY_LAST_ACTIVITY)
  localStorage.removeItem("dashboard_viewMode")
  localStorage.removeItem("dashboard_showMetrics")
  localStorage.removeItem("dashboard_activeTab")
  localStorage.removeItem("app_font_size")
}

function getStoredDoctor(): Worker | null {
  if (typeof window === "undefined") return null
  const token = localStorage.getItem("authToken")
  const storedWorker = localStorage.getItem("doctor")

  if (!token || !storedWorker) return null

  // If user has been inactive past MAX_INACTIVITY_MS, clear locally before rendering protected pages
  if (isUserInactiveFor()) {
    clearLocalAuthStorage()
    return null
  }

  try {
    return JSON.parse(storedWorker) as Worker
  } catch {
    clearLocalAuthStorage()
    return null
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [doctor, setDoctor] = useState<Worker | null>(null)
  const [clinicProfile, setClinicProfileState] = useState<ClinicProfile | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const { login: loginMutation } = useLogin()
  const { register: registerMutation } = useRegister()
  /* ------------------------------------------------------------------- */
  /* Restore state from localStorage on mount (session-aware)            */
  /* ------------------------------------------------------------------- */
  useEffect(() => {
    let cancelled = false
    const restoreSession = async () => {
      const stored = getStoredDoctor()
      if (!stored) {
        if (!cancelled) {
          setDoctor(null)
          setClinicProfileState(getStoredClinicProfile())
          setIsLoading(false)
        }
        return
      }

      const token = localStorage.getItem("authToken")
      const expMs = parseJwtExp(token)
      const isExpired = expMs !== null && expMs <= Date.now()

      if (isExpired) {
        const refreshed = await executeSilentTokenRefresh()
        if (cancelled) return
        if (!refreshed) {
          clearLocalAuthStorage()
          void resetApolloCache()
          setDoctor(null)
          setClinicProfileState(null)
          setIsLoading(false)
          return
        }
      }

      if (!cancelled) {
        setDoctor(getStoredDoctor())
        setClinicProfileState(getStoredClinicProfile())
        setIsLoading(false)
      }
    }

    void restoreSession()
    return () => {
      cancelled = true
    }
  }, [])
  /* ------------------------------------------------------------------- */
  /* Auth helpers                                                         */
  /* ------------------------------------------------------------------- */
  const login = async (
    email: string,
    password: string
  ): Promise<{
    success: boolean
    message?: string
    requiresPasswordSetup?: boolean
  }> => {
    try {
      const response: LoginResponse = await loginMutation(email, password)
      if (response.status === "SUCCESS" && response.data) {
        const { token, user } = response.data
        if (!token || !user) {
          return { success: false, message: response.message || "Login failed" }
        }

        // Persist tokens & user
        localStorage.removeItem("pendingResetIdentifier")
        localStorage.setItem("authToken", token)
        if (response.data.refreshToken) {
          localStorage.setItem("refreshToken", response.data.refreshToken)
        }
        localStorage.setItem("doctor", JSON.stringify(user))
        // Store clinic profile if it came back in the login payload
        const clinicProfileFromLogin = normalizeClinicProfile(
          response.data.clinicProfile
        )
        if (clinicProfileFromLogin) {
          setStoredClinicProfile(clinicProfileFromLogin)
          setClinicProfileState(clinicProfileFromLogin)
        }

        setDoctor(user)
        return { success: true }
      } else if (
        response.status === "PARTIAL_SUCCESS" ||
        response.status === "RESET_PASSWORD" ||
        response.data?.needsPasswordSetup
      ) {
        localStorage.removeItem("authToken")
        localStorage.removeItem("refreshToken")
        localStorage.removeItem("doctor")
        localStorage.setItem("pendingResetIdentifier", email)
        setDoctor(null)
        return {
          success: false,
          message:
            response.messages?.[0]?.text ??
            response.message ??
            "Password reset required. Complete password setup to continue.",
          requiresPasswordSetup: true,
        }
      }

      // Generic error
      return { success: false, message: response.message || "Login failed" }
    } catch {
      return { success: false, message: "Network error occurred" }
    }
  }
  const register = async (
    name: string,
    email: string,
    password: string,
    phoneNumber: string,
    gender: string,
    title?: string
  ): Promise<{ success: boolean; message?: string }> => {
    try {
      const response: RegisterResponse = await registerMutation(
        name,
        email,
        password,
        phoneNumber,
        gender,
        title
      )
      if (response.status === "SUCCESS") {
        return { success: true, message: "Registration successful! Please contact admin to activate your account." }
      }

      return { success: false, message: response.message || "Registration failed" }
    } catch {
      return { success: false, message: "Network error occurred" }
    }
  }
  const logout = () => {
    clearLocalAuthStorage()
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-font-size", "md")
    }
    void resetApolloCache()
    setDoctor(null)
  }
  /* ------------------------------------------------------------------- */
  /* Stable setter for clinicProfile (prevents infinite loop)           */
  /* ------------------------------------------------------------------- */
  const setClinicProfile = useCallback(
    (nextClinicProfile: ClinicProfile | null) => {
      const normalized = normalizeClinicProfile(nextClinicProfile)
      setClinicProfileState(normalized)
      setStoredClinicProfile(normalized)
    },
    [] // stable – no internal deps
  )
  /* ------------------------------------------------------------------- */
  /* Listen for global logout / user‑update events & session manager     */
  /* ------------------------------------------------------------------- */
  useEffect(() => {
    const handleExternalLogout = () => logout()
    const handleExternalProfileUpdate = () => setDoctor(getStoredDoctor())
    const handleTokenRefreshed = (e: Event) => {
      const customEvent = e as CustomEvent<{ user?: Worker }>
      if (customEvent?.detail?.user) {
        setDoctor(customEvent.detail.user)
      } else {
        setDoctor(getStoredDoctor())
      }
    }

    // Initialize session activity monitoring and automatic silent refresh
    const cleanupSessionManager = initAuthSessionManager()

    if (typeof window !== "undefined") {
      window.addEventListener("auth-logout", handleExternalLogout as EventListener)
      window.addEventListener("auth-user-updated", handleExternalProfileUpdate as EventListener)
      window.addEventListener("auth-token-refreshed", handleTokenRefreshed as EventListener)
    }
    return () => {
      cleanupSessionManager()
      if (typeof window !== "undefined") {
        window.removeEventListener("auth-logout", handleExternalLogout as EventListener)
        window.removeEventListener("auth-user-updated", handleExternalProfileUpdate as EventListener)
        window.removeEventListener("auth-token-refreshed", handleTokenRefreshed as EventListener)
      }
    }
  }, [])
  return (
    <AuthContext.Provider
      value={{
        doctor,
        clinicProfile,
        isAuthenticated: !!doctor,
        isLoading,
        login,
        register,
        logout,
        setClinicProfile, // exposed stable callback
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (ctx === undefined) {
    throw new Error("useAuth must be used within AuthProvider")
  }
  return ctx
}
