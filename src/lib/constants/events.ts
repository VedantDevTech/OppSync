import type { EventAttendanceStatus } from "@/types/events";

export const EVENT_SECTIONS = [
  { id: "overview", label: "Event Overview" },
  { id: "discover", label: "Discover Events" },
  { id: "sources", label: "My Event Sources" },
  { id: "nearby", label: "Nearby Events" },
  { id: "corporate", label: "Corporate & Flagship" },
  { id: "community", label: "Developer Communities" },
  { id: "university", label: "University & Student" },
  { id: "workshops", label: "Workshops & Webinars" },
  { id: "organizers", label: "Followed Organizers" },
  { id: "social-discovery", label: "Social Media Discovery" },
  { id: "my-events", label: "My Events" },
  { id: "event-calendar", label: "Event Calendar" },
  { id: "history", label: "Discovery History" },
] as const;

export const EVENT_TOPICS = [
  "Artificial Intelligence",
  "Generative AI",
  "Machine Learning",
  "Data Analytics",
  "Data Science",
  "Data Engineering",
  "Cloud Computing",
  "AWS",
  "Microsoft Azure",
  "Google Cloud",
  "Software Engineering",
  "Web Development",
  "DevOps & Kubernetes",
  "Cybersecurity",
  "Open Source",
  "Career Development",
] as const;

export const EVENT_ATTENDANCE_STAGES: Array<{
  id: EventAttendanceStatus;
  label: string;
}> = [
  { id: "discovered", label: "Discovered" },
  { id: "interested", label: "Interested" },
  { id: "saved", label: "Saved" },
  { id: "planning_to_register", label: "Planning to Register" },
  { id: "registered", label: "Registered" },
  { id: "approval_pending", label: "Approval Pending" },
  { id: "approved", label: "Approved" },
  { id: "waitlisted", label: "Waitlisted" },
  { id: "registration_rejected", label: "Registration Rejected" },
  { id: "preparing", label: "Preparing" },
  { id: "attending", label: "Attending" },
  { id: "attended", label: "Attended" },
  { id: "partially_attended", label: "Partially Attended" },
  { id: "missed", label: "Missed" },
  { id: "cancelled", label: "Cancelled" },
  { id: "archived", label: "Archived" },
];

export const EVENT_RELEVANCE_WEIGHTS = {
  topicAndCareerWeight: 35,
  learningAndSkillWeight: 20,
  locationAndFormatWeight: 20,
  organizerAndSeriesWeight: 15,
  feeAndScheduleWeight: 10,
} as const;

export const SUGGESTED_EVENT_PLATFORMS = [
  { name: "Meetup", url: "https://www.meetup.com/find/", category: "Community Meetups" },
  { name: "Luma", url: "https://lu.ma/discover", category: "Tech Events & Startups" },
  { name: "Eventbrite", url: "https://www.eventbrite.com/d/online/science-and-tech--events/", category: "Workshops & Conferences" },
  { name: "Townscript", url: "https://www.townscript.com/in/online/technology", category: "Developer & Tech Meetups" },
  { name: "Google Developer Groups", url: "https://gdg.community.dev/", category: "Developer Communities" },
  { name: "AWS Events", url: "https://aws.amazon.com/events/", category: "Cloud Conferences & Summits" },
  { name: "Microsoft Reactor / Events", url: "https://developer.microsoft.com/en-us/reactor/", category: "Developer Workshops & Labs" },
] as const;

export const SUGGESTED_FLAGSHIP_EVENTS = [
  {
    name: "Google I/O",
    organizer: "Google",
    officialWebsite: "https://io.google/",
    typicalPeriod: "Typically announced Q1–Q2 (Verify active edition)",
  },
  {
    name: "AWS re:Invent",
    organizer: "Amazon Web Services",
    officialWebsite: "https://reinvent.awsevents.com/",
    typicalPeriod: "Annual cloud conference (Q4)",
  },
  {
    name: "Microsoft Build",
    organizer: "Microsoft",
    officialWebsite: "https://build.microsoft.com/",
    typicalPeriod: "Annual developer conference",
  },
  {
    name: "Microsoft Ignite",
    organizer: "Microsoft",
    officialWebsite: "https://ignite.microsoft.com/",
    typicalPeriod: "Annual enterprise cloud & AI conference",
  },
  {
    name: "NVIDIA GTC",
    organizer: "NVIDIA",
    officialWebsite: "https://www.nvidia.com/gtc/",
    typicalPeriod: "Annual AI & GPU developer conference",
  },
  {
    name: "Google Cloud Next",
    organizer: "Google Cloud",
    officialWebsite: "https://cloud.withgoogle.com/next",
    typicalPeriod: "Annual cloud innovation summit",
  },
  {
    name: "GDG DevFest Series",
    organizer: "Google Developer Groups (Community-Organized)",
    officialWebsite: "https://devfest.withgoogle.com/",
    typicalPeriod: "Regional community seasons (Q3–Q4)",
  },
  {
    name: "AWS Community Day Series",
    organizer: "AWS User Groups (Community-Organized)",
    officialWebsite: "https://aws.amazon.com/developer/community/community-days/",
    typicalPeriod: "City-led annual community conferences",
  },
] as const;

export const SUGGESTED_COMMUNITIES = [
  {
    name: "GDG Pune",
    organizer: "Google Developer Group Pune",
    city: "Pune",
    website: "https://gdg.community.dev/gdg-pune/",
  },
  {
    name: "GDG Mumbai",
    organizer: "Google Developer Group Mumbai",
    city: "Mumbai",
    website: "https://gdg.community.dev/gdg-mumbai/",
  },
  {
    name: "AWS User Group Pune",
    organizer: "AWS Community Pune",
    city: "Pune",
    website: "https://www.meetup.com/",
  },
  {
    name: "CNCF & Kubernetes Community",
    organizer: "CNCF Chapters",
    city: "Global / Regional",
    website: "https://community.cncf.io/",
  },
  {
    name: "Python User Groups",
    organizer: "Regional Python Meetups",
    city: "Global / Regional",
    website: "https://www.meetup.com/",
  },
] as const;
