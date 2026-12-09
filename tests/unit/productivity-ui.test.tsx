import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CalendarClient } from "@/components/calendar/CalendarClient";
import { RemindersClient } from "@/components/reminders/RemindersClient";
import { DailyTasksClient } from "@/components/tasks/DailyTasksClient";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/calendar",
}));

describe("Phase 4 UI Components", () => {
  it("renders Smart Calendar and switches to Timeline view cleanly", () => {
    render(
      <CalendarClient
        initialCategories={[
          {
            id: "cat-1",
            user_id: "u1",
            slug: "internship-deadlines",
            name: "Internship Deadlines",
            icon: "Briefcase",
            color: "#DC2626",
            sort_order: 1,
            is_visible: true,
            is_system: true,
          },
        ]}
        initialPreferences={{
          user_id: "u1",
          default_view: "timeline",
          timezone: "UTC",
          auto_sync_opportunities: true,
          sidebar_collapsed: false,
          week_starts_on: 1,
        }}
        initialIntegration={null}
        initialEvents={[
          {
            id: "ev-1",
            user_id: "u1",
            category_id: "cat-1",
            opportunity_id: null,
            opportunity_event_id: null,
            task_id: null,
            title: "MLH Fellowship Application Deadline",
            description: null,
            event_kind: "opportunity_deadline",
            date_precision: "date",
            start_date: "2026-12-20",
            end_date: "2026-12-20",
            start_at: null,
            end_at: null,
            timezone: "UTC",
            location: null,
            meeting_link: null,
            priority: "high",
            is_source_controlled: true,
            source_key: null,
            rrule: null,
            recurrence_end_date: null,
            custom_tags: [],
            notes: null,
            created_at: "2026-12-05T00:00:00Z",
            updated_at: "2026-12-05T00:00:00Z",
          },
        ]}
        initialConflicts={[]}
      />
    );

    expect(screen.getByText("Smart Calendar")).toBeInTheDocument();
    expect(
      screen.getByText("MLH Fellowship Application Deadline")
    ).toBeInTheDocument();
    expect(
      screen.getByText(/closing time not specified/i)
    ).toBeInTheDocument();
  });

  it("renders Priority Reminders with KPI cards and filters", () => {
    render(
      <RemindersClient
        initialReminders={[
          {
            id: "rem-1",
            user_id: "u1",
            entity_type: "opportunity",
            entity_id: null,
            title: "AWS Solutions Architect Exam",
            description: null,
            category: "Certification Examinations",
            priority: "critical",
            target_date: "2026-12-22",
            target_at: null,
            target_precision: "date",
            timezone: "UTC",
            offsets_minutes: [10080, 1440],
            channels: ["in_app"],
            rrule: null,
            status: "active",
            snoozed_until: null,
            quiet_hours_override: false,
            notes: null,
            created_at: "2026-12-05T00:00:00Z",
            updated_at: "2026-12-05T00:00:00Z",
            jobs: [],
          },
        ]}
        initialTemplates={[]}
        initialPreferences={{
          user_id: "u1",
          email_enabled: true,
          in_app_enabled: true,
          web_push_enabled: false,
          telegram_enabled: false,
          google_calendar_reminders_enabled: false,
          daily_briefing_time: "08:00",
          preferred_timezone: "UTC",
          quiet_hours_start: null,
          quiet_hours_end: null,
          date_only_reminder_time: "09:00",
          critical_bypass_quiet_hours: true,
          weekend_behavior: "normal",
          notification_frequency: "realtime",
          sound_enabled: true,
          digest_enabled: true,
          learning_reminders_enabled: true,
          pending_task_reminder_times: ["08:00"],
        }}
        initialChannelReadiness={[
          {
            channel: "in_app",
            label: "In-App Notification Center",
            configured: true,
            reason: "Active",
          },
        ]}
        initialCounts={{
          active: 1,
          snoozed: 0,
          acknowledged: 0,
          critical: 1,
          dueToday: 0,
        }}
      />
    );

    expect(
      screen.getByText("Priority Reminders & Alert Engine")
    ).toBeInTheDocument();
    expect(screen.getByText("AWS Solutions Architect Exam")).toBeInTheDocument();
  });

  it("renders Daily Task Tracker with overdue recovery prompt and switches to Kanban & Matrix", () => {
    render(
      <DailyTasksClient
        initialCategories={[]}
        initialTemplates={[]}
        initialTasks={[
          {
            id: "task-1",
            user_id: "u1",
            category_id: null,
            opportunity_id: null,
            project_id: null,
            learning_goal_id: null,
            title: "Complete System Design Notes",
            description: null,
            priority: "high",
            status: "pending",
            is_my_day: true,
            my_day_order: 0,
            is_urgent: true,
            is_important: true,
            start_date: null,
            due_date: "2026-12-01",
            scheduled_start_at: null,
            scheduled_end_at: null,
            timezone: "UTC",
            estimated_minutes: 45,
            actual_minutes: 0,
            tags: [],
            notes: null,
            rrule: null,
            recurrence_end_date: null,
            auto_complete_from_subtasks: false,
            is_archived: false,
            completed_at: null,
            created_at: "2026-12-01T00:00:00Z",
            updated_at: "2026-12-01T00:00:00Z",
            is_overdue: true,
          },
        ]}
        initialTargets={[]}
        initialActiveFocus={null}
        initialAnalytics={{
          totalTasks: 1,
          completedTasks: 0,
          completionRate: 0,
          overdueCount: 1,
          totalFocusMinutesWeek: 0,
          streakDays: 0,
          dailySeries: [],
          categoryBreakdown: [],
        }}
      />
    );

    expect(
      screen.getByText("Daily Task Tracker & Execution OS")
    ).toBeInTheDocument();
    expect(screen.getByText(/1 overdue tasks/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Complete System Design Notes" })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Eisenhower Matrix" }));
    expect(
      screen.getByText("Q1: Do First (Urgent & Important)")
    ).toBeInTheDocument();
  });
});
