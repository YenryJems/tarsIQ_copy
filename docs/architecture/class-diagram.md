# Class Diagram

## Domain Layer Overview

```mermaid
classDiagram
    class User {
        +Long id
        +String firstName
        +String lastName
        +String email
        +String passwordHash
        +Role role
        +boolean emailVerified
        +boolean emailNotificationsEnabled
        +Instant createdAt
    }

    class Role {
        <<enumeration>>
        USER
    }

    class RoomRole {
        <<enumeration>>
        PROCTOR
        TEST_TAKER
    }

    class Room {
        +Long id
        +String title
        +String description
        +String joinCode
        +User proctor
        +Instant createdAt
    }

    class RoomMember {
        +Long id
        +Room room
        +User user
        +Instant joinedAt
    }

    class Material {
        +Long id
        +Room room
        +User uploadedBy
        +String originalFilename
        +String storageKey
        +String contentType
        +Long fileSize
        +MaterialStatus status
        +String extractedText
    }

    class GroundingMode {
        <<enumeration>>
        GROUNDED
        UNGROUNDED
    }

    class Quiz {
        +Long id
        +Room room
        +Material material
        +List~Material~ referenceMaterials
        +User createdBy
        +String title
        +String description
        +DifficultyLevel difficulty
        +GroundingMode groundingMode
        +Integer timeLimitMinutes
        +boolean published
        +Boolean allowRetake
        +Instant deadlineAt
    }

    class QuestionType {
        <<enumeration>>
        MULTIPLE_CHOICE
        IDENTIFICATION
        ESSAY
    }

    class Question {
        +Long id
        +Quiz quiz
        +Integer questionOrder
        +QuestionType questionType
        +String questionText
        +String optionA
        +String optionB
        +String optionC
        +String optionD
        +String correctOption
        +String correctAnswer
        +Boolean caseSensitive
        +String explanation
        +DifficultyLevel difficulty
        +Integer expectedTimeSeconds
    }

    class ExamProgress {
        +Long id
        +Quiz quiz
        +User testTaker
        +int currentIndex
        +Integer remainingSeconds
        +String answersJson
        +String timeSpentJson
        +String tabSwitchesJson
        +String markedForReviewJson
        +Instant updatedAt
    }

    class Attempt {
        +Long id
        +Quiz quiz
        +User testTaker
        +int score
        +int totalQuestions
        +int totalTabSwitches
        +Integer totalTimeSeconds
        +Integer answeredQuestionsCount
        +Double averageFinishTimeSeconds
        +TriageStatus triageStatus
        +boolean proctorApproved
        +String proctorNote
        +Boolean reopenAllowed
        +Instant submittedAt
    }

    class TriageStatus {
        <<enumeration>>
        VERIFIED
        NEEDS_WATCHING
    }

    class AttemptAnswer {
        +Long id
        +Attempt attempt
        +Question question
        +String selectedOption
        +String answerText
        +boolean correct
        +Boolean manuallyGraded
        +int timeSpentSeconds
        +int tabSwitches
        +boolean flagged
        +String flagReason
    }

    class MicroDefense {
        +Long id
        +Attempt attempt
        +AttemptAnswer attemptAnswer
        +String reflectionPrompt
        +int expectedTimeSeconds
        +String reflectionText
        +Integer timeTakenSeconds
        +boolean aiFlaggedImplausible
        +String aiAnalysis
        +Instant submittedAt
    }

    User "1" --> "*" Room : creates as PROCTOR
    User "1" --> "*" RoomMember : joins as TEST_TAKER
    Room "1" --> "*" RoomMember : members
    Room "1" --> "*" Material : materials
    Room "1" --> "*" Quiz : quizzes
    Material "0..*" --> "*" Quiz : grounds
    Quiz "1" --> "*" Question : contains
    Quiz "1" --> "*" ExamProgress : auto-saves
    User "1" --> "*" ExamProgress : resumes
    Quiz "1" --> "*" Attempt : attempts
    User "1" --> "*" Attempt : takes
    Attempt "1" --> "*" AttemptAnswer : answers
    Question "1" --> "*" AttemptAnswer : answered in
    Attempt "1" --> "*" MicroDefense : reflections
    AttemptAnswer "1" --> "0..1" MicroDefense : triggers ungraded concept reflection
```
