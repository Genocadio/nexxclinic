"use client";

import { Suspense, useEffect, useMemo, useState, type SyntheticEvent } from "react";
import { useRouter, useSearchParams } from "@/lib/navigation";
import {
  ArrowLeft,
  Trash2,
  Activity,
  ChevronLeft,
  ChevronRight,
  Plus,
  Building2,
  FileText,
  X,
  AlertCircle,
  User,
  ShieldAlert,
  Pencil,
  RotateCcw,
  CheckCircle,
} from "lucide-react";
import { isInsuranceActive, insuranceStatusLabel } from "@/lib/insurance-utils";
import { formatDateOnly } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { toast } from "react-toastify";
import { useAuth } from "@/lib/auth-context";
import { isNoteUnreadForUser } from "@/lib/note-utils";
import Header from "@/components/header";
import { ClinicalFlagsBar } from "@/components/clinical/clinical-flags-bar";
import InlineTryAgain from "@/components/inline-try-again";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageLoading } from "@/components/ui/page-loading";
import { handleResponse } from "@/lib/response-handler";
import {
  useAddVisitVitalSigns,
  useUpdateVisitVitalSigns,
  useVisit,
  useDepartments,
  useAddDepartmentToVisit,
  useChangeVisitDepartmentProfile,
  useRemoveVisitDepartmentProfile,
  useUpdateVisitDepartmentStatus,
  normalizeVisitVitalSigns,
} from "@/hooks/auth-hooks";
import { AddDepartmentModal } from "@/components/add-department-modal";
import {
  ConsultationPatientHeaderStrip,
  type HeaderDepartmentOption,
} from "@/components/consultation/consultation-patient-header-strip";
import PatientHistorySidePane from "@/components/patient-history-side-pane";
import {
  useVisitDepartmentNotes,
  useAddVisitDepartmentNote,
  useMarkVisitDepartmentNotesViewed,
} from "@/hooks/visits/hooks";
import { VitalSignAlertBadge } from "@/components/vital-signs/vital-sign-alert-badge";
import { VitalSignsMewsBanner } from "@/components/vital-signs/vital-signs-mews-banner";

interface VitalRow {
  id: string;
  measurementName: string;
  value: string;
  unit: string;
  isPreset?: boolean;
}

const defaultRows = (initialHeight = "", initialWeight = ""): VitalRow[] => [
  {
    id: "preset-bp",
    measurementName: "Blood Pressure",
    value: "",
    unit: "mmHg",
    isPreset: true,
  },
  {
    id: "preset-hr",
    measurementName: "Heart Rate",
    value: "",
    unit: "bpm",
    isPreset: true,
  },
  {
    id: "preset-temp",
    measurementName: "Temperature",
    value: "",
    unit: "°C",
    isPreset: true,
  },
  {
    id: "preset-spo2",
    measurementName: "Oxygen Saturation",
    value: "",
    unit: "%",
    isPreset: true,
  },
  {
    id: "preset-weight",
    measurementName: "Weight",
    value: initialWeight || "",
    unit: "kg",
    isPreset: true,
  },
  {
    id: "preset-height",
    measurementName: "Height",
    value: initialHeight || "",
    unit: "cm",
    isPreset: true,
  },
];

function TriagePageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const visitId = searchParams.get("visitId") || "";
  const { doctor } = useAuth();
  const { visit, loading, error, refetch } = useVisit(visitId);
  const { addVisitVitalSigns, loading: savingVitals } = useAddVisitVitalSigns();
  const { updateVisitVitalSigns, loading: updatingVitals } =
    useUpdateVisitVitalSigns();
  const { departments = [] } = useDepartments();
  const { changeVisitDepartmentProfile, loading: changingProfile } =
    useChangeVisitDepartmentProfile();
  const { removeVisitDepartmentProfile, loading: removingProfile } =
    useRemoveVisitDepartmentProfile();
  const { updateDepartmentStatus, loading: updatingStatus } =
    useUpdateVisitDepartmentStatus();

  const [deptToCancel, setDeptToCancel] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [cancellingDept, setCancellingDept] = useState(false);

  const [rows, setRows] = useState<VitalRow[]>(defaultRows);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [addDeptOpen, setAddDeptOpen] = useState(false);
  const [vitalIndex, setVitalIndex] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null);
  // Inline validation for the vitals dialog (shown under the rows, no toasts).
  const [vitalFormError, setVitalFormError] = useState("");
  const [vitalRowErrors, setVitalRowErrors] = useState<Record<string, string>>(
    {},
  );

  const [deptToReEnable, setDeptToReEnable] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [reEnablingDept, setReEnablingDept] = useState(false);

  const handleReEnableDepartment = async (departmentId: string) => {
    if (reEnablingDept) return;
    setReEnablingDept(true);
    try {
      const res = await updateDepartmentStatus(departmentId, "PENDING");
      const ok = await handleResponse(res, {
        successMessage: "Department re-enabled successfully.",
        errorMessage: true,
      });
      if (ok) {
        setDeptToReEnable(null);
        await refetch();
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to re-enable department");
    } finally {
      setReEnablingDept(false);
    }
  };

  const handleCancelDepartment = async (departmentId: string) => {
    if (cancellingDept) return;
    setCancellingDept(true);
    try {
      const res = await updateDepartmentStatus(departmentId, "CANCELLED");
      const ok = await handleResponse(res, {
        successMessage: "Department cancelled successfully.",
        errorMessage: true,
      });
      if (ok) {
        setDeptToCancel(null);
        await refetch();
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to cancel department");
    } finally {
      setCancellingDept(false);
    }
  };

  const handleChangeProfile = async (
    visitDepartmentId: string,
    profileId: string | null,
  ) => {
    try {
      let res;
      if (!profileId) {
        res = await removeVisitDepartmentProfile(visitDepartmentId);
      } else {
        res = await changeVisitDepartmentProfile(visitDepartmentId, profileId);
      }
      const ok = await handleResponse(res, {
        successMessage: profileId
          ? "Department profile updated successfully."
          : "Department profile removed successfully.",
        errorMessage: true,
      });
      if (ok) {
        await refetch();
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to update profile");
    }
  };

  useEffect(() => {
    if (!loading && !visit && !error) router.push("/");
  }, [loading, visit, error, router]);

  useEffect(() => {
    if (visit?.departments && visit.departments.length > 0) {
      if (
        !selectedDeptId ||
        !visit.departments.some((d) => d.id === selectedDeptId)
      ) {
        const firstActive = visit.departments.find(
          (d) => d.status !== "COMPLETED" && d.status !== "CANCELLED",
        );
        setSelectedDeptId(firstActive ? firstActive.id : visit.departments[0].id);
      }
    } else {
      setSelectedDeptId(null);
    }
  }, [visit?.departments, selectedDeptId]);

  const patientName = visit
    ? `${visit.patient.firstName} ${visit.patient.lastName || ""}`.trim()
    : "Unknown patient";

  const getInitials = (name: string) => {
    if (!name) return "?";
    const parts = name.split(" ").filter(Boolean);
    return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase();
  };

  const getAge = (dob?: string) => {
    if (!dob) return null;
    try {
      const diff = Date.now() - new Date(dob).getTime();
      return Math.floor(diff / (1000 * 60 * 60 * 24 * 365.25));
    } catch {
      return null;
    }
  };

  const patientAge = useMemo(
    () => getAge(visit?.patient?.dateOfBirth),
    [visit?.patient?.dateOfBirth],
  );

  // Notes management for the unified top strip
  const { notes: allVisitNotes, refetch: refetchNotes } = useVisitDepartmentNotes(
    visit?.id || "",
    null
  );
  const { addVisitDepartmentNote } = useAddVisitDepartmentNote();
  const { markNotesViewed } = useMarkVisitDepartmentNotesViewed();

  const userRoles = doctor?.roles || [];
  const currentUserId = doctor?.id;

  const unreadNotesCount = useMemo(() => {
    return (allVisitNotes || []).filter((n: any) => {
      const deptId = String(n?.visitDepartmentId || "");
      const dept = visit?.departments?.find((d) => String(d.id) === deptId);
      return isNoteUnreadForUser(n, userRoles, currentUserId, dept);
    }).length;
  }, [allVisitNotes, userRoles, currentUserId, visit?.departments]);

  const handleAddNote = async (noteType: string, content: string) => {
    const deptId = selectedDeptId || visit?.departments?.[0]?.id;
    if (!deptId) {
      toast.error("No department found for this visit");
      return;
    }
    const result = await addVisitDepartmentNote(deptId, content, noteType);
    if (result?.status !== "SUCCESS") {
      throw new Error(result?.message || "Failed to add note");
    }
    await refetchNotes();
  };

  const handleMarkNotesViewed = async (noteId?: string) => {
    for (const d of visit?.departments || []) {
      if (d.id) {
        await markNotesViewed(d.id);
      }
    }
    await refetchNotes();
  };

  const departmentOptions: HeaderDepartmentOption[] = useMemo(() => {
    if (!visit?.departments) return [];
    return visit.departments.map((dept: any) => {
      const name = dept.department?.name || "Department";
      const isBilled =
        (dept.products || []).some(
          (p: any) =>
            p.status === "BILLED" ||
            p.status === "EXEMPTED" ||
            p.status === "PATIENT_SHARE_EXEMPTED"
        ) || dept.billing?.status === "BILLED";
      return {
        id: String(dept.id),
        name,
        status: dept.status,
        billingStatus: dept.billing?.status || (isBilled ? "BILLED" : undefined),
        isBilled,
      };
    });
  }, [visit?.departments]);

  const activeDepartmentName = useMemo(() => {
    const current = visit?.departments?.find((d: any) => d.id === selectedDeptId);
    return current?.department?.name || departmentOptions[0]?.name || "";
  }, [visit?.departments, selectedDeptId, departmentOptions]);

  const handleSelectDepartment = (name: string) => {
    const found = visit?.departments?.find((d: any) => d.department?.name === name);
    if (found) {
      setSelectedDeptId(found.id);
    }
  };

  const activeInsuranceAcronym = useMemo(() => {
    const insurances = visit?.patient?.patientInsurances || [];
    const activeIns = insurances.find((ins: any) => isInsuranceActive(ins));
    return activeIns?.insuranceProvider?.acronym || activeIns?.insuranceProvider?.insuranceName || null;
  }, [visit]);

  const patientLabel = visit
    ? `${visit.patient.firstName} ${visit.patient.lastName || ""}`.trim()
    : "Unknown patient";

  const ageGenderSummary = useMemo(() => {
    if (!visit?.patient) return null;
    const parts: string[] = [];
    if (patientAge !== null) parts.push(`${patientAge}y`);
    if (visit.patient.gender) parts.push(visit.patient.gender);
    return parts.length > 0 ? parts.join(", ") : "—";
  }, [visit?.patient, patientAge]);

  const groupedEntries = useMemo(
    () => normalizeVisitVitalSigns(visit?.vitalSigns || []),
    [visit?.vitalSigns],
  );

  useEffect(() => {
    setVitalIndex((i) => Math.min(i, Math.max(0, groupedEntries.length - 1)));
  }, [groupedEntries.length]);

  const getPreviousHeightAndWeight = () => {
    let prevHeight = "";
    let prevWeight = "";
    for (const group of groupedEntries) {
      for (const m of group.measurements || []) {
        const name = (m.measurementName || "").trim().toLowerCase();
        if (!prevHeight && name === "height" && m.value) {
          prevHeight = m.value;
        }
        if (!prevWeight && name === "weight" && m.value) {
          prevWeight = m.value;
        }
      }
      if (prevHeight && prevWeight) break;
    }
    return { prevHeight, prevWeight };
  };

  const canEditGroup = (group: any) => {
    if (visit?.status === "COMPLETED" || visit?.status === "CANCELLED")
      return false;
    if (!group.createdAt || group.createdAt === "unknown") return false;
    const createdTime = new Date(group.createdAt).getTime();
    if (isNaN(createdTime)) return false;
    const tenMinutes = 10 * 60 * 1000;
    return Date.now() - createdTime <= tenMinutes;
  };

  const handleOpenAddVitals = () => {
    setEditingGroupId(null);
    const { prevHeight, prevWeight } = getPreviousHeightAndWeight();
    setRows(defaultRows(prevHeight, prevWeight));
    setVitalFormError("");
    setVitalRowErrors({});
    setModalOpen(true);
  };

  const handleEditVitalsGroup = (group: any) => {
    setEditingGroupId(group.id);
    const presetNames = [
      "Blood Pressure",
      "Heart Rate",
      "Temperature",
      "Oxygen Saturation",
      "Weight",
      "Height",
    ];
    const mappedRows: VitalRow[] = (group.measurements || []).map(
      (m: any, idx: number) => ({
        id: m.id || `edit-${idx}`,
        measurementName: m.measurementName,
        value: m.value,
        unit: m.unit,
        isPreset: presetNames.includes(m.measurementName),
      }),
    );
    setRows(mappedRows.length > 0 ? mappedRows : defaultRows());
    setVitalFormError("");
    setVitalRowErrors({});
    setModalOpen(true);
  };

  const updateRow = (rowId: string, field: keyof VitalRow, value: string) => {
    setRows((rs) =>
      rs.map((r) => (r.id === rowId ? { ...r, [field]: value } : r)),
    );
    if (vitalRowErrors[rowId] || vitalFormError) {
      setVitalRowErrors((prev) => {
        const next = { ...prev };
        // Custom rows can have three error keys (name/value/unit).
        delete next[rowId];
        delete next[`${rowId}:name`];
        delete next[`${rowId}:unit`];
        return next;
      });
      setVitalFormError("");
    }
  };
  const removeRow = (rowId: string) => {
    setRows((rs) => rs.filter((r) => r.id !== rowId));
    setVitalRowErrors((prev) => {
      const next = { ...prev };
      delete next[rowId];
      return next;
    });
  };
  const addRow = () => {
    const newId = `custom-${Date.now()}`;
    setRows((rs) => [
      ...rs,
      {
        id: newId,
        measurementName: "",
        value: "",
        unit: "",
        isPreset: false,
      },
    ]);
  };
  const resetRows = () => {
    const { prevHeight, prevWeight } = getPreviousHeightAndWeight();
    setRows(defaultRows(prevHeight, prevWeight));
    setEditingGroupId(null);
    setVitalFormError("");
    setVitalRowErrors({});
  };

  const handleSubmit = async (e?: SyntheticEvent): Promise<boolean> => {
    if (e) e.preventDefault();
    const rowsToSend = rows.filter((row) =>
      row.isPreset
        ? !!row.value.trim()
        : !!(row.measurementName.trim() || row.value.trim() || row.unit.trim()),
    );
    if (!rowsToSend.length) {
      setVitalFormError("Add at least one vital sign before saving.");
      return false;
    }
    // Per-row inline errors — shown directly under each field.
    const rowErrors: Record<string, string> = {};
    rowsToSend.forEach((row) => {
      if (row.isPreset && !row.value.trim()) {
        rowErrors[row.id] = "Value cannot be empty";
      } else if (!row.isPreset) {
        if (!row.measurementName.trim())
          rowErrors[`${row.id}:name`] = "Name is required";
        if (!row.value.trim()) rowErrors[row.id] = "Value cannot be empty";
        if (!row.unit.trim()) rowErrors[`${row.id}:unit`] = "Unit is required";
      }
    });
    if (Object.keys(rowErrors).length > 0) {
      setVitalRowErrors(rowErrors);
      setVitalFormError("");
      return false;
    }
    const payload = rowsToSend.map((r) => ({
      measurementName: r.measurementName.trim(),
      value: r.value.trim(),
      unit: r.unit.trim(),
    }));

    if (!visit) {
      toast.error("Visit not loaded yet");
      return false;
    }
    try {
      let response;
      if (editingGroupId) {
        response = await updateVisitVitalSigns(editingGroupId, payload);
      } else {
        response = await addVisitVitalSigns(visit.id, payload);
      }
      const saved = await handleResponse(response, {
        successMessage: editingGroupId
          ? "Vital signs updated successfully."
          : "Vital signs saved successfully.",
        errorMessage: true,
      });
      if (saved) {
        resetRows();
        setEditingGroupId(null);
        await refetch();
        return true;
      }
      return false;
    } catch (err: any) {
      toast.error(err?.message || "Failed to save vital signs");
      return false;
    }
  };

  // While loading (or before visit has arrived), always show skeleton.
  // This prevents the transient "Visit not found" flash on refresh.
  if (loading || (!visit && !error)) {
    return <PageLoading variant="triage" />;
  }

  if (error)
    return (
      <div className="h-screen overflow-hidden flex flex-col bg-background">
        <Header doctor={doctor} />
        <div className="max-w-5xl mx-auto px-6 py-8 flex-1 min-h-0 min-w-0 overflow-y-auto">
          <InlineTryAgain
            onTryAgain={async () => {
              await refetch();
            }}
          />
        </div>
      </div>
    );

  if (!visit) return <PageLoading variant="triage" />;

  return (
    <div className="h-screen overflow-hidden flex flex-col bg-[radial-gradient(circle_at_top_left,_rgba(99,102,241,0.18),_transparent_34%),radial-gradient(circle_at_top_right,_rgba(14,165,233,0.16),_transparent_28%),linear-gradient(180deg,_rgba(248,250,252,1)_0%,_rgba(241,245,249,1)_100%)] dark:bg-[radial-gradient(circle_at_top_left,_rgba(99,102,241,0.18),_transparent_34%),radial-gradient(circle_at_top_right,_rgba(14,165,233,0.16),_transparent_28%),linear-gradient(180deg,_rgba(15,23,42,1)_0%,_rgba(15,23,42,1)_100%)]">
      <Header doctor={doctor} />

      {/* Top Patient Header Strip — floating on main triage background */}
      <div className="flex-shrink-0 px-3 sm:px-6 pt-2 pb-0.5 z-30 flex justify-center">
        <ConsultationPatientHeaderStrip
          className="shadow-md"
          patient={visit.patient}
          patientLabel={patientLabel}
          ageGenderSummary={ageGenderSummary}
          activeInsuranceAcronym={activeInsuranceAcronym}
          visitInsurances={visit.patient?.patientInsurances || []}
          departmentName={activeDepartmentName}
          departments={departmentOptions}
          activeDepartmentName={activeDepartmentName}
          onSelectDepartment={handleSelectDepartment}
          onAddDepartment={() => setAddDeptOpen(true)}
          visitId={visit.id}
          historyOpen={historyOpen}
          onToggleHistory={() => setHistoryOpen((prev) => !prev)}
          notes={allVisitNotes}
          noteTypes={["PUBLIC", "CONSULTATION", "BILLING", "ADMIN"]}
          allowedDisplayTypes={["PUBLIC", "CONSULTATION", "BILLING", "ADMIN"]}
          unreadNotesCount={unreadNotesCount}
          notesTitle="Visit Notes"
          firstVisitDepartmentId={selectedDeptId || visit.departments?.[0]?.id}
          isTerminalVisit={visit.status === "COMPLETED" || visit.status === "CANCELLED" || visit.status === "FINALISED"}
          onAddNote={handleAddNote}
          onMarkNotesViewed={handleMarkNotesViewed}
          showClinicalFlags
        />
      </div>

      {/* Patient History Side Pane */}
      {historyOpen && (
        <PatientHistorySidePane
          patientId={visit.patient.id}
          currentVisitId={visit.id}
          currentVisitDepartmentId={selectedDeptId}
          onClose={() => setHistoryOpen(false)}
        />
      )}

      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-2 pb-8 flex-1 min-h-0 min-w-0 overflow-y-auto">
        {/* Vital Signs Section (Centered Vertical Tables + Increased Height + Rightmost Circular Add Button) */}
        <div className="flex justify-center w-full mt-2 mb-4">
          <div className="w-full max-w-5xl space-y-4">
            <div className="flex items-center justify-between px-2">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-primary/10 text-primary">
                  <Activity className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-foreground">
                    Vital Signs
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Recorded physiological measurements
                  </p>
                </div>
                {groupedEntries.length > 0 && (
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/25 font-semibold ml-2">
                    {groupedEntries.length}{" "}
                    {groupedEntries.length === 1 ? "record" : "records"}
                  </span>
                )}
              </div>
            </div>

            <div className="flex [justify-content:safe_center] items-stretch gap-6 overflow-x-auto pb-4 pt-1 scrollbar-thin">
              {groupedEntries.map((group, index) => {
                const isLatest = index === 0;
                const canEdit = canEditGroup(group);

                return (
                  <div
                    key={group.id || group.createdAt}
                    className={`flex-shrink-0 w-80 sm:w-96 rounded-3xl border bg-card/95 shadow-xl backdrop-blur-2xl overflow-hidden flex flex-col min-h-[380px] transition-all hover:shadow-2xl ${
                      isLatest
                        ? "border-primary/50 ring-2 ring-primary/30"
                        : "border-border/80"
                    }`}
                  >
                    {/* Table Header */}
                    <div className="flex items-center justify-between px-5 py-3.5 border-b border-border/70 bg-muted/40">
                      <div className="flex items-center gap-2 min-w-0">
                        {isLatest && (
                          <span className="text-[11px] uppercase font-extrabold tracking-wider px-2 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/40 shadow-xs">
                            Latest
                          </span>
                        )}
                        <span className="text-sm font-bold text-foreground truncate">
                          {group.createdAt && group.createdAt !== "unknown"
                            ? new Date(group.createdAt).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              }) +
                              " • " +
                              new Date(group.createdAt).toLocaleDateString([], {
                                month: "short",
                                day: "numeric",
                              })
                            : "Recorded"}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <VitalSignsMewsBanner
                          measurements={group.measurements}
                          patientAge={patientAge}
                          compact
                        />
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleEditVitalsGroup(group)}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/15 transition-all cursor-pointer"
                            title="Edit vitals (within 10m)"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {group.addedBy && (
                      <div className="px-5 py-1.5 bg-muted/15 text-xs text-muted-foreground font-medium border-b border-border/40 truncate">
                        Recorded by {group.addedBy.firstName || ""}{" "}
                        {group.addedBy.lastName || ""}
                      </div>
                    )}

                    {/* Vertical Table */}
                    <div className="p-0 flex-1 flex flex-col justify-between">
                      <table className="w-full text-sm text-left border-collapse">
                        <tbody>
                          {group.measurements.map((vital: any, mIdx: number) => (
                            <tr
                              key={vital.id || mIdx}
                              className="border-b border-border/50 last:border-0 hover:bg-muted/25 transition-colors"
                            >
                              <td className="px-5 py-3 font-medium text-foreground/80">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span>{vital.measurementName}</span>
                                  <VitalSignAlertBadge
                                    measurementName={vital.measurementName}
                                    value={vital.value}
                                    patientAge={patientAge}
                                  />
                                </div>
                              </td>
                              <td className="px-5 py-3 text-right whitespace-nowrap">
                                <span className="text-xl sm:text-2xl font-bold text-indigo-700 dark:text-indigo-300">
                                  {vital.value}
                                </span>
                                <span className="text-xs font-semibold text-muted-foreground ml-1.5">
                                  {vital.unit}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}

              {/* Circular Add Button on the rightmost */}
              {visit.status !== "COMPLETED" && visit.status !== "CANCELLED" && (
                <div className="flex-shrink-0 flex flex-col items-center justify-center min-h-[380px] w-36 gap-3 border-2 border-dashed border-primary/40 hover:border-primary/80 rounded-3xl bg-card/50 hover:bg-primary/5 transition-all p-4 shadow-sm hover:shadow-md">
                  <button
                    type="button"
                    onClick={handleOpenAddVitals}
                    className="w-16 h-16 rounded-full border-2 border-primary/60 hover:border-primary bg-primary/10 hover:bg-primary text-primary hover:text-white flex items-center justify-center shadow-lg hover:shadow-2xl hover:scale-110 transition-all cursor-pointer group"
                    title="Add Vital Signs"
                  >
                    <Plus className="w-8 h-8 transition-transform group-hover:scale-110" />
                  </button>
                  <span className="text-xs font-bold text-muted-foreground hover:text-primary transition-colors text-center">
                    Add Vitals
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Visit Departments (Pill Dock) */}
        <div className="flex items-center justify-center mt-6">
          <div className="flex flex-wrap items-center justify-center gap-2 p-1.5 bg-card/85 backdrop-blur-md rounded-full border border-border/70 shadow-sm max-w-full">
            {visit.departments && visit.departments.length > 0 ? (
              <>
                {visit.departments.map((dept, index) => {
                  const isCompleted =
                    dept.status === "COMPLETED" || dept.status === "FINALISED";
                  const isCancelled = dept.status === "CANCELLED";
                  const isVisitActive =
                    visit.status !== "CANCELLED" &&
                    visit.status !== "COMPLETED" &&
                    visit.status !== "FINALISED";
                  const canReEnable = isCancelled && isVisitActive;

                  // Can cancel department check: not terminal, no billed products
                  const deptProducts = dept.products || [];
                  const hasBilledProducts = deptProducts.some(
                    (p: any) =>
                      p.status === "BILLED" ||
                      p.status === "EXEMPTED" ||
                      p.status === "PATIENT_SHARE_EXEMPTED",
                  );
                  const canCancel =
                    !isCompleted && !isCancelled && !hasBilledProducts;

                  const totalDepts = visit.departments?.length ?? 0;
                  const isMany = totalDepts > 6;
                  const isOlder = isMany && index < totalDepts - 4;
                  const deptName = dept.department?.name || `Dept #${index + 1}`;
                  const shortLetters = deptName.replace(/[^a-zA-Z]/g, "").slice(0, 2).toUpperCase() || "DP";

                  return (
                    <div
                      key={dept.id}
                      onDoubleClick={() => {
                        if (canReEnable) {
                          setDeptToReEnable({ id: dept.id, name: deptName });
                        }
                      }}
                      className={`group relative flex items-center h-8 rounded-full text-xs font-semibold transition-all duration-300 ease-in-out border ${
                        canReEnable ? "cursor-pointer hover:border-red-400" : ""
                      } ${
                        isCompleted
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25"
                          : isCancelled
                          ? "bg-red-500/10 text-red-500 border-red-500/20 line-through opacity-70"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/25"
                      } ${
                        isOlder
                          ? "px-2.5 hover:px-3.5"
                          : "px-3.5"
                      }`}
                      title={deptName}
                    >
                      <span
                        className={`w-2 h-2 rounded-full flex-shrink-0 ${
                          isCompleted
                            ? "bg-emerald-500"
                            : isCancelled
                            ? "bg-red-500"
                            : "bg-amber-500 animate-pulse"
                        }`}
                      />

                      {isOlder ? (
                        <>
                          {/* 2-letter abbreviation by default when older */}
                          <span className="font-bold uppercase tracking-wider ml-1.5 group-hover:hidden select-none">
                            {shortLetters}
                          </span>
                          {/* Expands on hover to show full name, status, and cancel */}
                          <div className="hidden group-hover:flex items-center gap-1.5 ml-1.5 whitespace-nowrap animate-in fade-in duration-200">
                            <span className="font-bold max-w-[160px] truncate">
                              {deptName}
                            </span>
                            <span className="text-[11px] uppercase font-bold opacity-80">
                              {dept.status || "PENDING"}
                            </span>
                            {canReEnable && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeptToReEnable({
                                    id: dept.id,
                                    name: deptName,
                                  });
                                }}
                                title="Re-enable department"
                                className="ml-1 text-muted-foreground hover:text-emerald-600 transition-colors cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canCancel && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeptToCancel({
                                    id: dept.id,
                                    name: deptName,
                                  });
                                }}
                                title="Cancel department"
                                className="ml-1 text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="flex items-center gap-1.5 ml-1.5 whitespace-nowrap">
                          <span className="font-bold max-w-[160px] truncate">
                            {deptName}
                          </span>
                          <span className="text-[11px] uppercase font-bold opacity-80">
                            {dept.status || "PENDING"}
                          </span>
                          {canReEnable && (
                            <button
                              type="button"
                              onClick={() =>
                                setDeptToReEnable({
                                  id: dept.id,
                                  name: deptName,
                                })
                              }
                              title="Re-enable department"
                              className="ml-1 text-muted-foreground hover:text-emerald-600 transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              onClick={() =>
                                setDeptToCancel({
                                  id: dept.id,
                                  name: deptName,
                                })
                              }
                              title="Cancel department"
                              className="ml-1 text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {visit.status !== "COMPLETED" &&
                  visit.status !== "CANCELLED" && (
                    <>
                      <button
                        type="button"
                        onClick={() => setAddDeptOpen(true)}
                        className="flex items-center gap-1.5 h-8 px-3.5 rounded-full text-xs font-semibold border border-dashed border-primary/50 hover:border-primary bg-primary/5 hover:bg-primary/10 text-primary transition-all cursor-pointer shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Department</span>
                      </button>
                      {(visit.departments || []).some(
                        (d) => String(d.status || "").toUpperCase() !== "CANCELLED",
                      ) && (
                        <button
                          type="button"
                          onClick={() => {
                            toast.success("Triage complete — patient queued in assigned department");
                            router.push("/");
                          }}
                          className="flex items-center gap-1.5 h-8 px-4 rounded-full text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-all cursor-pointer shadow-xs"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>Finish Triage</span>
                        </button>
                      )}
                    </>
                  )}
              </>
            ) : (
              visit.status !== "COMPLETED" &&
              visit.status !== "CANCELLED" && (
                <button
                  type="button"
                  onClick={() => setAddDeptOpen(true)}
                  className="flex items-center gap-1.5 h-8 px-4 rounded-full text-xs font-semibold border border-dashed border-primary/50 hover:border-primary bg-primary/5 hover:bg-primary/10 text-primary transition-all cursor-pointer shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Department</span>
                </button>
              )
            )}
          </div>
        </div>

        <ConfirmDialog
          open={Boolean(deptToReEnable)}
          onOpenChange={(open) => {
            if (!open) setDeptToReEnable(null);
          }}
          title="Re-enable Department"
          description={
            deptToReEnable
              ? `Are you sure you want to re-enable the ${deptToReEnable.name} department for this visit? It will be restored to active status on this visit.`
              : undefined
          }
          confirmLabel={reEnablingDept ? "Re-enabling..." : "Re-enable Department"}
          busy={reEnablingDept}
          onConfirm={() => {
            if (deptToReEnable) {
              void handleReEnableDepartment(deptToReEnable.id);
            }
          }}
        />

        <ConfirmDialog
          open={Boolean(deptToCancel)}
          onOpenChange={(open) => {
            if (!open) setDeptToCancel(null);
          }}
          title="Cancel Department"
          description={
            deptToCancel
              ? `Are you sure you want to cancel the ${deptToCancel.name} department for this visit? This action cannot be undone.`
              : undefined
          }
          confirmLabel={cancellingDept ? "Cancelling..." : "Cancel Department"}
          destructive
          busy={cancellingDept}
          onConfirm={() => {
            if (deptToCancel) {
              void handleCancelDepartment(deptToCancel.id);
            }
          }}
        />

        <Dialog open={modalOpen} onOpenChange={setModalOpen}>
          <DialogContent
            showCloseButton={false}
            className="sm:max-w-2xl bg-card/95 text-card-foreground border border-border/80 rounded-3xl shadow-2xl p-6 flex flex-col gap-4"
            onPointerDownOutside={(e) => e.preventDefault()}
            onEscapeKeyDown={(e) => e.preventDefault()}
          >
            {/* Header */}
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-primary/10 text-primary border border-primary/20">
                <Activity className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-foreground">
                  {editingGroupId ? "Edit Vital Signs" : "Record Vital Signs"}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Enter patient physiological measurements
                </DialogDescription>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
              {vitalFormError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-medium"
                >
                  {vitalFormError}
                </div>
              )}

              {/* Live MEWS Risk Banner as nurse enters measurements */}
              {rows.some((r) => !!r.value.trim()) && (
                <VitalSignsMewsBanner
                  measurements={rows.filter((r) => !!r.value.trim())}
                  patientAge={patientAge}
                  compact
                  className="mb-1"
                />
              )}

              {/* 6 Preset vitals in a sleek 3-column / 2-row grid (no scrolling needed) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {rows
                  .filter((r) => r.isPreset)
                  .map((row) => {
                    const hasError = !!vitalRowErrors[row.id];
                    return (
                      <div
                        key={row.id}
                        className={`rounded-2xl border p-3 bg-muted/20 hover:bg-muted/30 transition-all flex flex-col justify-between gap-1 focus-within:ring-2 focus-within:ring-primary/30 focus-within:border-primary ${
                          hasError
                            ? "border-red-500/80 bg-red-500/5"
                            : "border-border/70 hover:border-primary/40"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-foreground/80 truncate">
                            {row.measurementName}
                          </span>
                          <span className="text-[11px] font-bold text-muted-foreground bg-muted/70 px-1.5 py-0.5 rounded-md">
                            {row.unit}
                          </span>
                        </div>
                        <Input
                          value={row.value}
                          onChange={(ev) =>
                            updateRow(row.id, "value", ev.target.value)
                          }
                          placeholder={
                            row.measurementName === "Blood Pressure"
                              ? "120/80"
                              : row.measurementName === "Heart Rate"
                              ? "72"
                              : row.measurementName === "Temperature"
                              ? "37.0"
                              : row.measurementName === "Oxygen Saturation"
                              ? "98"
                              : row.measurementName === "Weight"
                              ? "70"
                              : row.measurementName === "Height"
                              ? "165"
                              : "Value"
                          }
                          className="h-8 text-lg font-bold text-indigo-700 dark:text-indigo-300 placeholder:text-muted-foreground/30 border-0 bg-transparent px-0 focus-visible:ring-0 shadow-none"
                        />
                        {row.value.trim() && (
                          <div className="pt-0.5">
                            <VitalSignAlertBadge
                              measurementName={row.measurementName}
                              value={row.value}
                              patientAge={patientAge}
                              compact
                            />
                          </div>
                        )}
                        {hasError && (
                          <p className="text-[11px] font-medium text-red-600 dark:text-red-400 truncate">
                            {vitalRowErrors[row.id]}
                          </p>
                        )}
                      </div>
                    );
                  })}
              </div>

              {/* Custom Measurements (if any) */}
              {rows.some((r) => !r.isPreset) && (
                <div className="space-y-2 pt-1">
                  <div className="text-xs font-semibold text-muted-foreground">
                    Additional Measurements
                  </div>
                  <div className="space-y-2 max-h-36 overflow-y-auto pr-1 scrollbar-thin">
                    {rows
                      .filter((r) => !r.isPreset)
                      .map((row) => (
                        <div
                          key={row.id}
                          className="flex items-center gap-2 p-2 rounded-xl border border-border/60 bg-muted/20"
                        >
                          <div className="flex-1">
                            <Input
                              value={row.measurementName}
                              onChange={(e) =>
                                updateRow(
                                  row.id,
                                  "measurementName",
                                  e.target.value,
                                )
                              }
                              placeholder="Name (e.g. Glucose)"
                              className={`h-8 text-xs font-medium ${
                                vitalRowErrors[`${row.id}:name`]
                                  ? "border-red-500"
                                  : ""
                              }`}
                            />
                            {vitalRowErrors[`${row.id}:name`] && (
                              <p className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                                {vitalRowErrors[`${row.id}:name`]}
                              </p>
                            )}
                          </div>
                          <div className="w-24">
                            <Input
                              value={row.value}
                              onChange={(e) =>
                                updateRow(row.id, "value", e.target.value)
                              }
                              placeholder="Value"
                              className={`h-8 text-xs font-bold ${
                                vitalRowErrors[row.id] ? "border-red-500" : ""
                              }`}
                            />
                            {vitalRowErrors[row.id] && (
                              <p className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                                {vitalRowErrors[row.id]}
                              </p>
                            )}
                          </div>
                          <div className="w-20">
                            <Input
                              value={row.unit}
                              onChange={(e) =>
                                updateRow(row.id, "unit", e.target.value)
                              }
                              placeholder="Unit"
                              className={`h-8 text-xs ${
                                vitalRowErrors[`${row.id}:unit`]
                                  ? "border-red-500"
                                  : ""
                              }`}
                            />
                            {vitalRowErrors[`${row.id}:unit`] && (
                              <p className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                                {vitalRowErrors[`${row.id}:unit`]}
                              </p>
                            )}
                          </div>
                          {row.measurementName.trim() && row.value.trim() && (
                            <VitalSignAlertBadge
                              measurementName={row.measurementName}
                              value={row.value}
                              patientAge={patientAge}
                              compact
                            />
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeRow(row.id)}
                            className="h-8 w-8 text-muted-foreground hover:text-destructive rounded-lg flex-shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Add Custom Vital Trigger */}
              <div className="flex items-center justify-between pt-0.5">
                <button
                  type="button"
                  onClick={addRow}
                  className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add custom vital
                </button>
              </div>

              {/* Action Buttons (Cancel and Save/Update, No X button in header) */}
              <div className="flex items-center justify-between pt-3 border-t border-border/60">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    resetRows();
                    setModalOpen(false);
                  }}
                  className="rounded-full px-5 font-semibold"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={async () => {
                    const saved = await handleSubmit();
                    if (saved) setModalOpen(false);
                  }}
                  disabled={savingVitals || updatingVitals}
                  className="rounded-full px-6 bg-gradient-to-r from-[#25D2D8] via-[#5F77E8] to-[#3CAAD8] hover:opacity-90 text-white font-semibold shadow-md cursor-pointer"
                >
                  {savingVitals || updatingVitals
                    ? "Saving..."
                    : editingGroupId
                    ? "Update vital signs"
                    : "Save vital signs"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        <AddDepartmentModal
          visit={visit}
          isOpen={addDeptOpen}
          onClose={() => setAddDeptOpen(false)}
          onSuccess={async () => {
            setAddDeptOpen(false);
            await refetch();
          }}
        />
      </main>
    </div>
  );
}

export default function TriagePage() {
  return <Suspense fallback={<PageLoading />}><TriagePageInner /></Suspense>;
}
