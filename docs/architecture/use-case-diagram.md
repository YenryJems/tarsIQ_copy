# Use Case Diagram

## Actor Interactions Across tarsIQ

Every person registers a single **General User** account (verified via email) and acts as a **Proctor** in rooms they create or a **Test Taker** in rooms they join via code.

```mermaid
flowchart LR
    User(["General User"])
    Proctor(["Proctor (Room Creator)"])
    Taker(["Test Taker (Joined via Code)"])

    User -.->|"Creates a Room"| Proctor
    User -.->|"Joins Room via Code"| Taker

    subgraph Account["Account & Rooms"]
        UC1["Register, Verify Email & Sign In"]
        UC2["Create Room (Generates 6-Char Join Code)"]
        UC3["Join Room via 6-Char Code"]
    end

    subgraph ProctorFlow["Proctor Workspace (Human-in-the-Loop)"]
        UC4["Upload Study Materials & Configure Room Settings"]
        UC5["Generate AI Exam or Author Manual Exam (MCQ / Identification / Essay)"]
        UC6["Select Grounding Material(s) or Mark Ungrounded, Set Timer & Deadline, Publish"]
        UC7["Inspect Results & review (Scores, Saved Avg Finish Time, Clickable Flags)"]
        UC8["Grade Essay Responses, Review Concept Reflections & Triage (Verified / Needs Watching)"]
        UC9["Reopen Exam for One Specific Student or for All Students"]
    end

    subgraph TakerFlow["Test Taker Workspace & Silent Integrity"]
        UC10["View Room Overview, Scores & Uploaded Study Materials"]
        UC11["Acknowledge Consent (Including Ungrounded Exam Warning if Applicable)"]
        UC12["Take Auto-Saved Locked Timed Exam (MCQ / Identification / Essay)"]
        UC13["Complete Neutral Ungraded Concept Reflection Follow-Up (If Prompted)"]
        UC14["View Completed Exams & Delete Attempt to Retake (When Reopened)"]
    end

    User --> UC1
    User --> UC2
    User --> UC3

    Proctor --> UC4
    Proctor --> UC5
    Proctor --> UC6
    Proctor --> UC7
    Proctor --> UC8
    Proctor --> UC9

    Taker --> UC10
    Taker --> UC11
    Taker --> UC12
    Taker --> UC13
    Taker --> UC14
```
