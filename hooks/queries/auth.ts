import { gql } from "@apollo/client";

export const ME_QUERY = gql`
  query Me {
    me {
      status
      message

      data {
        id
        firstName
        lastName
        gender
        dateOfBirth
        profilePhotoUrl
        email
        phoneNumber
        username
        accountStatus
        roles
        departments {
          id
          name
        }
        settings {
          id
          workerId
          fontSize
          theme
          settingsJson
          createdAt
          updatedAt
        }
        createdAt
        updatedAt
      }
    }
  }
`;

export const CLINIC_PROFILE_QUERY = gql`
  query ClinicProfile {
    clinicProfile {
      status
      message

      data {
        id
        name
        username
        address
        contacts {
          contactType
          value
          description
        }
        tinNumber
        logoUrl
        metadata {
          key
          value
        }
        createdAt
        updatedAt
      }
    }
  }
`;

export const GET_USERS_QUERY = gql`
  query GetUsers {
    listUsers {
      status
      message

      data {
        id
        firstName
        lastName
        gender
        dateOfBirth
        profilePhotoUrl
        email
        phoneNumber
        username
        accountStatus
        roles
        departments {
          id
          name
        }
        settings {
          id
          workerId
          fontSize
          theme
          settingsJson
          createdAt
          updatedAt
        }
        createdAt
        updatedAt
      }
    }
  }
`;
