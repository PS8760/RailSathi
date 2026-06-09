# RailSathi AI - Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o{ Incident : reports
    User ||--o{ Simulation : creates
    User ||--o{ Notification : receives
    User ||--o{ AuditLog : performs
    User ||--o{ Attachment : uploads

    Station ||--o{ Incident : located_at

    Incident ||--o{ SafetyAnalysis : has
    Incident ||--o{ CrowdAnalysis : has
    Incident ||--o{ RouteAnalysis : has
    Incident ||--o{ ResourceAnalysis : has
    Incident ||--o{ ResponsePlan : has
    Incident ||--o{ AgentExecution : triggers
    Incident ||--o{ Simulation : simulates
    Incident ||--o{ Attachment : contains

    User {
        string id PK
        string name
        string email UK
        string passwordHash
        enum UserRole role
        boolean isActive
        datetime lastLogin
        datetime createdAt
        datetime updatedAt
        datetime deletedAt
    }

    Station {
        string id PK
        string name
        string stationCode UK
        string city
        string state
        float latitude
        float longitude
        boolean isActive
        datetime createdAt
        datetime updatedAt
    }

    Incident {
        string id PK
        string title
        string description
        enum IncidentType incidentType
        enum IncidentStatus status
        int severity
        enum RiskCategory riskCategory
        enum UrgencyLevel urgency
        string locationDescription
        int affectedPassengers
        datetime reportedAt
        datetime resolvedAt
        datetime createdAt
        datetime updatedAt
        datetime deletedAt
        string reportedById FK
        string stationId FK
    }

    SafetyAnalysis {
        string id PK
        enum IncidentType incidentType
        int severity
        enum RiskCategory riskCategory
        string impact
        enum UrgencyLevel urgency
        float confidence
        boolean escalationRequired
        boolean requiresHumanReview
        string agentVersion
        json analysisReasoning
        datetime createdAt
        datetime deletedAt
        string incidentId FK
    }

    CrowdAnalysis {
        string id PK
        int predictedOccupancy
        string crowdRisk
        string[] affectedPlatforms
        int predictedPassengerIncrease
        float confidence
        datetime createdAt
        datetime deletedAt
        string incidentId FK
    }

    RouteAnalysis {
        string id PK
        string recommendedPlatform
        string alternativeRoute
        string reroutingReason
        float confidence
        datetime createdAt
        datetime deletedAt
        string incidentId FK
    }

    ResourceAnalysis {
        string id PK
        int requiredSecurity
        int requiredMedical
        int requiredOperationalStaff
        int estimatedResponseTime
        float confidence
        datetime createdAt
        datetime deletedAt
        string incidentId FK
    }

    ResponsePlan {
        string id PK
        string priority
        string[] actionPlan
        string[] recommendedAnnouncements
        int estimatedResolutionTime
        datetime createdAt
        datetime deletedAt
        string incidentId FK
    }

    AgentExecution {
        string id PK
        string agentName
        enum ExecutionStatus executionStatus
        datetime startedAt
        datetime completedAt
        int latencyMs
        int tokenUsage
        string modelUsed
        float confidence
        string errorMessage
        datetime createdAt
        string incidentId FK
    }

    Simulation {
        string id PK
        string scenarioName
        int delayDuration
        int passengerVolume
        string affectedPlatform
        json simulationResult
        json riskPrediction
        datetime createdAt
        string incidentId FK
        string createdById FK
    }

    Attachment {
        string id PK
        string fileName
        string fileType
        string fileUrl
        datetime createdAt
        string incidentId FK
        string uploadedBy FK
    }

    Notification {
        string id PK
        string title
        string message
        boolean isRead
        datetime createdAt
        string userId FK
    }

    AuditLog {
        string id PK
        string entityType
        string entityId
        string action
        json previousState
        json newState
        datetime createdAt
        string performedById FK
    }
```

## Indexes

| Table | Index | Column(s) |
|-------|-------|-----------|
| User | `email_idx` | email |
| User | `role_idx` | role |
| User | `isActive_idx` | isActive |
| User | `deletedAt_idx` | deletedAt |
| Station | `stationCode_idx` | stationCode |
| Station | `city_idx` | city |
| Station | `isActive_idx` | isActive |
| Incident | `incidentType_idx` | incidentType |
| Incident | `status_idx` | status |
| Incident | `riskCategory_idx` | riskCategory |
| Incident | `reportedAt_idx` | reportedAt |
| Incident | `stationId_idx` | stationId |
| Incident | `reportedById_idx` | reportedById |
| Incident | `severity_idx` | severity |
| Incident | `deletedAt_idx` | deletedAt |
| SafetyAnalysis | `incidentId_idx` | incidentId |
| SafetyAnalysis | `riskCategory_idx` | riskCategory |
| SafetyAnalysis | `urgency_idx` | urgency |
| SafetyAnalysis | `createdAt_idx` | createdAt |
| SafetyAnalysis | `deletedAt_idx` | deletedAt |
| CrowdAnalysis | `incidentId_idx` | incidentId |
| CrowdAnalysis | `createdAt_idx` | createdAt |
| CrowdAnalysis | `deletedAt_idx` | deletedAt |
| RouteAnalysis | `incidentId_idx` | incidentId |
| RouteAnalysis | `createdAt_idx` | createdAt |
| RouteAnalysis | `deletedAt_idx` | deletedAt |
| ResourceAnalysis | `incidentId_idx` | incidentId |
| ResourceAnalysis | `createdAt_idx` | createdAt |
| ResourceAnalysis | `deletedAt_idx` | deletedAt |
| ResponsePlan | `incidentId_idx` | incidentId |
| ResponsePlan | `createdAt_idx` | createdAt |
| ResponsePlan | `deletedAt_idx` | deletedAt |
| AgentExecution | `incidentId_idx` | incidentId |
| AgentExecution | `agentName_idx` | agentName |
| AgentExecution | `executionStatus_idx` | executionStatus |
| AgentExecution | `createdAt_idx` | createdAt |
| Simulation | `incidentId_idx` | incidentId |
| Simulation | `createdById_idx` | createdById |
| Simulation | `createdAt_idx` | createdAt |
| Attachment | `incidentId_idx` | incidentId |
| Attachment | `uploadedBy_idx` | uploadedBy |
| Notification | `userId_idx` | userId |
| Notification | `isRead_idx` | isRead |
| Notification | `createdAt_idx` | createdAt |
| AuditLog | `entityType_idx` | entityType |
| AuditLog | `entityId_idx` | entityId |
| AuditLog | `action_idx` | action |
| AuditLog | `performedById_idx` | performedById |
| AuditLog | `createdAt_idx` | createdAt |
