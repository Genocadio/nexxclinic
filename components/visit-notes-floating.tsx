"use client";

import { useEffect, useMemo, useState, useRef, useCallback } from "react";
import {
  StickyNote,
  Plus,
  Send,
  X,
  Check,
  CheckCheck,
  Pencil,
  ReceiptText,
  Stethoscope,
  FileText,
  MessageSquare,
  Sparkles,
  Clock,
  User,
  List,
  ListOrdered,
  AlertTriangle,
  Link2,
  UserCheck,
} from "lucide-react";
import { toast } from "react-toastify";
import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAuth } from "@/lib/auth-context";
import { hasRole } from "@/lib/role-utils";
import {
  canUserViewNote,
  filterNotesByDisplayTypes,
  isNoteUnreadForUser,
  isAdminOrManager,
} from "@/lib/note-utils";
import { useVisitLiveness } from "@/hooks/use-visit-liveness";
import { useSearchWorkers } from "@/hooks/workers/hooks";
import { playNoteNotificationSound } from "@/lib/sound-notifications";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface VisitNoteItem {
  id?: string;
  content?: string | null;
  noteType?: string | null;
  visitDepartmentId?: string | null;
  visitDepartment?: {
    id?: string;
    department?: {
      id?: string;
      name?: string;
    } | null;
  } | null;
  createdBy?: {
    id?: string;
    firstName?: string;
    lastName?: string;
    roles?: string[];
    role?: string;
  };
  createdAt?: string;
  viewed?: boolean;
  targetUsers?: Array<{
    id?: string;
    firstName?: string | null;
    lastName?: string | null;
  }> | null;
  requiresAck?: boolean | null;
  referenceType?: string | null;
  referenceId?: string | null;
  referenceLabel?: string | null;
}

export interface AddNoteOptions {
  targetUserIds?: string[];
  requiresAck?: boolean;
  referenceType?: string;
  referenceId?: string;
  referenceLabel?: string;
}

export interface NoteReferenceOption {
  type: string;
  id: string;
  label: string;
}

export interface VisitDepartmentOption {
  id: string;
  name?: string;
  status?: string | null;
  isBilled?: boolean;
  billingStatus?: string | null;
  billing?: {
    billed?: boolean;
    billingStatus?: string | null;
  } | null;
  processors?: Array<{
    id?: string;
    firstName?: string | null;
    lastName?: string | null;
  }> | null;
  completedAt?: string | null;
  updatedAt?: string | null;
  createdAt?: string | null;
  department?: {
    id?: string;
    name?: string;
  } | null;
}

export interface VisitNotesFloatingProps {
  notes: VisitNoteItem[];
  noteTypes: string[];
  title?: string;
  allowedDisplayTypes?: string[];
  onAddNote?: (
    noteType: string,
    content: string,
    visitDepartmentId?: string,
    options?: AddNoteOptions,
  ) => Promise<void>;
  onMarkAsViewed?: (noteId?: string, visitDepartmentId?: string) => Promise<void>;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onAddNoteDialogOpenChange?: (open: boolean) => void;
  hideToggleButton?: boolean;
  visitId?: string;
  visitDepartmentId?: string;
  visitDepartments?: VisitDepartmentOption[];
  referenceOptions?: NoteReferenceOption[];
  variant?: "floating" | "dropdown";
}

const QUICK_TEMPLATES: Record<string, string[]> = {
  BILLING: [
    "Waived per doctor instructions",
    "Insurance pending pre-auth",
    "Patient to settle balance tomorrow",
    "Paid via MoMo at cash desk",
    "Split payment agreed with patient",
  ],
  CONSULTATION: [
    "Urgent lab review needed",
    "Patient counselled on medication compliance",
    "Handover to nursing for observation",
    "Review in 2 weeks or if symptoms persist",
    "Specialist referral advised",
  ],
  ADMIN: [
    "Medical report requested by patient",
    "National ID / Insurance verified",
    "Patient consent form signed",
    "Patient transferred to another facility",
  ],
  FORMS: [
    "Lab investigation forms attached",
    "Radiology requisition sent",
    "External referral documents ready",
  ],
  PUBLIC: [
    "Patient attended and oriented",
    "Patient accompanied by caregiver",
    "Follow-up appointment booked",
    "Discharge instructions provided",
  ],
  CORRECTION: [
    "Billing correction requested",
    "Result / exam entry needs amendment",
    "Updated after department completion",
  ],
};

function getNoteTypeConfig(noteType?: string | null) {
  const norm = String(noteType || "PUBLIC").toUpperCase();
  switch (norm) {
    case "BILLING":
      return {
        label: "Billing",
        fullLabel: "Billing / Financial",
        icon: ReceiptText,
        badgeClass:
          "bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border-amber-200 dark:border-amber-800",
        borderAccent: "border-l-amber-500",
        cardBg: "bg-amber-50/40 dark:bg-amber-950/20",
        pillActive: "bg-amber-600 text-white shadow-sm",
        pillInactive: "hover:bg-amber-50 text-amber-900 dark:text-amber-200 dark:hover:bg-amber-950/40",
        placeholder: "Write financial or billing note (e.g. waiver rationale, payment agreement)...",
      };
    case "CONSULTATION":
    case "CLINICAL":
      return {
        label: "Clinical",
        fullLabel: "Clinical Handover",
        icon: Stethoscope,
        badgeClass:
          "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
        borderAccent: "border-l-emerald-500",
        cardBg: "bg-emerald-50/40 dark:bg-emerald-950/20",
        pillActive: "bg-emerald-600 text-white shadow-sm",
        pillInactive: "hover:bg-emerald-50 text-emerald-900 dark:text-emerald-200 dark:hover:bg-emerald-950/40",
        placeholder: "Write clinical handover notes or doctor instructions...",
      };
    case "ADMIN":
      return {
        label: "Admin",
        fullLabel: "Administrative",
        icon: FileText,
        badgeClass:
          "bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300 border-blue-200 dark:border-blue-800",
        borderAccent: "border-l-blue-500",
        cardBg: "bg-blue-50/40 dark:bg-blue-950/20",
        pillActive: "bg-blue-600 text-white shadow-sm",
        pillInactive: "hover:bg-blue-50 text-blue-900 dark:text-blue-200 dark:hover:bg-blue-950/40",
        placeholder: "Write administrative note or file verification...",
      };
    case "FORMS":
      return {
        label: "Forms",
        fullLabel: "Forms & Orders",
        icon: FileText,
        badgeClass:
          "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800",
        borderAccent: "border-l-indigo-500",
        cardBg: "bg-indigo-50/40 dark:bg-indigo-950/20",
        pillActive: "bg-indigo-600 text-white shadow-sm",
        pillInactive: "hover:bg-indigo-50 text-indigo-900 dark:text-indigo-200 dark:hover:bg-indigo-950/40",
        placeholder: "Write forms or orders coordination note...",
      };
    case "CORRECTION":
      return {
        label: "Correction",
        fullLabel: "Post-Completion Correction",
        icon: AlertTriangle,
        badgeClass:
          "bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border-rose-200 dark:border-rose-800",
        borderAccent: "border-l-rose-500",
        cardBg: "bg-rose-50/40 dark:bg-rose-950/20",
        pillActive: "bg-rose-600 text-white shadow-sm",
        pillInactive: "hover:bg-rose-50 text-rose-900 dark:text-rose-200 dark:hover:bg-rose-950/40",
        placeholder: "Describe the correction needed (can be added even after finalisation)...",
      };
    case "PUBLIC":
    default:
      return {
        label: "Notice",
        fullLabel: "General Notice",
        icon: MessageSquare,
        badgeClass:
          "bg-slate-100 text-slate-800 dark:bg-slate-800/80 dark:text-slate-200 border-slate-200 dark:border-slate-700",
        borderAccent: "border-l-slate-400 dark:border-l-slate-500",
        cardBg: "bg-card",
        pillActive: "bg-primary text-primary-foreground shadow-sm",
        pillInactive: "hover:bg-muted text-foreground",
        placeholder: "Write a note visible to all departments on this visit...",
      };
  }
}

function formatRelativeTime(dateStr?: string | null): string {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    const time = d.getTime();
    if (isNaN(time)) return "";
    const diffMs = Date.now() - time;
    if (diffMs < 0) return "Just now";
    const diffSec = Math.floor(diffMs / 1000);
    if (diffSec < 45) return "Just now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export default function VisitNotesFloating({
  notes,
  noteTypes,
  title = "Visit Notes",
  allowedDisplayTypes,
  onAddNote,
  onMarkAsViewed,
  open,
  onOpenChange,
  onAddNoteDialogOpenChange,
  hideToggleButton = false,
  visitId,
  visitDepartmentId,
  visitDepartments,
  referenceOptions,
  variant = "floating",
}: VisitNotesFloatingProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const { doctor } = useAuth();
  const controlled = typeof open === "boolean";
  const isOpen = controlled ? open : internalOpen;

  const setOpenState = useCallback(
    (value: boolean) => {
      if (controlled) {
        onOpenChange?.(value);
      } else {
        setInternalOpen(value);
      }
    },
    [controlled, onOpenChange]
  );
  const [text, setText] = useState("");
  const [selectedType, setSelectedType] = useState(noteTypes[0] || "PUBLIC");
  const [requiresAck, setRequiresAck] = useState(true);
  const [targetWorkerSearch, setTargetWorkerSearch] = useState("");
  const [selectedTargetUsers, setSelectedTargetUsers] = useState<
    Array<{ id: string; name: string; roles: string[]; deptIds: string[] }>
  >([]);
  const [selectedRefKey, setSelectedRefKey] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [markingRead, setMarkingRead] = useState(false);
  const [addNoteOpen, setAddNoteOpen] = useState(false);
  const [recipientOpen, setRecipientOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { workers: searchedWorkers } = useSearchWorkers({
    name: targetWorkerSearch.trim(),
    activeOnly: true,
  });

  const setAddNoteDialogState = (isOpen: boolean) => {
    setAddNoteOpen(isOpen);
    onAddNoteDialogOpenChange?.(isOpen);
  };

  const validDepts = useMemo(
    () => (visitDepartments || []).filter((d) => Boolean(d.id)),
    [visitDepartments]
  );

  const getWorkerAccessibleDepts = useCallback(
    (workerRoles: string[] = [], workerDeptIds: string[] = []) => {
      if (validDepts.length === 0) return [];
      const upperRoles = workerRoles.map((r) => String(r).toUpperCase());
      const isCrossDept = upperRoles.some((r) =>
        ["ADMIN", "MANAGER", "CLINIC_ADMIN", "FINANCE", "CASHIER"].includes(r)
      );
      if (isCrossDept) return validDepts;
      const deptSet = new Set(workerDeptIds.map(String));
      return validDepts.filter(
        (vd) => vd.department?.id && deptSet.has(String(vd.department.id))
      );
    },
    [validDepts]
  );

  const hasBilledActivity = useMemo(
    () =>
      validDepts.some((d) =>
        Boolean(
          d.isBilled ||
            d.billing?.billed ||
            ["BILLED", "PARTIALLY_BILLED", "BILLING"].includes(
              String(d.status || d.billingStatus || d.billing?.billingStatus || "").toUpperCase()
            )
        )
      ),
    [validDepts]
  );

  const hasOtherProcessorsOnVisit = useMemo(() => {
    const myId = doctor?.id ? String(doctor.id) : null;
    for (const d of validDepts) {
      for (const p of d.processors || []) {
        if (p?.id && (!myId || String(p.id) !== myId)) {
          return true;
        }
      }
    }
    return false;
  }, [validDepts, doctor?.id]);

  const canTargetPersonForCategory = useMemo(() => {
    const norm = String(selectedType || "PUBLIC").toUpperCase();
    if (norm === "PUBLIC") return false;
    if (norm === "BILLING") return hasBilledActivity;
    return hasOtherProcessorsOnVisit;
  }, [selectedType, hasBilledActivity, hasOtherProcessorsOnVisit]);

  const eligibleSearchedWorkers = useMemo(() => {
    const norm = String(selectedType || "PUBLIC").toUpperCase();
    const myId = doctor?.id ? String(doctor.id) : null;
    return searchedWorkers
      .filter((w: any) => !myId || String(w.id) !== myId)
      .filter((w: any) => !selectedTargetUsers.some((u) => u.id === String(w.id)))
      .filter((w: any) => {
        const wRoles = (w.roles || []).map((r: string) => String(r).toUpperCase());
        if (norm === "BILLING") {
          return wRoles.some((r: string) =>
            ["FINANCE", "CASHIER", "ADMIN", "MANAGER", "CLINIC_ADMIN"].includes(r)
          );
        }
        if (norm === "ADMIN") {
          return wRoles.some((r: string) =>
            ["ADMIN", "MANAGER", "CLINIC_ADMIN"].includes(r)
          );
        }
        if (norm === "CONSULTATION" || norm === "FORMS" || norm === "CORRECTION") {
          const isClinicalOrNurse = wRoles.some((r: string) =>
            ["CLINICIAN", "DOCTOR", "NURSE"].includes(r)
          );
          if (!isClinicalOrNurse) return false;
        }
        if (validDepts.length === 0) return true;
        const wDeptIds = (w.departments || []).map((d: any) => String(d.id));
        return getWorkerAccessibleDepts(wRoles, wDeptIds).length > 0;
      });
  }, [searchedWorkers, selectedTargetUsers, selectedType, doctor?.id, validDepts.length, getWorkerAccessibleDepts]);

  const personAccessibleDepts = useMemo(() => {
    if (selectedTargetUsers.length === 0) return [];
    const lists = selectedTargetUsers.map((u) =>
      getWorkerAccessibleDepts(u.roles, u.deptIds)
    );
    const first = lists[0] || [];
    const intersection = first.filter((d) =>
      lists.every((l) => l.some((x) => x.id === d.id))
    );
    return intersection.length > 0 ? intersection : first;
  }, [selectedTargetUsers, getWorkerAccessibleDepts]);

  const deptMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const d of validDepts) {
      if (d.id) {
        map[d.id] = d.department?.name || d.name || "Department";
      }
    }
    return map;
  }, [validDepts]);

  const [selectedDeptId, setSelectedDeptId] = useState<string>(
    visitDepartmentId || validDepts[0]?.id || ""
  );

  useEffect(() => {
    if (visitDepartmentId) {
      setSelectedDeptId(visitDepartmentId);
    } else if (validDepts.length > 0) {
      setSelectedDeptId((current) =>
        validDepts.some((dept) => dept.id === current) ? current : validDepts[0].id,
      );
    }
  }, [visitDepartmentId, validDepts]);

  // Liveness & Presence hook
  const { otherViewers, updateActivity } = useVisitLiveness(visitId);

  useEffect(() => {
    if (!noteTypes.includes(selectedType)) {
      setSelectedType(noteTypes[0] || "PUBLIC");
    }
  }, [noteTypes, selectedType]);

  const userRoles = doctor?.roles || [];
  const currentUserId = doctor?.id;
  const isManagerOrAdmin = isAdminOrManager(userRoles);

  const currentDepartment = useMemo(() => {
    if (!selectedDeptId) return null;
    return validDepts.find((d) => d.id === selectedDeptId) || null;
  }, [validDepts, selectedDeptId]);

  const visibleNotes = useMemo(() => {
    const list = (notes || []).filter((note) =>
      canUserViewNote(note, userRoles, currentUserId)
    );
    return filterNotesByDisplayTypes(list, allowedDisplayTypes);
  }, [allowedDisplayTypes, notes, userRoles, currentUserId]);

  const unreadNotesCount = useMemo(
    () =>
      (visibleNotes || []).filter((note) => {
        const noteDept =
          (note as any).visitDepartment ||
          ((note as any).visitDepartmentId
            ? validDepts.find((d) => d.id === (note as any).visitDepartmentId)
            : currentDepartment);
        return isNoteUnreadForUser(note, userRoles, currentUserId, noteDept);
      }).length,
    [visibleNotes, userRoles, currentUserId, validDepts, currentDepartment]
  );

  const hasNotes = visibleNotes.length > 0;

  // 1. Auto-Expand and keep open if Unread Notes Exist until marked as read
  useEffect(() => {
    if (unreadNotesCount > 0) {
      setOpenState(true);
    }
  }, [unreadNotesCount, setOpenState]);

  // 2. Play Sound and Auto-Expand when a Brand New Note Arrives Live
  const prevNotesCountRef = useRef(notes?.length || 0);
  useEffect(() => {
    const currentCount = notes?.length || 0;
    if (currentCount > prevNotesCountRef.current) {
      playNoteNotificationSound();
      if (!isOpen) {
        setOpenState(true);
      }
    }
    prevNotesCountRef.current = currentCount;
  }, [notes?.length, isOpen, setOpenState]);

  // 3. Activity Broadcast: Emit "typing_note:TYPE:DEPT" when typing
  const isTyping = text.trim().length > 0;
  const lastSentActivityRef = useRef<string>("viewing");
  const typingTimerRef = useRef<NodeJS.Timeout | null>(null);

  const broadcastActivity = useCallback(
    (act: string) => {
      if (!updateActivity) return;
      if (lastSentActivityRef.current !== act) {
        lastSentActivityRef.current = act;
        updateActivity(act);
      }
    },
    [updateActivity]
  );

  useEffect(() => {
    if (!updateActivity) return;

    if (isOpen && isTyping) {
      const targetActivity = `typing_note:${selectedType}:${visitDepartmentId || ""}`;
      broadcastActivity(targetActivity);

      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => {
        broadcastActivity("viewing");
      }, 7000);
    } else {
      broadcastActivity("viewing");
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }
    }
  }, [isOpen, isTyping, selectedType, visitDepartmentId, broadcastActivity, updateActivity]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      if (updateActivity && lastSentActivityRef.current !== "viewing") {
        updateActivity("viewing");
      }
    };
  }, [updateActivity]);

  // 4. Targeted Typing Indicators: Only display typing to appropriate audience
  const activeTypingViewers = useMemo(() => {
    if (!otherViewers || otherViewers.length === 0) return [];

    return otherViewers
      .filter((viewer) => {
        if (!viewer.activity?.startsWith("typing_note:")) return false;
        const [, noteType, deptId] = viewer.activity.split(":");
        const typeNorm = (noteType || "PUBLIC").toUpperCase();

        // Department scoping: if scoped to a specific department and not matching, hide (unless admin or public)
        if (deptId && visitDepartmentId && deptId !== visitDepartmentId) {
          if (typeNorm !== "PUBLIC" && !isManagerOrAdmin) {
            return false;
          }
        }

        // Targeted Audience Filter:
        if (isManagerOrAdmin) return true;

        if (allowedDisplayTypes && allowedDisplayTypes.length > 0) {
          const allowedUpper = allowedDisplayTypes.map((t) => t.toUpperCase());
          if (!allowedUpper.includes(typeNorm)) {
            return false;
          }
        }

        if (typeNorm === "BILLING") {
          return (
            hasRole(userRoles, "FINANCE") ||
            hasRole(userRoles, "CASHIER") ||
            hasRole(userRoles, "BILLING") ||
            (allowedDisplayTypes?.includes("BILLING") ?? false)
          );
        }

        if (typeNorm === "CONSULTATION" || typeNorm === "CLINICAL") {
          return (
            hasRole(userRoles, "CLINICIAN") ||
            hasRole(userRoles, "DOCTOR") ||
            hasRole(userRoles, "NURSE") ||
            (allowedDisplayTypes?.includes("CONSULTATION") ?? false)
          );
        }

        if (typeNorm === "ADMIN") {
          return isManagerOrAdmin || (allowedDisplayTypes?.includes("ADMIN") ?? false);
        }

        // PUBLIC notes are visible to everyone viewing
        return true;
      })
      .map((viewer) => {
        const [, noteType] = (viewer.activity || "").split(":");
        return {
          viewer,
          noteType: (noteType || "PUBLIC").toUpperCase(),
        };
      });
  }, [
    otherViewers,
    visitDepartmentId,
    isManagerOrAdmin,
    allowedDisplayTypes,
    userRoles,
  ]);

  const handleAdd = async () => {
    if (!onAddNote) return;
    const trimmed = text.trim();
    if (!trimmed) return;

    setSubmitting(true);
    broadcastActivity("viewing");
    const matchedRef = (referenceOptions || []).find(
      (r) => `${r.type}::${r.id}` === selectedRefKey
    );
    const effectiveDeptId =
      canTargetPersonForCategory &&
      selectedTargetUsers.length > 0 &&
      personAccessibleDepts.length >= 1
        ? personAccessibleDepts.some((d) => d.id === selectedDeptId)
          ? selectedDeptId
          : personAccessibleDepts[0].id
        : selectedDeptId || visitDepartmentId;

    try {
      await onAddNote(selectedType, trimmed, effectiveDeptId, {
        targetUserIds: canTargetPersonForCategory
          ? selectedTargetUsers.map((u) => u.id)
          : [],
        requiresAck,
        ...(matchedRef
          ? {
              referenceType: matchedRef.type,
              referenceId: matchedRef.id,
              referenceLabel: matchedRef.label,
            }
          : {}),
      });
      setText("");
      setSelectedTargetUsers([]);
      setTargetWorkerSearch("");
      setRecipientOpen(false);
      setSelectedRefKey("");
      setRequiresAck(true);
      setAddNoteDialogState(false);
    } catch (error: any) {
      const message = error?.message || "Failed to save note";
      toast.error(message);
      console.error("Failed to add note", error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleClear = () => {
    setText("");
    broadcastActivity("viewing");
    textareaRef.current?.focus();
  };

  const handleMarkAsViewed = async (noteId: string, deptId?: string) => {
    if (!onMarkAsViewed || markingRead) return;
    setMarkingRead(true);
    try {
      await onMarkAsViewed(noteId, deptId || selectedDeptId || visitDepartmentId);
    } catch (error: any) {
      console.error("Failed to mark note as viewed", error);
    } finally {
      setMarkingRead(false);
    }
  };

  const markAllAsRead = async () => {
    if (!onMarkAsViewed || markingRead) return;
    const unread = (visibleNotes || []).filter((note) => {
      const noteDept =
        (note as any).visitDepartment ||
        ((note as any).visitDepartmentId
          ? validDepts.find((d) => d.id === (note as any).visitDepartmentId)
          : currentDepartment);
      return isNoteUnreadForUser(note, userRoles, currentUserId, noteDept) && note?.id;
    });
    if (unread.length === 0) return;

    setMarkingRead(true);
    try {
      await Promise.all(
        unread.map((note) =>
          onMarkAsViewed(
            String(note.id),
            (note as any).visitDepartmentId || selectedDeptId || visitDepartmentId
          )
        )
      );
    } catch (error: any) {
      console.error("Failed to mark notes as viewed", error);
    } finally {
      setMarkingRead(false);
    }
  };

  const applyTemplate = (template: string) => {
    setText((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return template;
      return `${trimmed}\n- ${template}`;
    });
    textareaRef.current?.focus();
  };

  const addBulletPrefix = () => {
    setText((prev) => (prev ? `${prev}\n- ` : "- "));
    textareaRef.current?.focus();
  };

  const addNumberPrefix = () => {
    setText((prev) => {
      if (!prev) return "1. ";
      const lines = prev.split("\n");
      const last = lines[lines.length - 1] || "";
      const match = last.match(/^(\d+)\.\s/);
      const next = match ? Number(match[1]) + 1 : 1;
      return `${prev}\n${next}. `;
    });
    textareaRef.current?.focus();
  };

  const formatLineBlocks = (content: string) => {
    const lines = content.split("\n");
    const blocks: Array<{ type: "ul" | "ol" | "p"; items: string[] }> = [];

    const pushBlock = (type: "ul" | "ol" | "p", value: string) => {
      const last = blocks[blocks.length - 1];
      if (last && last.type === type) {
        last.items.push(value);
        return;
      }
      blocks.push({ type, items: [value] });
    };

    lines.forEach((rawLine) => {
      const line = rawLine.trimEnd();
      if (!line.trim()) return;

      if (line.startsWith("- ")) {
        pushBlock("ul", line.slice(2));
        return;
      }

      const numbered = line.match(/^\d+\.\s+(.*)$/);
      if (numbered) {
        pushBlock("ol", numbered[1]);
        return;
      }

      pushBlock("p", line);
    });

    if (blocks.length === 0) {
      return <p className="text-xs sm:text-sm text-muted-foreground">No content</p>;
    }

    return (
      <div className="space-y-1 mt-1">
        {blocks.map((block, idx) => {
          if (block.type === "ul") {
            return (
              <ul
                key={`ul-${idx}`}
                className="list-disc pl-4 text-xs sm:text-sm text-foreground/90 space-y-0.5"
              >
                {block.items.map((item, itemIdx) => (
                  <li key={`ul-${idx}-${itemIdx}`}>{item}</li>
                ))}
              </ul>
            );
          }

          if (block.type === "ol") {
            return (
              <ol
                key={`ol-${idx}`}
                className="list-decimal pl-4 text-xs sm:text-sm text-foreground/90 space-y-0.5"
              >
                {block.items.map((item, itemIdx) => (
                  <li key={`ol-${idx}-${itemIdx}`}>{item}</li>
                ))}
              </ol>
            );
          }

          return block.items.map((item, itemIdx) => (
            <p
              key={`p-${idx}-${itemIdx}`}
              className="text-xs sm:text-sm text-foreground/90 whitespace-pre-wrap leading-relaxed"
            >
              {item}
            </p>
          ));
        })}
      </div>
    );
  };

  const activeTypeConfig = getNoteTypeConfig(selectedType);
  const currentTemplates = QUICK_TEMPLATES[selectedType.toUpperCase()] || QUICK_TEMPLATES.PUBLIC;
  const hasDraft = text.trim().length > 0;

  return (
    <>
      {/* Floating Toggle Button */}
      {!hideToggleButton && (
        <div className="fixed right-6 top-1/2 -translate-y-1/2 z-40">
          <Button
            type="button"
            size="icon"
            className="relative rounded-full h-12 w-12 border-2 border-border/80 bg-card text-foreground hover:bg-accent shadow-xl transition-all duration-200 hover:scale-105"
            onClick={() => setOpenState(!isOpen)}
            aria-label="Toggle notes"
            title="Visit Notes"
          >
            <StickyNote className="h-5 w-5 text-primary" />
            {!isOpen && unreadNotesCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold leading-5 text-center shadow-lg ring-2 ring-background animate-bounce">
                {unreadNotesCount}
              </span>
            )}
          </Button>
        </div>
      )}

      {/* Notes Panel — Dropdown mode when variant="dropdown", or Floating panel / Bottom sheet */}
      {isOpen && (
        <>
          {variant !== "dropdown" && (
            <div
              className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[1px] sm:hidden"
              onClick={() => setOpenState(false)}
              aria-hidden="true"
            />
          )}
          <div
            role="region"
            aria-label={title}
            className={
              variant === "dropdown"
                ? "w-full max-h-[75vh] flex flex-col bg-background/95 backdrop-blur-md overflow-hidden"
                : "fixed z-50 inset-x-0 bottom-0 top-auto translate-y-0 w-full max-w-none max-h-[78dvh] rounded-t-2xl rounded-b-none border-t border-border/80 sm:inset-x-auto sm:bottom-14 sm:right-12 lg:right-14 sm:w-[350px] xl:w-[380px] sm:max-h-[min(72dvh,520px)] sm:rounded-2xl sm:border flex flex-col bg-background/95 backdrop-blur-md shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-4 sm:zoom-in-95 duration-150"
            }
          >
            {/* Mobile drag handle indicator */}
            {variant !== "dropdown" && (
              <div className="flex justify-center pt-2 pb-0.5 sm:hidden">
                <div className="h-1 w-9 rounded-full bg-muted-foreground/30" />
              </div>
            )}

            {/* When there are existing notes */}
            {hasNotes ? (
              <>
                <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/70 bg-muted/40 shrink-0">
                  <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    {unreadNotesCount > 0
                      ? `${unreadNotesCount} unread note${unreadNotesCount > 1 ? "s" : ""}`
                      : `${visibleNotes.length} note${visibleNotes.length === 1 ? "" : "s"}`}
                  </span>
                  <div className="flex items-center gap-1">
                    {unreadNotesCount > 0 && onMarkAsViewed && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-5 px-2 text-[10px] rounded-full border-border/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:text-emerald-700 dark:hover:text-emerald-300 font-semibold"
                        onClick={markAllAsRead}
                        disabled={markingRead}
                        title="Mark all notes as read"
                      >
                        <CheckCheck className="h-3 w-3 mr-1 text-emerald-600" />
                        Mark read ({unreadNotesCount})
                      </Button>
                    )}
                    {onAddNote && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 rounded-full text-muted-foreground hover:text-foreground"
                        onClick={() => {
                          setOpenState(true);
                          setAddNoteDialogState(true);
                        }}
                        aria-label="Add note"
                        title="Add note"
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    )}
                    {variant !== "dropdown" && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 rounded-full text-muted-foreground hover:text-foreground"
                        onClick={() => setOpenState(false)}
                        aria-label="Close notes"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                {/* Notes Feed */}
                <div className="flex-1 overflow-y-auto overscroll-contain p-2.5 space-y-2 max-h-[220px] bg-muted/15">
                  {visibleNotes.map((note, idx) => {
                const config = getNoteTypeConfig(note.noteType);
                const NoteIcon = config.icon;
                const noteDept =
                  (note as any).visitDepartment ||
                  ((note as any).visitDepartmentId
                    ? validDepts.find((d) => d.id === (note as any).visitDepartmentId)
                    : currentDepartment);
                const isUnread = isNoteUnreadForUser(note, userRoles, currentUserId, noteDept);
                const noteTime = formatRelativeTime(note.createdAt);
                const noteDeptName =
                  note.visitDepartment?.department?.name ||
                  (note.visitDepartmentId ? deptMap[note.visitDepartmentId] : null);

                const createdBy = note.createdBy;
                const isCurrentUser = Boolean(doctor && createdBy?.id === doctor.id);
                const authorRole = createdBy?.role || (createdBy?.roles ? createdBy.roles[0] : "");
                const authorName = isCurrentUser
                  ? "You"
                  : [createdBy?.firstName?.trim(), createdBy?.lastName?.trim()]
                      .filter(Boolean)
                      .join(" ") || "Staff";

                return (
                  <div
                    key={`${note.id || note.noteType || "note"}-${idx}`}
                    className={`rounded-xl border p-2.5 transition-all duration-150 ${
                      isUnread
                        ? `${config.borderAccent} border-l-4 border-emerald-500/40 bg-card shadow-sm ring-1 ring-emerald-500/20`
                        : "border-border/60 bg-card/70 hover:bg-card"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 pb-1 border-b border-border/40">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {/* Note Purpose Badge */}
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-xs font-semibold tracking-wide ${config.badgeClass}`}
                        >
                          <NoteIcon className="h-3 w-3" />
                          {config.label}
                        </span>

                        {/* Department Badge */}
                        {noteDeptName && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-muted text-xs font-medium text-muted-foreground border border-border/50">
                            {noteDeptName}
                          </span>
                        )}

                        {/* Author */}
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground/80">
                          <User className="h-2.5 w-2.5 text-muted-foreground" />
                          {authorName}
                          {authorRole && !isCurrentUser && (
                            <span className="text-xs text-muted-foreground font-normal">
                              ({authorRole})
                            </span>
                          )}
                        </span>

                        {/* Optional FYI badge when note does not block */}
                        {note.requiresAck === false && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-muted/80 text-[10px] font-medium text-muted-foreground border border-border/50">
                            FYI
                          </span>
                        )}

                        {/* Targeted Staff Badge */}
                        {note.targetUsers && note.targetUsers.length > 0 && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/20 text-[10px] font-medium">
                            <UserCheck className="h-2.5 w-2.5" />
                            To:{" "}
                            {note.targetUsers
                              .map((u) => [u.firstName, u.lastName].filter(Boolean).join(" ") || "Staff")
                              .join(", ")}
                          </span>
                        )}

                        {/* Structured Reference Chip */}
                        {note.referenceLabel && (
                          <button
                            type="button"
                            onClick={() => {
                              window.dispatchEvent(
                                new CustomEvent("focus-note-reference", {
                                  detail: {
                                    visitId,
                                    referenceType: note.referenceType,
                                    referenceId: note.referenceId,
                                    referenceLabel: note.referenceLabel,
                                  },
                                })
                              );
                              if (
                                note.referenceType === "LAB_ORDER" ||
                                note.referenceType === "LAB_EXAM"
                              ) {
                                window.dispatchEvent(
                                  new CustomEvent("focus-lab-orders-section", {
                                    detail: { visitId },
                                  })
                                );
                              }
                            }}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20 text-[10px] font-medium hover:bg-cyan-500/20 transition-colors cursor-pointer"
                            title={`Ref: ${note.referenceLabel}`}
                          >
                            <Link2 className="h-2.5 w-2.5" />
                            {note.referenceLabel}
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {noteTime && (
                          <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground whitespace-nowrap">
                            <Clock className="h-2.5 w-2.5" />
                            {noteTime}
                          </span>
                        )}

                        {/* Mark As Read / Read Status */}
                        {isUnread ? (
                          onMarkAsViewed && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-5 px-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 rounded-md"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (note.id) handleMarkAsViewed(note.id);
                              }}
                              disabled={markingRead}
                              title="Mark as read"
                            >
                              <Check className="h-3 w-3 mr-0.5" />
                              Mark read
                            </Button>
                          )
                        ) : (
                          <span
                            className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground/70"
                            title="Read"
                          >
                            <CheckCheck className="h-3 w-3 text-emerald-600/70" />
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Note Content */}
                    {formatLineBlocks(note.content || "")}
                  </div>
                );
              })}
            </div>

            {/* Targeted Typing Indicator */}
            {activeTypingViewers.length > 0 && (
              <div className="px-2.5 py-1.5 bg-muted/15 border-t border-border/50">
                <div className="flex items-center justify-between gap-2 rounded-xl bg-primary/10 border border-primary/20 px-3 py-1 text-xs text-primary animate-in fade-in slide-in-from-bottom-1 duration-200">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Pencil className="h-3.5 w-3.5 animate-pulse text-primary shrink-0" />
                    <p className="truncate text-[11px]">
                      <span className="font-semibold">
                        {activeTypingViewers.map((v) => v.viewer.name).join(", ")}
                      </span>{" "}
                      <span className="text-muted-foreground">
                        {activeTypingViewers.length === 1
                          ? `is typing a ${activeTypingViewers[0].noteType.toLowerCase()} note...`
                          : "are typing notes..."}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary animate-bounce [animation-delay:-0.3s]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-primary animate-bounce [animation-delay:-0.15s]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-primary animate-bounce" />
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          /* If no notes yet: in floating mode show close button */
          variant !== "dropdown" && (
            <div className="flex justify-end p-1.5 shrink-0">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6 rounded-full text-muted-foreground hover:text-foreground"
                onClick={() => setOpenState(false)}
                aria-label="Close notes"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          )
        )}

        {/* Composer Section */}
        {onAddNote && !hasNotes && (
          <div
            className={cn(
              "bg-card space-y-2",
              hasNotes && "border-t border-border/70",
              variant === "dropdown" ? "p-2.5" : "p-3"
            )}
          >
              {/* Minimal Unified Composer */}
              <div className="relative rounded-xl border border-border/70 bg-muted/25 focus-within:border-primary/40 focus-within:bg-background transition-colors">
                <Textarea
                  ref={textareaRef}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      e.preventDefault();
                      if (!submitting && hasDraft) {
                        void handleAdd();
                      }
                      return;
                    }

                    if (e.key !== "Enter" || e.shiftKey) return;

                    const textarea = e.currentTarget;
                    const cursorPos = textarea.selectionStart;
                    const textBeforeCursor = text.slice(0, cursorPos);
                    const lines = textBeforeCursor.split("\n");
                    const currentLine = lines[lines.length - 1] || "";

                    const bulletMatch = currentLine.match(/^(\s*)-\s/);
                    if (bulletMatch) {
                      e.preventDefault();
                      const indent = bulletMatch[1];
                      const textAfterCursor = text.slice(cursorPos);
                      const updated = `${textBeforeCursor}\n${indent}- ${textAfterCursor}`;
                      setText(updated);
                      setTimeout(() => {
                        textarea.selectionStart = textarea.selectionEnd =
                          cursorPos + indent.length + 3;
                      }, 0);
                      return;
                    }

                    const numberedMatch = currentLine.match(/^(\s*)(\d+)\.\s/);
                    if (numberedMatch) {
                      e.preventDefault();
                      const indent = numberedMatch[1];
                      const nextNum = Number(numberedMatch[2]) + 1;
                      const textAfterCursor = text.slice(cursorPos);
                      const updated = `${textBeforeCursor}\n${indent}${nextNum}. ${textAfterCursor}`;
                      setText(updated);
                      setTimeout(() => {
                        textarea.selectionStart = textarea.selectionEnd =
                          cursorPos + indent.length + String(nextNum).length + 3;
                      }, 0);
                    }
                  }}
                  rows={2}
                  placeholder={
                    canTargetPersonForCategory && selectedTargetUsers.length > 0
                      ? `Note to ${selectedTargetUsers.map((u) => u.name).join(", ")}...`
                      : activeTypeConfig.placeholder
                  }
                  className="border-0 bg-transparent shadow-none focus-visible:ring-0 text-xs resize-none min-h-12 px-3 pt-2.5 pb-1"
                />

                {/* Single compact bottom bar: Category first, optional @Person when eligible */}
                <div className="flex items-center justify-between gap-2 px-2.5 pb-2 pt-1">
                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                    <select
                      value={selectedType}
                      onChange={(e) => {
                        setSelectedType(e.target.value);
                        setSelectedTargetUsers([]);
                        setTargetWorkerSearch("");
                        setRecipientOpen(false);
                      }}
                      className="h-6 px-2.5 rounded-full text-[11px] font-medium bg-background border border-border/70 text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                      title="Note category"
                    >
                      {noteTypes.map((type) => (
                        <option key={type} value={type}>
                          {getNoteTypeConfig(type).label}
                        </option>
                      ))}
                    </select>

                    {canTargetPersonForCategory && (
                      <button
                        type="button"
                        onClick={() => setRecipientOpen((o) => !o)}
                        className={cn(
                          "inline-flex items-center gap-1 h-6 px-2 rounded-full text-[11px] font-medium border transition-colors cursor-pointer max-w-[170px] truncate",
                          selectedTargetUsers.length > 0
                            ? "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/30"
                            : "bg-background text-muted-foreground border-border/70 hover:text-foreground"
                        )}
                        title="Optionally target a specific person"
                      >
                        <UserCheck className="h-3 w-3 shrink-0" />
                        <span className="truncate">
                          {selectedTargetUsers.length > 0
                            ? selectedTargetUsers.map((u) => u.name.split(" ")[0]).join(", ")
                            : "@ Person"}
                        </span>
                      </button>
                    )}

                    {referenceOptions && referenceOptions.length > 0 && (
                      <select
                        value={selectedRefKey}
                        onChange={(e) => setSelectedRefKey(e.target.value)}
                        className="h-6 px-2 rounded-full text-[11px] bg-background border border-border/70 text-muted-foreground focus:outline-none max-w-[130px] truncate cursor-pointer"
                        title="Link to item or section"
                      >
                        <option value="">Link…</option>
                        {referenceOptions.map((ref) => (
                          <option key={`${ref.type}::${ref.id}`} value={`${ref.type}::${ref.id}`}>
                            {ref.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="hidden sm:inline text-[10px] text-muted-foreground/60">
                      ⌘↵
                    </span>
                    <TooltipProvider delayDuration={2000}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            size="icon"
                            className="h-7 w-7 rounded-full shrink-0 cursor-pointer disabled:cursor-not-allowed shadow-xs"
                            disabled={submitting || !hasDraft}
                            onClick={() => void handleAdd()}
                            aria-label="Send note"
                          >
                            <Send className="h-3.5 w-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent side="left" className="text-[11px]">
                          Send note (⌘↵)
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                </div>

                {/* Optional Person Search Popover */}
                {canTargetPersonForCategory && recipientOpen && (
                  <div className="border-t border-border/60 bg-popover/95 p-2 space-y-1.5 rounded-b-xl">
                    {selectedTargetUsers.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {selectedTargetUsers.map((u) => (
                          <span
                            key={u.id}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/20 text-[10px]"
                          >
                            {u.name}
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedTargetUsers((prev) =>
                                  prev.filter((x) => x.id !== u.id)
                                )
                              }
                              className="hover:text-destructive"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <input
                      type="text"
                      value={targetWorkerSearch}
                      onChange={(e) => setTargetWorkerSearch(e.target.value)}
                      placeholder={
                        String(selectedType).toUpperCase() === "BILLING"
                          ? "Search billing / finance staff (optional)..."
                          : "Search clinician or nurse (optional)..."
                      }
                      className="w-full h-7 text-[11px] px-2.5 rounded-lg bg-muted/40 border border-border/60 focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                    {targetWorkerSearch.trim().length >= 2 && (
                      <div className="max-h-28 overflow-y-auto rounded-lg border border-border bg-background divide-y divide-border/40">
                        {eligibleSearchedWorkers.length === 0 ? (
                          <div className="px-2.5 py-1.5 text-[11px] text-muted-foreground">
                            No matching staff found.
                          </div>
                        ) : (
                          eligibleSearchedWorkers.slice(0, 6).map((w: any) => {
                            const fullName =
                              [w.firstName, w.lastName].filter(Boolean).join(" ") || "Staff";
                            const wRoles = (w.roles || []) as string[];
                            const wDeptIds = (w.departments || []).map((d: any) => String(d.id));
                            const accessible = getWorkerAccessibleDepts(wRoles, wDeptIds);
                            return (
                              <button
                                key={w.id}
                                type="button"
                                onClick={() => {
                                  setSelectedTargetUsers((prev) => [
                                    ...prev,
                                    {
                                      id: String(w.id),
                                      name: fullName,
                                      roles: wRoles,
                                      deptIds: wDeptIds,
                                    },
                                  ]);
                                  setTargetWorkerSearch("");
                                  if (accessible.length >= 1) {
                                    setSelectedDeptId(accessible[0].id);
                                  }
                                  if (accessible.length <= 1) {
                                    setRecipientOpen(false);
                                  }
                                }}
                                className="w-full text-left px-2.5 py-1.5 text-[11px] hover:bg-muted flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <span className="font-medium">{fullName}</span>
                                <span className="text-[10px] text-muted-foreground truncate">
                                  {wRoles[0] || "Staff"}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                    {selectedTargetUsers.length > 0 && personAccessibleDepts.length > 1 && (
                      <div className="flex items-center gap-1.5 pt-1 text-[11px]">
                        <span className="text-[10px] text-muted-foreground">Dept:</span>
                        <select
                          value={
                            personAccessibleDepts.some((d) => d.id === selectedDeptId)
                              ? selectedDeptId
                              : personAccessibleDepts[0].id
                          }
                          onChange={(e) => {
                            setSelectedDeptId(e.target.value);
                            setRecipientOpen(false);
                          }}
                          className="h-6 text-[11px] px-2 rounded-md bg-muted/60 border border-border/60"
                        >
                          {personAccessibleDepts.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.department?.name || d.name || "Department"}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
          </div>
          {onAddNote && (
            <Dialog open={addNoteOpen} onOpenChange={setAddNoteDialogState}>
              <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle>Add a visit note</DialogTitle>
                  <DialogDescription>
                    Add a note for the selected department.
                  </DialogDescription>
                </DialogHeader>

                {noteTypes.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    {noteTypes.map((type) => {
                      const config = getNoteTypeConfig(type);
                      const TypeIcon = config.icon;
                      return (
                        <Button
                          key={type}
                          type="button"
                          size="sm"
                          variant={selectedType === type ? "default" : "outline"}
                          className="rounded-full"
                          onClick={() => setSelectedType(type)}
                        >
                          <TypeIcon className="mr-1.5 h-3.5 w-3.5" />
                          {config.label}
                        </Button>
                      );
                    })}
                  </div>
                )}

                {validDepts.length > 1 && (
                  <Select
                    value={selectedDeptId || ""}
                    onValueChange={setSelectedDeptId}
                  >
                    <SelectTrigger aria-label="Department for note">
                      <SelectValue placeholder="Select department" />
                    </SelectTrigger>
                    <SelectContent>
                      {validDepts.map((dept) => (
                        <SelectItem key={dept.id} value={dept.id}>
                          {dept.department?.name || dept.name || "Department"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                <Textarea
                  ref={textareaRef}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  onKeyDown={(event) => {
                    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                      event.preventDefault();
                      void handleAdd();
                    }
                  }}
                  rows={5}
                  autoFocus
                  placeholder="Write a note..."
                  className="resize-y"
                />

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setAddNoteDialogState(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void handleAdd()}
                    disabled={!hasDraft || submitting}
                  >
                    <Send className="mr-2 h-4 w-4" />
                    {submitting ? "Adding..." : "Add note"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </>
      )}
    </>
  );
}
