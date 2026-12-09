# OppSync Daily Productivity & Task Execution System (`PRODUCTIVITY_SYSTEM.md`)

> Last Updated: Phase 4 (Smart Calendar, Priority Reminders & Daily Task Tracker)

## 1. Core Capabilities (`/daily-tasks`)

| Feature | Implementation |
| :--- | :--- |
| **My Day Focus** | Filtered daily focus queue (`is_my_day` / due today) with explicit priority ordering (`my_day_order`). |
| **Workspace Views** | `My Day`, `List`, `Kanban` (Pending / In Progress / On Hold / Completed), `Eisenhower Matrix` (4 quadrants), `Upcoming`, `Overdue`, `Completed`, `Timeline`, `Analytics`. |
| **Subtasks & Checklists** | Stored in `task_subtasks` and `task_checklists`; optional `auto_complete_from_subtasks` trigger on completion of all subtasks. |
| **Dependencies (DAG)** | Stored in `task_dependencies`; enforced by DFS cycle detection (`detectDependencyCycle`) rejecting self-loops and multi-hop circular chains (`409 Conflict`). |
| **Recurring Tasks** | Uses `rrule` strings with per-occurrence completion records in `task_completion_history` so completing today's DSA streak never destroys future occurrences. |
| **Daily Targets** | Quantifiable daily goals (`daily_targets`) supporting numeric/practice/time tracking (`+1` / `-1` increments). |
| **Pomodoro & Focus Mode** | `focus_sessions` persists `started_at`, `last_resumed_at`, `accumulated_seconds`, and automatically adds completed focus minutes onto `tasks.actual_minutes`. |
| **Missed-Task Recovery** | Batch recovery (`POST /api/v1/tasks/recover`) supports `move_to_today`, `move_to_tomorrow`, `add_my_day`, and `archive`. |
| **Reusable Templates** | Seeded templates (`Internship Application`, `Hackathon Preparation`, `Certification Preparation`, `Daily DSA`) shared across Daily Task Tracker and Opportunity Detail pages. |

## 2. Analytics Integrity

`getProductivityAnalytics` computes task completion rate, weekly focus minutes, active daily streaks, and 14-day historical series strictly from stored user rows in `tasks`, `focus_sessions`, and `task_completion_history`. When no activity exists yet, zeroed states are shown cleanly with zero fabricated charts.
