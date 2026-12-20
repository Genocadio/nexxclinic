import { gql } from "@apollo/client";

export const CREATE_VISIT_MUTATION = gql`
  mutation CreateVisit($input: CreateVisitInput!) {
    createVisit(input: $input) {
      status
      message

      data {
        id
        visitDate
        status
        patient {
          id
          firstName
          lastName
        }
        linkedInsurances {
          id
          insuranceProvider {
            id
            insuranceName
            acronym
            coverages {
              id
              insuranceProviderId
              insuranceProviderName
              departmentId
              departmentName
              encounterType
              patientSharePercentage
              createdAt
              updatedAt
            }
          }
        }
        departments {
          id
          department {
            id
            name
          }
        }
      }
    }
  }
`;

export const ADD_VISIT_NOTE_MUTATION = gql`
  mutation AddVisitNote($visitId: ID!, $note: String!) {
    addVisitNote(visitId: $visitId, note: $note) {
      status
      message

      data {
        id
        note
        createdBy {
          id
          firstName
          lastName
          email
        }
        createdAt
      }
    }
  }
`;

export const ADD_VISIT_VITAL_SIGNS_MUTATION = gql`
  mutation AddVisitVitalSigns($input: AddVisitVitalSignsInput!) {
    addVisitVitalSigns(input: $input) {
      status
      message

      data {
        id
        visitDate
        status
        patient {
          id
          firstName
          lastName
        }
        vitalSigns {
          id
          createdAt
          addedBy {
            id
            firstName
            lastName
          }
          measurements {
            id
            measurementName
            value
            unit
            createdAt
          }
        }
      }
    }
  }
`;

export const UPDATE_VISIT_VITAL_SIGNS_MUTATION = gql`
  mutation UpdateVisitVitalSigns($input: UpdateVisitVitalSignsInput!) {
    updateVisitVitalSigns(input: $input) {
      status
      message

      data {
        id
        visitDate
        status
        patient {
          id
          firstName
          lastName
        }
        vitalSigns {
          id
          createdAt
          addedBy {
            id
            firstName
            lastName
          }
          measurements {
            id
            measurementName
            value
            unit
            createdAt
          }
        }
      }
    }
  }
`;

export const ADD_DEPARTMENT_NOTE_MUTATION = gql`
  mutation AddDepartmentNote(
    $visitId: ID!
    $departmentId: ID!
    $note: String!
  ) {
    addDepartmentNote(
      visitId: $visitId
      departmentId: $departmentId
      note: $note
    ) {
      status
      message

      data {
        id
        note
        createdBy {
          id
          firstName
          lastName
          email
        }
        createdAt
      }
    }
  }
`;

export const ADD_CHILD_VISIT_DEPARTMENT_MUTATION = gql`
  mutation AddChildVisitDepartment($input: AddChildVisitDepartmentInput!) {
    addChildVisitDepartment(input: $input) {
      status
      message
      data {
        id
        status
        startedAt
        completedAt
        department {
          id
          name
        }
        products {
          id
          product {
            id
            name
            code
            type
          }
          quantity
          status
        }
        createdAt
        updatedAt
      }
    }
  }
`;

export const ADD_DIAGNOSIS_MUTATION = gql`
  mutation AddDiagnosis($input: AddDiagnosisInput!) {
    addDiagnosis(input: $input) {
      status
      message
      data {
        id
        status
        startedAt
        completedAt
        updatedAt
        department {
          id
          name
        }
        diagnostics {
          id
          diagnosisName
          icd11Code
          type
          notes
          createdAt
        }
      }
    }
  }
`;

export const REMOVE_DIAGNOSIS_MUTATION = gql`
  mutation RemoveDiagnosis($diagnosisId: ID!) {
    removeDiagnosis(diagnosisId: $diagnosisId) {
      status
      message
    }
  }
`;

export const UPDATE_DIAGNOSIS_NOTES_MUTATION = gql`
  mutation UpdateDiagnosisNotes($diagnosisId: ID!, $notes: String!) {
    updateDiagnosisNotes(diagnosisId: $diagnosisId, notes: $notes) {
      status
      message
    }
  }
`;

export const ADD_SYMPTOM_MUTATION = gql`
  mutation AddSymptom($input: AddSymptomInput!) {
    addSymptom(input: $input) {
      status
      message
      data {
        id
        symptoms {
          id
          symptomName
          sonomedId
          notes
          createdAt
        }
      }
    }
  }
`;

export const REMOVE_SYMPTOM_MUTATION = gql`
  mutation RemoveSymptom($symptomId: ID!) {
    removeSymptom(symptomId: $symptomId) { status message }
  }
`;

export const UPDATE_SYMPTOM_NOTES_MUTATION = gql`
  mutation UpdateSymptomNotes($symptomId: ID!, $notes: String!) {
    updateSymptomNotes(symptomId: $symptomId, notes: $notes) { status message }
  }
`;

export const ADD_MEDICATION_MUTATION = gql`
  mutation AddMedication($input: AddMedicationInput!) {
    addMedication(input: $input) {
      status
      message
      data {
        id
        status
        startedAt
        completedAt
        updatedAt
        department {
          id
          name
        }
        medications {
          id
          medicationName
          instructions
          createdAt
        }
      }
    }
  }
`;

export const UPDATE_MEDICATION_MUTATION = gql`
  mutation UpdateMedication($medicationId: ID!, $medicationName: String!, $instructions: String!) {
    updateMedication(medicationId: $medicationId, medicationName: $medicationName, instructions: $instructions) {
      status
      message
    }
  }
`;

export const REMOVE_MEDICATION_MUTATION = gql`
  mutation RemoveMedication($medicationId: ID!) {
    removeMedication(medicationId: $medicationId) {
      status
      message
    }
  }
`;

export const UPSERT_CONSULTATION_ANSWERS_MUTATION = gql`
  mutation UpsertConsultationAnswers($input: ConsultationAnswersInput!) {
    upsertConsultationAnswers(input: $input) {
      status
      message
      data {
        id
        consultationId
        visitId
        patientId
        departmentId
        status
        answers
        submittedAt
        updatedAt
        dedicatedForm {
          id
          version
        }
      }
    }
  }
`;

export const GENERATE_CONSULTATION_PDF_MUTATION = gql`
  mutation GenerateConsultationPdf($consultationId: ID!, $departmentId: ID!) {
    generateConsultationPdf(
      consultationId: $consultationId
      departmentId: $departmentId
    ) {
      status
      message
      data {
        pdfBase64
        pdfUrl
      }
    }
  }
`;

export const PROCESS_VISIT_DEPARTMENT_MUTATION = gql`
  mutation ProcessVisitDepartment($visitId: ID!, $departmentId: ID!) {
    processVisitDepartment(visitId: $visitId, departmentId: $departmentId) {
      status
      message
      data {
        id
        status
        transferTime
        completedTime
      }
    }
  }
`;

export const REMOVE_VISIT_DEPARTMENT_MUTATION = gql`
  mutation RemoveVisitDepartment($visitDepartmentId: ID!) {
    removeVisitDepartment(visitDepartmentId: $visitDepartmentId) {
      status
      message
      data {
        id
        status
        departments {
          id
          status
          department {
            id
            name
          }
        }
      }
    }
  }
`;

export const ADD_PRODUCT_TO_VISIT_DEPARTMENT_MUTATION = gql`
  mutation AddVisitDepartmentProduct(
    $input: CreateVisitDepartmentProductInput!
  ) {
    addVisitDepartmentProduct(input: $input) {
      status
      message

      data {
        id
        department {
          id
          name
        }
        status
        products {
          id
          product {
            id
            name
            type
            privateRhicPrice
            clinicPrice
            notPaid
            quantifiable
            insuranceCoverages {
              id
              insuranceProvider {
                id
                insuranceName
                acronym
                coverages {
                  id
                  insuranceProviderId
                  insuranceProviderName
                  departmentId
                  departmentName
                  encounterType
                  patientSharePercentage
                  createdAt
                  updatedAt
                }
              }
              cost
              covered
              notPaid
              requireMedicalAdvisor
            }
          }
          quantity
          status
          processor {
            id
            firstName
            lastName
          }
          addedBy {
            id
            firstName
            lastName
            email
          }
        }
      }
    }
  }
`;

export const COMPLETE_VISIT_DEPARTMENT_MUTATION = gql`
  mutation CompleteVisitDepartment($visitId: ID!, $departmentId: ID!) {
    completeVisitDepartment(visitId: $visitId, departmentId: $departmentId) {
      status
      message

      data {
        id
        status
        completedTime
      }
    }
  }
`;

export const UPDATE_VISIT_DEPARTMENT_STATUS_MUTATION = gql`
  mutation UpdateVisitDepartmentStatus(
    $input: UpdateVisitDepartmentStatusInput!
  ) {
    updateVisitDepartmentStatus(input: $input) {
      status
      message

      data {
        id
        status
        startedAt
        completedAt
        updatedAt
        department {
          id
          name
        }
      }
    }
  }
`;

export const ADD_DEPARTMENT_TO_VISIT_MUTATION = gql`
  mutation AddDepartmentToVisit(
    $visitId: ID!
    $departmentId: ID!
    $profileId: ID
    $processorId: ID
    $encounterType: EncounterType
  ) {
    addVisitDepartment(
      visitId: $visitId
      departmentId: $departmentId
      profileId: $profileId
      processorId: $processorId
      encounterType: $encounterType
    ) {
      status
      message
      data {
        id
        status
        visitDate
        createdAt
        patient {
          id
          firstName
          middleName
          lastName
          patientIdentifier
          gender
          dateOfBirth
          age
          primaryPhoneNumber
          district
          cell
          village
          nationalIdNumber
        }
        linkedInsurances {
          id
          insuranceCardNumber
          providingCompanyOrEmployer
          principalMember
          insuranceProvider {
            id
            insuranceName
            acronym
          }
        }
        departments {
          id
          department {
            id
            name
          }
          status
          startedAt
          completedAt
          createdAt
          updatedAt
          profile {
            id
            name
            isDefault
            products {
              id
              name
            }
          }
          childVisitDepartments {
            id
            status
            department {
              id
              name
            }
          }
        }
      }
    }
  }
`;

export const CONSULT_VISIT_MUTATION = gql`
  mutation ConsultVisit($visitDepartmentId: ID!, $profileId: ID) {
    consultVisit(
      visitDepartmentId: $visitDepartmentId
      profileId: $profileId
    ) {
      status
      message
      data {
        id
        status
        encounterType
        startedAt
        completedAt
        addedBy {
          id
          firstName
          lastName
        }
        completedBy {
          id
          firstName
          lastName
        }
        processors {
          id
          firstName
          lastName
        }
        profile {
          id
          name
          isDefault
          products {
            id
            name
          }
        }
        department {
          id
          name
          requestsProducts
        }
        products {
          id
          product {
            id
            name
            code
            type
            unit
            privateRhicPrice
            clinicPrice
            notPaid
            quantifiable
          }
          quantity
          status
          source
          addedBy {
            id
            firstName
            lastName
          }
          billedBy {
            id
            firstName
            lastName
          }
          processor {
            id
            firstName
            lastName
          }
          createdAt
          updatedAt
        }
        diagnostics {
          id
          diagnosisName
          icd11Code
          type
          notes
          createdAt
        }
        medications {
          id
          medicationName
          instructions
          createdAt
        }
        childVisitDepartments {
          id
          status
          startedAt
        completedAt
          addedBy {
            id
            firstName
            lastName
          }
          completedBy {
            id
            firstName
            lastName
          }
          processors {
            id
            firstName
            lastName
          }
          department {
            id
            name
            requestsProducts
          }
          products {
            id
            product {
              id
              name
              code
              type
              unit
              privateRhicPrice
              clinicPrice
              notPaid
              quantifiable
            }
            quantity
            status
            source
            addedBy {
              id
              firstName
              lastName
            }
            billedBy {
              id
              firstName
              lastName
            }
            processor {
              id
              firstName
              lastName
            }
            createdAt
            updatedAt
          }
          answerId
          hasFinalizedConsultationAnswers
          hasBillableProducts
          createdAt
          updatedAt
        }
        notes {
          totalNotes
          newNotes
        }
        answerId
        hasFinalizedConsultationAnswers
        hasBillableProducts
        createdAt
        updatedAt
      }
    }
  }
`;

export const ADD_VISIT_DEPARTMENT_PROCESSOR_MUTATION = gql`
  mutation AddVisitDepartmentProcessor($visitDepartmentId: ID!, $processorId: ID!) {
    addVisitDepartmentProcessor(
      visitDepartmentId: $visitDepartmentId
      processorId: $processorId
    ) {
      status
      message
      data {
        id
        status
        processors {
          id
          firstName
          lastName
        }
      }
    }
  }
`;

export const CHANGE_VISIT_DEPARTMENT_PROFILE_MUTATION = gql`
  mutation ChangeVisitDepartmentProfile($visitDepartmentId: ID!, $profileId: ID) {
    changeVisitDepartmentProfile(
      visitDepartmentId: $visitDepartmentId
      profileId: $profileId
    ) {
      status
      message
      data {
        id
        status
        profile {
          id
          name
          isDefault
          products {
            id
            name
          }
        }
        department {
          id
          name
        }
        products {
          id
          product {
            id
            name
          }
          quantity
          status
          source
        }
      }
    }
  }
`;

export const REMOVE_VISIT_DEPARTMENT_PROFILE_MUTATION = gql`
  mutation RemoveVisitDepartmentProfile($visitDepartmentId: ID!) {
    removeVisitDepartmentProfile(visitDepartmentId: $visitDepartmentId) {
      status
      message
      data {
        id
        status
        profile {
          id
          name
        }
        department {
          id
          name
        }
        products {
          id
          product {
            id
            name
          }
          quantity
          status
          source
        }
      }
    }
  }
`;

export const LINK_VISIT_INSURANCES_MUTATION = gql`
  mutation LinkVisitInsurances($visitId: ID!, $insuranceIds: [ID!]!) {
    linkVisitInsurances(visitId: $visitId, insuranceIds: $insuranceIds) {
      status
      message
      data {
        id
        linkedInsurances {
          id
          insuranceCardNumber
          patientSharePercentage
          deactivated
          principalMember
          principalMemberName
          principalMemberPhoneNumber
          validFrom
          validUntil
          insuranceProvider {
            id
            insuranceName
            acronym
            coverages {
              id
              insuranceProviderId
              insuranceProviderName
              departmentId
              departmentName
              encounterType
              patientSharePercentage
              createdAt
              updatedAt
            }
          }
        }
      }
    }
  }
`;

export const UNLINK_VISIT_INSURANCES_MUTATION = gql`
  mutation UnlinkVisitInsurances($visitId: ID!, $insuranceIds: [ID!]!) {
    unlinkVisitInsurances(visitId: $visitId, insuranceIds: $insuranceIds) {
      status
      message
      data {
        id
        linkedInsurances {
          id
          insuranceCardNumber
          patientSharePercentage
          deactivated
          principalMember
          principalMemberName
          principalMemberPhoneNumber
          validFrom
          validUntil
          insuranceProvider {
            id
            insuranceName
            acronym
            coverages {
              id
              insuranceProviderId
              insuranceProviderName
              departmentId
              departmentName
              encounterType
              patientSharePercentage
              createdAt
              updatedAt
            }
          }
        }
      }
    }
  }
`;

export const UPDATE_VISIT_DEPARTMENT_PRODUCT_QUANTITY_MUTATION = gql`
  mutation UpdateVisitDepartmentProductQuantity(
    $input: UpdateVisitDepartmentProductQuantityInput!
  ) {
    updateVisitDepartmentProductQuantity(input: $input) {
      status
      message
      data {
        id
        department {
          id
          name
        }
        status
        products {
          id
          product {
            id
            name
            type
          }
          quantity
          status
        }
      }
    }
  }
`;

export const UPDATE_VISIT_DEPARTMENT_PRODUCT_STATUS_MUTATION = gql`
  mutation UpdateVisitDepartmentProductStatus(
    $input: UpdateVisitDepartmentProductStatusInput!
  ) {
    updateVisitDepartmentProductStatus(input: $input) {
      status
      message
      data {
        id
        department {
          id
          name
        }
        status
        products {
          id
          product {
            id
            name
            type
          }
          quantity
          status
        }
      }
    }
  }
`;

export const REMOVE_VISIT_DEPARTMENT_PRODUCT_MUTATION = gql`
  mutation RemoveVisitDepartmentProduct($visitDepartmentProductId: ID!) {
    removeVisitDepartmentProduct(
      visitDepartmentProductId: $visitDepartmentProductId
    ) {
      status
      message
      data {
        id
        department {
          id
          name
        }
        status
        products {
          id
          product {
            id
            name
            type
          }
          quantity
          status
        }
      }
    }
  }
`;

export const REMOVE_ACTION_FROM_VISIT_DEPARTMENT_MUTATION = gql`
  mutation RemoveActionFromVisitDepartment(
    $visitId: ID!
    $departmentId: ID!
    $itemId: ID!
  ) {
    removeActionFromVisitDepartment(
      input: { visitId: $visitId, departmentId: $departmentId, itemId: $itemId }
    ) {
      status
      data {
        id
        departments {
          id
          status
          actions {
            id
            action {
              id
              name
              type
              privatePrice
            }
            quantity
          }
          consumables {
            id
            consumable {
              id
              name
              type
              privatePrice
            }
            quantity
          }
        }
      }
      messages {
        text
        type
      }
    }
  }
`;

export const REMOVE_CONSUMABLE_FROM_VISIT_DEPARTMENT_MUTATION = gql`
  mutation RemoveConsumableFromVisitDepartment(
    $visitId: ID!
    $departmentId: ID!
    $itemId: ID!
  ) {
    removeConsumableFromVisitDepartment(
      input: { visitId: $visitId, departmentId: $departmentId, itemId: $itemId }
    ) {
      status
      data {
        id
        departments {
          id
          status
          actions {
            id
            action {
              id
              name
              type
              privatePrice
            }
            quantity
          }
          consumables {
            id
            consumable {
              id
              name
              type
              privatePrice
            }
            quantity
          }
        }
      }
      messages {
        text
        type
      }
    }
  }
`;

export const UPDATE_ACTION_QUANTITY_MUTATION = gql`
  mutation UpdateActionQuantity(
    $visitId: ID!
    $departmentId: ID!
    $itemId: ID!
    $quantity: Int!
  ) {
    updateActionQuantity(
      input: {
        visitId: $visitId
        departmentId: $departmentId
        itemId: $itemId
        quantity: $quantity
      }
    ) {
      status
      data {
        id
        departments {
          id
          status
          actions {
            id
            action {
              id
              name
              type
              privatePrice
            }
            quantity
          }
          consumables {
            id
            consumable {
              id
              name
              type
              privatePrice
            }
            quantity
          }
        }
      }
      messages {
        text
        type
      }
    }
  }
`;

export const UPDATE_CONSUMABLE_QUANTITY_MUTATION = gql`
  mutation UpdateConsumableQuantity(
    $visitId: ID!
    $departmentId: ID!
    $itemId: ID!
    $quantity: Int!
  ) {
    updateConsumableQuantity(
      input: {
        visitId: $visitId
        departmentId: $departmentId
        itemId: $itemId
        quantity: $quantity
      }
    ) {
      status
      data {
        id
        departments {
          id
          status
          actions {
            id
            action {
              id
              name
              type
              privatePrice
            }
            quantity
          }
          consumables {
            id
            consumable {
              id
              name
              type
              privatePrice
            }
            quantity
          }
        }
      }
      messages {
        text
        type
      }
    }
  }
`;

export const COMPLETE_VISIT_MUTATION = gql`
  mutation CompleteVisit($visitId: ID!) {
    completeVisit(visitId: $visitId) {
      status
      message
      data {
        id
        status
      }
    }
  }
`;

export const COMPLETE_CONSULTATION_VISIT_MUTATION = gql`
  mutation CompleteConsultationVisit(
    $input: ConsultationAnswersInput!
    $final: Boolean!
  ) {
    completeConsultationVisit(input: $input, final: $final) {
      status
      message
      data {
        id
        visitDate
        status
        patient {
          id
          firstName
          lastName
        }
        departments {
          id
          department {
            id
            name
          }
          status
        }
      }
    }
  }
`;

export const ADD_VISIT_DEPARTMENT_NOTE_MUTATION = gql`
  mutation AddVisitDepartmentNote($input: AddVisitDepartmentNoteInput!) {
    addVisitDepartmentNote(input: $input) {
      status
      message
      data {
        id
        visitDepartmentId
        content
        createdBy {
          id
          firstName
          lastName
        }
        noteType
        requiresAck
        referenceType
        referenceId
        referenceLabel
        viewed
        createdAt
      }
    }
  }
`;

export const MARK_VISIT_DEPARTMENT_NOTE_VIEWED_MUTATION = gql`
  mutation MarkVisitDepartmentNoteViewed($noteId: ID!) {
    markVisitDepartmentNoteViewed(noteId: $noteId) {
      status
      message
      data {
        id
        visitDepartmentId
        content
        createdBy {
          id
          firstName
          lastName
        }
        noteType
        requiresAck
        referenceType
        referenceId
        referenceLabel
        viewed
        createdAt
      }
    }
  }
`;

export const MARK_VISIT_DEPARTMENT_NOTES_VIEWED_MUTATION = gql`
  mutation MarkVisitDepartmentNotesViewed($visitDepartmentId: ID!) {
    markVisitDepartmentNotesViewed(visitDepartmentId: $visitDepartmentId) {
      status
      message
      data {
        totalNotes
        newNotes
      }
    }
  }
`;

export const UPDATE_VISIT_DEPARTMENT_ENCOUNTER_TYPE_MUTATION = gql`
  mutation UpdateVisitDepartmentEncounterType($visitDepartmentId: ID!, $encounterType: EncounterType!) {
    updateVisitDepartmentEncounterType(visitDepartmentId: $visitDepartmentId, encounterType: $encounterType) {
      status
      message
      data {
        id
        encounterType
        status
        department {
          id
          name
        }
      }
    }
  }
`;

export const UPDATE_VISIT_DEPARTMENT_PRODUCT_PROCESSOR_MUTATION = gql`
  mutation UpdateVisitDepartmentProductProcessor(
    $input: UpdateVisitDepartmentProductProcessorInput!
  ) {
    updateVisitDepartmentProductProcessor(input: $input) {
      status
      message
      data {
        id
        department {
          id
          name
        }
        status
        processors {
          id
          firstName
          lastName
        }
        products {
          id
          product {
            id
            name
          }
          processor {
            id
            firstName
            lastName
          }
        }
      }
    }
  }
`;

export const CANCEL_VISIT_MUTATION = gql`
  mutation CancelVisit($visitId: ID!) {
    cancelVisit(visitId: $visitId) {
      status
      message
      data {
        id
        status
      }
    }
  }
`;

export const FINALISE_VISIT_MUTATION = gql`
  mutation FinaliseVisit($visitId: ID!) {
    finaliseVisit(visitId: $visitId) {
      status
      message
      data {
        id
        status
        departments {
          id
          status
          department {
            id
            name
          }
        }
      }
    }
  }
`;

export const REOPEN_VISIT_MUTATION = gql`
  mutation ReopenVisit($visitId: ID!) {
    reopenVisit(visitId: $visitId) {
      status
      message
      data {
        id
        status
        departments {
          id
          status
          department {
            id
            name
          }
        }
      }
    }
  }
`;

export const DELETE_VISIT_MUTATION = gql`
  mutation DeleteVisit($visitId: ID!) {
    deleteVisit(visitId: $visitId) {
      status
      message
      data
    }
  }
`;

export const CHANGE_VISIT_DATE_MUTATION = gql`
  mutation ChangeVisitDate($input: ChangeVisitDateInput!) {
    changeVisitDate(input: $input) {
      status
      message
      data {
        id
        visitDate
      }
    }
  }
`;

export const UPDATE_VISIT_DEPARTMENT_ENCOUNTER_DATE_MUTATION = gql`
  mutation UpdateVisitDepartmentEncounterDate($input: UpdateVisitDepartmentEncounterDateInput!) {
    updateVisitDepartmentEncounterDate(input: $input) {
      status
      message
      data {
        id
        status
        startedAt
        createdAt
        updatedAt
        department {
          id
          name
        }
      }
    }
  }
`;

export const FINALISE_VISIT_DEPARTMENT_MUTATION = gql`
  mutation FinaliseVisitDepartment($visitDepartmentId: ID!) {
    updateVisitDepartmentStatus(
      input: { visitDepartmentId: $visitDepartmentId, status: FINALISED }
    ) {
      status
      message
      data {
        id
        status
        startedAt
        completedAt
        updatedAt
        department {
          id
          name
        }
      }
    }
  }
`;

export const DISCHARGE_VISIT_MUTATION = gql`
  mutation DischargeVisit($input: DischargeVisitInput!) {
    dischargeVisit(input: $input) {
      status
      message
      data {
        id
        status
        isDischarged
        activeEpisodeCount
        hasReturnedFromBilling
        lastReturnReason
        currentLocations
        departments {
          id
          status
          lastRoutingAction
          awaitingRole
        }
      }
    }
  }
`;

export const SEND_BACK_VISIT_MUTATION = gql`
  mutation SendBackVisit($input: SendBackVisitInput!) {
    sendBackVisit(input: $input) {
      status
      message
      data {
        id
        status
        isDischarged
        activeEpisodeCount
        hasReturnedFromBilling
        lastReturnReason
        currentLocations
        departments {
          id
          status
          lastRoutingAction
          awaitingRole
        }
      }
    }
  }
`;

export const SEND_VISIT_TO_NEXT_MUTATION = gql`
  mutation SendVisitToNext($input: SendVisitToNextInput!) {
    sendVisitToNext(input: $input) {
      status
      message
      data {
        id
        status
        isDischarged
        activeEpisodeCount
        hasReturnedFromBilling
        lastReturnReason
        currentLocations
        departments {
          id
          status
          lastRoutingAction
          awaitingRole
        }
      }
    }
  }
`;

export const ROUTE_TO_BILLING_MUTATION = gql`
  mutation RouteToBilling($input: RouteToBillingInput!) {
    routeToBilling(input: $input) {
      status
      message
      data {
        id
        status
        isDischarged
        activeEpisodeCount
        hasReturnedFromBilling
        lastReturnReason
        currentLocations
        departments {
          id
          status
          lastRoutingAction
          awaitingRole
          awaitingSince
        }
      }
    }
  }
`;

export const OVERRIDE_CUSTODY_MUTATION = gql`
  mutation OverrideCustody($input: OverrideCustodyInput!) {
    overrideCustody(input: $input) {
      status
      message
      data {
        id
        status
        isDischarged
        activeEpisodeCount
        hasReturnedFromBilling
        lastReturnReason
        currentLocations
        departments {
          id
          status
          lastRoutingAction
          awaitingRole
          awaitingSince
        }
      }
    }
  }
`;
