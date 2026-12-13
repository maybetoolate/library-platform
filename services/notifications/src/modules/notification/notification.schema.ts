/**
 * Notifications subgraph SDL.
 */
export const notificationsTypeDefs = /* GraphQL */ `
  enum NotificationChannel {
    EMAIL
    IN_APP
  }

  enum NotificationStatus {
    PENDING
    SENT
    FAILED
    SUPPRESSED
  }

  type Notification @key(fields: "id") {
    id: ID!
    recipientAccountId: ID!
    "Source event name, e.g. loan.due_soon."
    type: String!
    title: String!
    body: String!
    channel: NotificationChannel!
    status: NotificationStatus!
    "Structured event data for clients that render their own copy."
    data: JSON
    sentAt: DateTime
    readAt: DateTime
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  type NotificationPreferences {
    memberId: ID!
    emailEnabled: Boolean!
    loanReminders: Boolean!
    holdAlerts: Boolean!
    fineAlerts: Boolean!
    updatedAt: DateTime
  }

  type NotificationPageInfo {
    hasNextPage: Boolean!
    hasPreviousPage: Boolean!
    startCursor: String
    endCursor: String
  }

  type NotificationEdge {
    cursor: String!
    node: Notification!
  }

  type NotificationConnection {
    edges: [NotificationEdge!]!
    pageInfo: NotificationPageInfo!
    totalCount: Int!
  }

  input NotificationFilterInput {
    recipientAccountId: ID
    status: NotificationStatus
    type: String
    unreadOnly: Boolean
  }

  input NotificationPreferencesInput {
    emailEnabled: Boolean
    loanReminders: Boolean
    holdAlerts: Boolean
    fineAlerts: Boolean
  }

  extend type Member @key(fields: "id") {
    id: ID! @external
    notifications(first: Int, after: String, unreadOnly: Boolean): NotificationConnection!
    unreadNotificationCount: Int!
    notificationPreferences: NotificationPreferences!
  }

  extend type Query {
    notification(id: ID!): Notification
    myNotifications(first: Int, after: String, unreadOnly: Boolean): NotificationConnection!
    "Staff only: all notifications, optionally filtered."
    notifications(
      first: Int
      after: String
      filter: NotificationFilterInput
    ): NotificationConnection!
    notificationPreferences: NotificationPreferences!
  }

  extend type Mutation {
    markNotificationRead(id: ID!): Notification!
    markAllNotificationsRead: Int!
    updateNotificationPreferences(input: NotificationPreferencesInput!): NotificationPreferences!
  }
`;
