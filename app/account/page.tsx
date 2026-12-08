"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "@/lib/navigation"
import { ArrowLeft, Camera, Pencil, Loader2, AlertCircle, Sun, Moon, Monitor, Type, Palette, LayoutGrid, List, Eye, EyeOff, Lock, Volume2, VolumeX, Play } from "lucide-react"
import {
  NOTIFICATION_SOUND_PRESETS,
  type NotificationSoundStyle,
  getNotificationSoundStyle,
  setNotificationSoundStyle,
  isSoundEnabled,
  setSoundEnabled,
  playNotificationSoundPreview,
} from "@/lib/sound-notifications"
import { toast } from "react-toastify"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"

import Header from "@/components/header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FieldError } from "@/components/ui/field-error"
import { IntelDatePicker } from "@/components/ui/intel-date-picker"
import { FontSizePicker } from "@/components/font-size-picker"
import { ThemePicker } from "@/components/theme-picker"
import { useChangePassword, useUpdateMyProfile } from "@/hooks/auth-hooks"
import { useAuth } from "@/lib/auth-context"
import { sanitizeEmailInput } from "@/lib/validation-utils"
import { PhoneInputWithCountry } from "@/components/ui/phone-input-with-country"
import { getMediaUrl } from "@/lib/media-url"
import { Gender } from "@/lib/api-types"
import { uploadFile } from "@/lib/storage-service"
import {
  accountProfileFormSchema,
  changePasswordFormSchema,
  type AccountProfileFormValues,
  type ChangePasswordFormValues,
} from "@/lib/form-schemas"

export default function AccountPage() {
  const router = useRouter()
  const { doctor } = useAuth()
  const [displayTab, setDisplayTab] = useState<"font" | "theme" | "layout" | "sound">("font")
  const [showDisplayPreview, setShowDisplayPreview] = useState(false)
  const [showPasswordForm, setShowPasswordForm] = useState(false)
  const [dashboardViewMode, setDashboardViewMode] = useState<"list" | "grid">("grid")
  const [soundEnabled, setSoundEnabledState] = useState(true)
  const [soundStyle, setSoundStyleState] = useState<NotificationSoundStyle>("gentle_chime")

  useEffect(() => {
    try {
      const stored = localStorage.getItem("dashboard_viewMode")
      if (stored === "list" || stored === "grid") {
        setDashboardViewMode(stored)
      }
      setSoundEnabledState(isSoundEnabled())
      setSoundStyleState(getNotificationSoundStyle())
    } catch {
      // ignore storage errors
    }
  }, [])

  const handleSelectDashboardViewMode = (mode: "list" | "grid") => {
    setDashboardViewMode(mode)
    try {
      localStorage.setItem("dashboard_viewMode", mode)
      window.dispatchEvent(new CustomEvent("dashboard:viewModeChanged", { detail: mode }))
      toast.success(`Dashboard layout set to ${mode === "grid" ? "Grid" : "List"} view`)
    } catch {
      // ignore storage errors
    }
  }
  const { updateMyProfile, loading: updatingProfile } = useUpdateMyProfile()
  const { changePassword, loading: changingPassword } = useChangePassword()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [profilePhotoUrl, setProfilePhotoUrl] = useState("")
  // In-flight profile photo upload — disables the photo picker while uploading.
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [passwordServerError, setPasswordServerError] = useState<string | null>(null)

  const initial = useRef({} as Record<string, string>)

  const profileForm = useForm<AccountProfileFormValues>({
    resolver: zodResolver(accountProfileFormSchema),
    mode: "onChange",
    defaultValues: {
      name: "",
      email: "",
      phoneNumber: "",
      username: "",
      dateOfBirth: "",
      gender: "",
    },
  })

  const passwordForm = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordFormSchema),
    mode: "onChange",
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  })

  const profileValues = profileForm.watch()

  useEffect(() => {
    if (!doctor) return
    const vals = {
      name: doctor.name || "",
      email: doctor.email || "",
      phoneNumber: doctor.phoneNumber || "",
      username: doctor.username || "",
      dateOfBirth: doctor.dateOfBirth || "",
      gender: doctor.gender || "",
      profilePhotoUrl: doctor.profilePhotoUrl || "",
    }
    initial.current = vals
    setProfilePhotoUrl(vals.profilePhotoUrl)
    profileForm.reset({
      name: vals.name,
      email: vals.email,
      phoneNumber: vals.phoneNumber,
      username: vals.username,
      dateOfBirth: vals.dateOfBirth,
      gender: vals.gender,
    })
  }, [doctor])

  const hasChanges = useMemo(() => {
    const cur = {
      name: profileValues.name,
      email: profileValues.email,
      phoneNumber: profileValues.phoneNumber,
      username: profileValues.username,
      dateOfBirth: profileValues.dateOfBirth,
      gender: profileValues.gender,
      profilePhotoUrl,
    }
    return Object.keys(cur).some((k) => cur[k as keyof typeof cur] !== initial.current[k])
  }, [profileValues, profilePhotoUrl])

  const discard = () => {
    profileForm.reset({
      name: initial.current.name || "",
      email: initial.current.email || "",
      phoneNumber: initial.current.phoneNumber || "",
      username: initial.current.username || "",
      dateOfBirth: initial.current.dateOfBirth || "",
      gender: initial.current.gender || "",
    })
    setProfilePhotoUrl(initial.current.profilePhotoUrl || "")
  }

  const handlePhotoPick = () => fileInputRef.current?.click()

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingPhoto(true)
    try {
      const result = await uploadFile(file)
      setProfilePhotoUrl(result.url)
    } catch {
      toast.error("Failed to upload photo")
    } finally {
      setUploadingPhoto(false)
    }
    e.target.value = ""
  }

  const handleUpdateProfile = async (values: AccountProfileFormValues) => {
    try {
      const response = await updateMyProfile({
        name: values.name,
        email: values.email,
        phoneNumber: values.phoneNumber,
        username: values.username || undefined,
        dateOfBirth: values.dateOfBirth || undefined,
        gender: values.gender || undefined,
        profilePhotoUrl: profilePhotoUrl || undefined,
      })
      if (response?.status === "SUCCESS" && response.data) {
        const mergedDoctor = {
          ...doctor,
          ...response.data,
          settings: response.data.settings ?? doctor?.settings ?? null,
        }
        localStorage.setItem("doctor", JSON.stringify(mergedDoctor))
        window.dispatchEvent(new Event("auth-user-updated"))
        initial.current = {
          name: values.name,
          email: values.email,
          phoneNumber: values.phoneNumber,
          username: values.username || "",
          dateOfBirth: values.dateOfBirth || "",
          gender: values.gender || "",
          profilePhotoUrl: profilePhotoUrl || "",
        }
        toast.success("Profile updated")
        return
      }

      toast.error(response?.messages?.[0]?.text || "Could not update profile")
    } catch {
      toast.error("Could not update profile")
    }
  }

  const handleChangePassword = async (values: ChangePasswordFormValues) => {
    setPasswordServerError(null)
    try {
      const response = await changePassword(values.currentPassword, values.newPassword)
      if (response?.status === "SUCCESS") {
        passwordForm.reset()
        setShowPasswordForm(false)
        toast.success("Password changed successfully")
        return
      }

      const errorMsg = response?.message || response?.messages?.[0]?.text || "Could not change password"
      setPasswordServerError(errorMsg)
      if (errorMsg.toLowerCase().includes("current")) {
        passwordForm.setError("currentPassword", { message: errorMsg })
      } else {
        passwordForm.setError("newPassword", { message: errorMsg })
      }
      toast.error(errorMsg)
    } catch (err: any) {
      const errorMsg = err?.message || "Could not change password"
      setPasswordServerError(errorMsg)
      passwordForm.setError("newPassword", { message: errorMsg })
      toast.error(errorMsg)
    }
  }

  const profileErrors = profileForm.formState.errors
  const passwordErrors = passwordForm.formState.errors
  const errorInputClass = "border-red-500 focus-visible:ring-red-300"

  return (
    <div className="h-screen overflow-hidden bg-background flex flex-col">
      <Header doctor={doctor} />
      <main className="max-w-3xl mx-auto w-full px-4 sm:px-6 pt-16 pb-10 space-y-6 flex-1 min-h-0 min-w-0 overflow-y-auto">
        <div className="flex flex-col items-center text-center gap-1">
          <h1 className="text-2xl font-bold text-foreground">My Account</h1>
          <p className="text-sm text-muted-foreground">Manage your profile, security, and display preferences.</p>
        </div>

        <section className="bg-card/70 dark:bg-slate-900/70 backdrop-blur-xl border border-border/50 dark:border-slate-800 rounded-2xl p-6 shadow-lg space-y-5">
          <h2 className="text-base font-semibold text-foreground text-center">Profile Information</h2>
          <form onSubmit={profileForm.handleSubmit(handleUpdateProfile)} className="space-y-5" noValidate>
            <div className="flex flex-col items-center text-center gap-3">
              <button type="button" onClick={handlePhotoPick} disabled={uploadingPhoto} className="relative shrink-0 group" title={uploadingPhoto ? "Uploading…" : "Change photo"}>
                {profilePhotoUrl ? (
                  <img
                    src={getMediaUrl(profilePhotoUrl)}
                    alt="Profile"
                    className="h-20 w-20 rounded-full object-cover border border-border"
                  />
                ) : (
                  <div className="h-20 w-20 rounded-full bg-muted flex items-center justify-center border border-border">
                    <Camera className="h-6 w-6 text-muted-foreground/60" />
                  </div>
                )}
                <div className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
                  {uploadingPhoto ? (
                    <Loader2 className="h-5 w-5 text-white animate-spin" />
                  ) : (
                    <Pencil className="h-5 w-5 text-white" />
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handlePhotoChange}
                />
              </button>
              <div className="text-sm text-muted-foreground">
                <p className="font-medium text-foreground">{doctor?.name || "User"}</p>
                <p>{doctor?.email}</p>
                {doctor?.departments?.[0] && (
                  <p className="text-xs mt-0.5">{doctor.departments[0].name}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Full Name
                </label>
                <Input
                  placeholder="Full name"
                  {...profileForm.register("name")}
                  className={profileErrors.name ? errorInputClass : ""}
                />
                <FieldError message={profileErrors.name?.message} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Email
                </label>
                <Input
                  placeholder="Email"
                  type="email"
                  {...profileForm.register("email")}
                  onChange={(e) => profileForm.setValue("email", sanitizeEmailInput(e.target.value))}
                  className={profileErrors.email ? errorInputClass : ""}
                />
                <FieldError message={profileErrors.email?.message} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Phone Number
                </label>
                <PhoneInputWithCountry
                  value={profileForm.watch("phoneNumber") || ""}
                  onChange={(val) =>
                    profileForm.setValue("phoneNumber", val, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                  aria-label="Phone number"
                />
                <FieldError message={profileErrors.phoneNumber?.message} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Username
                </label>
                <Input placeholder="Username" {...profileForm.register("username")} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Date of Birth
                </label>
                <IntelDatePicker
                  value={profileForm.watch("dateOfBirth") || ""}
                  maxYear={new Date().getFullYear()}
                  onChange={(val) =>
                    profileForm.setValue("dateOfBirth", val, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                  aria-label="Date of birth"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Gender
                </label>
                <div role="radiogroup" aria-label="Gender" className="grid grid-cols-2 gap-2">
                  {([
                    { value: Gender.MALE, label: "Male", symbol: "♂" },
                    { value: Gender.FEMALE, label: "Female", symbol: "♀" },
                  ] as const).map((g) => {
                    const selected = profileForm.watch("gender") === g.value
                    return (
                      <button
                        key={g.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() =>
                          profileForm.setValue("gender", g.value, {
                            shouldDirty: true,
                            shouldValidate: true,
                          })
                        }
                        className={`h-10 px-3 rounded-md border flex items-center justify-between gap-2 text-xs font-medium transition-all cursor-pointer ${
                          selected
                            ? "border-primary bg-primary/10 text-primary font-semibold"
                            : "border-border/70 bg-background dark:bg-input/30 text-muted-foreground hover:text-foreground hover:bg-muted/40"
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span className="text-sm leading-none" aria-hidden="true">
                            {g.symbol}
                          </span>
                          <span>{g.label}</span>
                        </span>
                        <span
                          className={`h-4 w-4 rounded border flex items-center justify-center text-[10px] ${
                            selected
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-muted-foreground/40"
                          }`}
                        >
                          {selected ? "✓" : ""}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {hasChanges && (
              <div className="flex items-center justify-center gap-3">
                <Button type="submit" className="rounded-full" disabled={updatingProfile}>
                  {updatingProfile ? "Updating..." : "Update Profile"}
                </Button>
                <Button type="button" variant="outline" className="rounded-full" onClick={discard} disabled={updatingProfile}>
                  Discard
                </Button>
              </div>
            )}
          </form>
        </section>

        <section className="bg-card/70 dark:bg-slate-900/70 backdrop-blur-xl border border-border/50 dark:border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
          <div className="flex flex-col items-center text-center gap-2">
            <h2 className="text-base font-semibold text-foreground flex items-center justify-center gap-2">
              <Lock className="w-4 h-4 text-primary" />
              <span>Security</span>
            </h2>
            {!showPasswordForm && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full gap-1.5"
                onClick={() => {
                  setPasswordServerError(null)
                  setShowPasswordForm(true)
                }}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Change Password</span>
              </Button>
            )}
          </div>

          {showPasswordForm && (
            <>
              {passwordServerError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-md flex items-start gap-2.5 text-sm text-red-700 dark:bg-red-950/40 dark:border-red-800 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600 dark:text-red-400" />
                  <span className="flex-1 font-medium leading-relaxed">{passwordServerError}</span>
                </div>
              )}
              <form onSubmit={passwordForm.handleSubmit(handleChangePassword)} className="space-y-4" noValidate>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <Input
                      type="password"
                      placeholder="Current password"
                      {...passwordForm.register("currentPassword", {
                        onChange: () => {
                          if (passwordServerError) setPasswordServerError(null)
                        },
                      })}
                      className={passwordErrors.currentPassword ? errorInputClass : ""}
                    />
                    <FieldError message={passwordErrors.currentPassword?.message} />
                  </div>
                  <div>
                    <Input
                      type="password"
                      placeholder="New password"
                      {...passwordForm.register("newPassword", {
                        onChange: () => {
                          if (passwordServerError) setPasswordServerError(null)
                        },
                      })}
                      className={passwordErrors.newPassword ? errorInputClass : ""}
                    />
                    <FieldError message={passwordErrors.newPassword?.message} />
                  </div>
                  <div>
                    <Input
                      type="password"
                      placeholder="Confirm new password"
                      {...passwordForm.register("confirmPassword", {
                        onChange: () => {
                          if (passwordServerError) setPasswordServerError(null)
                        },
                      })}
                      className={passwordErrors.confirmPassword ? errorInputClass : ""}
                    />
                    <FieldError message={passwordErrors.confirmPassword?.message} />
                  </div>
                </div>
                <div className="flex items-center justify-center gap-2">
                  <Button type="submit" size="sm" className="rounded-full" disabled={changingPassword}>
                    {changingPassword ? "Changing..." : "Save Password"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    disabled={changingPassword}
                    onClick={() => {
                      passwordForm.reset()
                      setPasswordServerError(null)
                      setShowPasswordForm(false)
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </>
          )}
        </section>

        {/* Display Settings: Font size, Theme, Layout (compact by default, Eye button toggles live preview) */}
        <section className="bg-card/70 dark:bg-slate-900/70 backdrop-blur-xl border border-border/50 dark:border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
          <div className="flex flex-col items-center text-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-foreground flex items-center justify-center gap-2">
                <Type className="w-4 h-4 text-primary" />
                <span>Display Settings</span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Text size, theme, and dashboard layout.
              </p>
            </div>

            <div className="flex items-center justify-center gap-2">
              <div role="tablist" className="flex items-center p-1 bg-muted/60 dark:bg-muted/40 rounded-xl border border-border/40 shrink-0">
                {([
                  { id: "font", label: "Font", icon: Type },
                  { id: "theme", label: "Theme", icon: Palette },
                  { id: "layout", label: "Layout", icon: LayoutGrid },
                  { id: "sound", label: "Sound", icon: Volume2 },
                ] as const).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={displayTab === t.id}
                    onClick={() => setDisplayTab(t.id)}
                    className={`flex items-center gap-1.5 py-1 px-2.5 rounded-lg text-xs font-medium transition-all duration-150 cursor-pointer ${
                      displayTab === t.id
                        ? "bg-background text-foreground shadow-sm font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <t.icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>

              <Button
                type="button"
                variant={showDisplayPreview ? "secondary" : "outline"}
                size="icon"
                className="h-8 w-8 rounded-xl shrink-0"
                onClick={() => setShowDisplayPreview((v) => !v)}
                title={showDisplayPreview ? "Hide preview" : "Preview"}
                aria-label={showDisplayPreview ? "Hide preview" : "Preview"}
              >
                {showDisplayPreview ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
              </Button>
            </div>
          </div>

          {displayTab === "font" ? (
            <FontSizePicker showPreview={showDisplayPreview} />
          ) : displayTab === "theme" ? (
            <ThemePicker showPreview={showDisplayPreview} />
          ) : displayTab === "sound" ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-border/60 bg-background/70 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  {soundEnabled ? (
                    <Volume2 className="w-4 h-4 text-primary shrink-0" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-muted-foreground shrink-0" />
                  )}
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      Notification Sounds
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Play audible chime on new visits, lab results, notes, and billing updates.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={soundEnabled ? "default" : "outline"}
                  className="h-7 text-xs rounded-full px-3"
                  onClick={() => {
                    const next = !soundEnabled
                    setSoundEnabledState(next)
                    setSoundEnabled(next)
                    if (next) {
                      void playNotificationSoundPreview(soundStyle)
                    }
                    toast.success(next ? "Notification sounds enabled" : "Notification sounds muted")
                  }}
                >
                  {soundEnabled ? "Enabled" : "Muted"}
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {NOTIFICATION_SOUND_PRESETS.map((preset) => {
                  const isSelected = soundStyle === preset.id
                  return (
                    <div
                      key={preset.id}
                      onClick={() => {
                        setSoundStyleState(preset.id)
                        setNotificationSoundStyle(preset.id)
                        if (!soundEnabled) {
                          setSoundEnabledState(true)
                          setSoundEnabled(true)
                        }
                        void playNotificationSoundPreview(preset.id)
                        toast.success(`Sound set to ${preset.label}`)
                      }}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-3 cursor-pointer transition-all ${
                        isSelected
                          ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                          : "border-border/60 bg-background/70 hover:bg-muted/50"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground">
                          {preset.label}
                        </p>
                        <p className="text-[11px] text-muted-foreground line-clamp-1">
                          {preset.description}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="icon"
                        variant={isSelected ? "default" : "outline"}
                        className="h-7 w-7 rounded-full shrink-0"
                        title={`Preview ${preset.label}`}
                        aria-label={`Preview ${preset.label}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          void playNotificationSoundPreview(preset.id)
                        }}
                      >
                        <Play className="w-3 h-3" />
                      </Button>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleSelectDashboardViewMode("grid")}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                    dashboardViewMode === "grid"
                      ? "bg-primary/10 border-primary text-primary shadow-xs font-semibold"
                      : "bg-muted/30 border-border/50 text-muted-foreground hover:text-foreground hover:bg-muted/50"
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Grid View</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectDashboardViewMode("list")}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                    dashboardViewMode === "list"
                      ? "bg-primary/10 border-primary text-primary shadow-xs font-semibold"
                      : "bg-muted/30 border-border/50 text-muted-foreground hover:text-foreground hover:bg-muted/50"
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>List View</span>
                </button>
              </div>
              {showDisplayPreview && (
                <div className="rounded-xl border border-border/60 bg-background/70 p-3">
                  {dashboardViewMode === "grid" ? (
                    <div className="grid grid-cols-3 gap-2">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="rounded-lg border border-border/50 bg-card p-2 space-y-1.5">
                          <div className="h-2.5 w-14 rounded bg-foreground/20" />
                          <div className="h-2 w-10 rounded bg-muted-foreground/25" />
                          <div className="h-4 w-full rounded bg-primary/15" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="flex items-center justify-between rounded-lg border border-border/50 bg-card px-3 py-2">
                          <div className="flex items-center gap-2">
                            <div className="h-3 w-3 rounded-full bg-primary/25" />
                            <div className="h-2.5 w-24 rounded bg-foreground/20" />
                          </div>
                          <div className="h-4 w-12 rounded-full bg-primary/15" />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
