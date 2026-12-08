import { describe, expect, it } from "vitest"
import type { Visit } from "./api-types"
import {
  isLabCompleted,
  isLabInCare,
  isLabNeedsMe,
  isLabOnHold,
  type MedlabRequestSummaryItem,
} from "./lab-queue-utils"

const visitWithoutLabDept = {
  id: "01a23c84-5e7e-79fb-8b4b-b3a12acc3d0b",
  status: "IN_PROGRESS",
  isDischarged: false,
  departments: [
    {
      id: "dept-consult",
      status: "ACTIVE",
      department: { id: "d1", name: "Internal Medicine", kind: "CONSULTATION" },
      products: [],
    },
  ],
} as unknown as Visit

describe("lab-queue-utils", () => {
  it("places newly ordered MedLab requests in Needs Care even without a Lab VisitDepartment", () => {
    const items: MedlabRequestSummaryItem[] = [
      { name: "CBC", billingRequired: false, billed: false, status: "ORDERED" },
    ]
    expect(isLabNeedsMe(visitWithoutLabDept, items)).toBe(true)
    expect(isLabInCare(visitWithoutLabDept, items)).toBe(false)
    expect(isLabOnHold(visitWithoutLabDept, items)).toBe(false)
    expect(isLabCompleted(visitWithoutLabDept, items)).toBe(false)
  })

  it("places half-completed (1 RELEASED, 2 IN_PROGRESS) orders in In Care", () => {
    const items: MedlabRequestSummaryItem[] = [
      { name: "Lipid Profile", billingRequired: false, billed: false, status: "RELEASED" },
      { name: "CBC", billingRequired: false, billed: false, status: "IN_PROGRESS" },
      { name: "Malaria", billingRequired: false, billed: false, status: "IN_PROGRESS" },
    ]
    expect(isLabNeedsMe(visitWithoutLabDept, items)).toBe(false)
    expect(isLabInCare(visitWithoutLabDept, items)).toBe(true)
    expect(isLabOnHold(visitWithoutLabDept, items)).toBe(false)
    expect(isLabCompleted(visitWithoutLabDept, items)).toBe(false)
  })

  it("places unbilled required exams in On Hold", () => {
    const items: MedlabRequestSummaryItem[] = [
      { name: "Lipid Profile", billingRequired: true, billed: false, status: "ORDERED" },
    ]
    expect(isLabOnHold(visitWithoutLabDept, items)).toBe(true)
    expect(isLabNeedsMe(visitWithoutLabDept, items)).toBe(false)
    expect(isLabInCare(visitWithoutLabDept, items)).toBe(false)
    expect(isLabCompleted(visitWithoutLabDept, items)).toBe(false)
  })

  it("places fully released orders in Completed even if visit is not discharged", () => {
    const items: MedlabRequestSummaryItem[] = [
      { name: "Lipid Profile", billingRequired: false, billed: false, status: "RELEASED" },
      { name: "CBC", billingRequired: false, billed: false, status: "RELEASED" },
    ]
    expect(isLabCompleted(visitWithoutLabDept, items)).toBe(true)
    expect(isLabNeedsMe(visitWithoutLabDept, items)).toBe(false)
    expect(isLabInCare(visitWithoutLabDept, items)).toBe(false)
    expect(isLabOnHold(visitWithoutLabDept, items)).toBe(false)
  })
})
