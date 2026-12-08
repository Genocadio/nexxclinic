import { useEffect } from "react";
import { useMutation, useQuery } from "@apollo/client";
import { VISIT_DEPARTMENT_NOTES_QUERY } from "../queries";
import {
  ADD_VISIT_DEPARTMENT_NOTE_MUTATION,
  MARK_VISIT_DEPARTMENT_NOTE_VIEWED_MUTATION,
  MARK_VISIT_DEPARTMENT_NOTES_VIEWED_MUTATION,
} from "../mutations";
import type { ApiResponse } from "../types";
import type { ClinicSseEvent } from "../use-clinic-sse";

export function useVisitDepartmentNotes(
  visitId: string | null,
  visitDepartmentId: string | null,
) {
  const { data, loading, error, refetch } = useQuery(
    VISIT_DEPARTMENT_NOTES_QUERY,
    {
      variables: { visitId, visitDepartmentId },
      // A null visitDepartmentId fetches all of the visit's notes so the
      // billing page can enforce the backend's whole-visit unread-notes gate.
      skip: !visitId,
      fetchPolicy: "cache-and-network",
    },
  );

  useEffect(() => {
    if (!visitId || typeof window === "undefined") return;

    const handleSse = (e: Event) => {
      const customEvent = e as CustomEvent<ClinicSseEvent>;
      const detail = customEvent?.detail;
      if (!detail) return;

      if (detail.type === "VISIT_NOTE_ADDED" && detail.visitId === visitId) {
        if (
          !visitDepartmentId ||
          !detail.departmentId ||
          String(detail.departmentId) === String(visitDepartmentId)
        ) {
          void refetch();
        }
      }
    };

    window.addEventListener("clinic-sse-event", handleSse);
    return () => {
      window.removeEventListener("clinic-sse-event", handleSse);
    };
  }, [visitId, visitDepartmentId, refetch]);

  const notes = data?.visitDepartmentNotes?.data || [];
  const errorMessage = error?.message || null;

  return {
    notes,
    loading,
    error: errorMessage,
    refetch,
  };
}

export interface AddVisitDepartmentNoteOptions {
  targetUserIds?: string[];
  requiresAck?: boolean;
  referenceType?: string;
  referenceId?: string;
  referenceLabel?: string;
}

export function useAddVisitDepartmentNote() {
  const [mutation, { loading, error }] = useMutation(
    ADD_VISIT_DEPARTMENT_NOTE_MUTATION,
  );

  const addVisitDepartmentNote = async (
    visitDepartmentId: string,
    content: string,
    noteType: string,
    targetUserIdsOrOptions: string[] | AddVisitDepartmentNoteOptions = [],
  ): Promise<ApiResponse<any>> => {
    const opts: AddVisitDepartmentNoteOptions = Array.isArray(targetUserIdsOrOptions)
      ? { targetUserIds: targetUserIdsOrOptions }
      : targetUserIdsOrOptions || {};
    try {
      const result = await mutation({
        variables: {
          input: {
            visitDepartmentId,
            content,
            noteType,
            targetUserId: opts.targetUserIds || [],
            ...(typeof opts.requiresAck === "boolean" ? { requiresAck: opts.requiresAck } : {}),
            ...(opts.referenceType ? { referenceType: opts.referenceType } : {}),
            ...(opts.referenceId ? { referenceId: opts.referenceId } : {}),
            ...(opts.referenceLabel ? { referenceLabel: opts.referenceLabel } : {}),
          },
        },
      });
      return result.data?.addVisitDepartmentNote;
    } catch (err) {
      console.error("Add visit department note error:", err);
      throw err;
    }
  };

  return { addVisitDepartmentNote, loading, error };
}

export function useMarkVisitDepartmentNoteViewed() {
  const [mutation, { loading, error }] = useMutation(
    MARK_VISIT_DEPARTMENT_NOTE_VIEWED_MUTATION,
  );

  const markNoteViewed = async (noteId: string): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({ variables: { noteId } });
      return result.data?.markVisitDepartmentNoteViewed;
    } catch (err) {
      console.error("Mark note viewed error:", err);
      throw err;
    }
  };

  return { markNoteViewed, loading, error };
}

export function useMarkVisitDepartmentNotesViewed() {
  const [mutation, { loading, error }] = useMutation(
    MARK_VISIT_DEPARTMENT_NOTES_VIEWED_MUTATION,
  );

  const markNotesViewed = async (
    visitDepartmentId: string,
  ): Promise<ApiResponse<any>> => {
    try {
      const result = await mutation({ variables: { visitDepartmentId } });
      return result.data?.markVisitDepartmentNotesViewed;
    } catch (err) {
      console.error("Mark notes viewed error:", err);
      throw err;
    }
  };

  return { markNotesViewed, loading, error };
}
