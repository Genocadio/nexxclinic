"use client";

import { useState } from "react";
import { ArrowRight, ChevronDown, ChevronRight, History } from "lucide-react";
import { useVisitTransitions } from "@/hooks/visits/queries";

interface VisitFlowHistoryProps {
  visitId: string;
}

function formatActionLabel(actionType: string): string {
  switch (actionType) {
    case "ADDED":
      return "Assigned";
    case "START_CONSULTATION":
      return "Started";
    case "REQUESTED_CHILD":
      return "Requested";
    case "SEND_TO_BILLING":
      return "Sent to Billing";
    case "SEND_TO_NEXT":
      return "Routed";
    case "SEND_BACK":
      return "Returned";
    case "DISCHARGE":
      return "Discharged";
    case "BILLING_COMPLETED_ROUTED":
      return "Billed & Routed";
    default:
      return actionType.replace(/_/g, " ").toLowerCase();
  }
}

export function VisitFlowHistory({ visitId }: VisitFlowHistoryProps) {
  const [expanded, setExpanded] = useState(false);
  const { transitions, loading } = useVisitTransitions(visitId, {
    skip: !expanded,
  });

  return (
    <div className="pt-1.5 border-t border-border/40">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setExpanded((v) => !v);
        }}
        className="w-full flex items-center justify-between text-[11px] font-medium text-muted-foreground hover:text-foreground py-1 cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5">
          <History className="w-3 h-3" />
          Flow history
        </span>
        {expanded ? (
          <ChevronDown className="w-3 h-3" />
        ) : (
          <ChevronRight className="w-3 h-3" />
        )}
      </button>

      {expanded && (
        <div className="mt-1 space-y-1 max-h-40 overflow-y-auto pr-1">
          {loading ? (
            <p className="text-[11px] text-muted-foreground py-1">
              Loading flow trail...
            </p>
          ) : transitions.length === 0 ? (
            <p className="text-[11px] text-muted-foreground py-1">
              No routing transitions recorded yet.
            </p>
          ) : (
            transitions.map((t) => (
              <div
                key={t.id}
                className="text-[11px] rounded-md bg-muted/40 px-2 py-1 border border-border/30"
              >
                <div className="flex items-center justify-between gap-1 font-medium text-foreground">
                  <span className="truncate flex items-center gap-1">
                    {t.previousDepartmentName ? (
                      <>
                        <span>{t.previousDepartmentName}</span>
                        <ArrowRight className="w-2.5 h-2.5 text-muted-foreground shrink-0" />
                      </>
                    ) : null}
                    <span>{t.targetDepartmentName || t.departmentName || "Visit"}</span>
                  </span>
                  <span className="text-[10px] text-muted-foreground shrink-0 capitalize">
                    {formatActionLabel(t.actionType)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] text-muted-foreground mt-0.5">
                  <span>
                    {t.fromStatus} → {t.toStatus}
                  </span>
                  <span>
                    {new Date(t.occurredAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
