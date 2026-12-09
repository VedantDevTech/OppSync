export const INTERNSHIP_SECTIONS = [
  { id: "overview", label: "Internship Overview" },
  { id: "career-sources", label: "My Career Sources" },
  { id: "ai-discovery", label: "AI Internship Discovery" },
  { id: "social-discovery", label: "Social Media Discovery" },
  { id: "eligibility-matching", label: "Eligibility & Skill Matching" },
  { id: "applications", label: "Application Tracker" },
  { id: "target-companies", label: "Target Companies" },
  { id: "history", label: "Discovery History" },
] as const;

export const INTERNSHIP_ROLE_OPTIONS = [
  "Software Engineering",
  "Data Analytics",
  "Data Science",
  "AI & Machine Learning",
  "Cloud Computing",
  "DevOps",
  "Cybersecurity",
  "Backend Development",
  "Frontend Development",
  "Full Stack Development",
  "Data Engineering",
  "Research",
  "Product Management",
] as const;

export const SUGGESTED_WATCHLIST_COMPANIES = [
  {
    group: "Major Technology Companies",
    companies: [
      { name: "Google", officialWebsite: "https://about.google", careerWebsite: "https://www.google.com/about/careers/applications/" },
      { name: "Microsoft", officialWebsite: "https://microsoft.com", careerWebsite: "https://careers.microsoft.com" },
      { name: "Amazon", officialWebsite: "https://aboutamazon.com", careerWebsite: "https://www.amazon.jobs" },
      { name: "Apple", officialWebsite: "https://apple.com", careerWebsite: "https://jobs.apple.com" },
      { name: "NVIDIA", officialWebsite: "https://nvidia.com", careerWebsite: "https://www.nvidia.com/en-us/about-nvidia/careers/" },
      { name: "Adobe", officialWebsite: "https://adobe.com", careerWebsite: "https://careers.adobe.com" },
      { name: "Salesforce", officialWebsite: "https://salesforce.com", careerWebsite: "https://careers.salesforce.com" },
      { name: "Atlassian", officialWebsite: "https://atlassian.com", careerWebsite: "https://www.atlassian.com/company/careers" },
    ],
  },
  {
    group: "Financial Technology & Global",
    companies: [
      { name: "Goldman Sachs", officialWebsite: "https://goldmansachs.com", careerWebsite: "https://www.goldmansachs.com/careers" },
      { name: "JPMorgan Chase", officialWebsite: "https://jpmorganchase.com", careerWebsite: "https://careers.jpmorgan.com" },
      { name: "Visa", officialWebsite: "https://visa.com", careerWebsite: "https://usa.visa.com/careers.html" },
      { name: "Bloomberg", officialWebsite: "https://bloomberg.com", careerWebsite: "https://www.bloomberg.com/company/careers/" },
      { name: "Uber", officialWebsite: "https://uber.com", careerWebsite: "https://www.uber.com/us/en/careers/" },
    ],
  },
  {
    group: "Indian Technology & Startups",
    companies: [
      { name: "Flipkart", officialWebsite: "https://flipkart.com", careerWebsite: "https://www.flipkartcareers.com" },
      { name: "Razorpay", officialWebsite: "https://razorpay.com", careerWebsite: "https://razorpay.com/jobs/" },
      { name: "PhonePe", officialWebsite: "https://phonepe.com", careerWebsite: "https://www.phonepe.com/careers/" },
      { name: "Zoho", officialWebsite: "https://zoho.com", careerWebsite: "https://www.zoho.com/careers/" },
      { name: "Freshworks", officialWebsite: "https://freshworks.com", careerWebsite: "https://www.freshworks.com/company/careers/" },
    ],
  },
  {
    group: "Research & Academic Organizations",
    companies: [
      { name: "IISc Bengaluru", officialWebsite: "https://iisc.ac.in", careerWebsite: "https://iisc.ac.in" },
      { name: "IIT Bombay", officialWebsite: "https://iitb.ac.in", careerWebsite: "https://www.iitb.ac.in" },
      { name: "MITACS / Global Research", officialWebsite: "https://www.mitacs.ca", careerWebsite: "https://www.mitacs.ca/our-programs/globalink-research-internship-students" },
    ],
  },
] as const;

export const RELEVANCE_SCORING_WEIGHTS = {
  requiredSkillWeight: 35,
  preferredSkillWeight: 15,
  roleMatchWeight: 25,
  locationMatchWeight: 15,
  targetCompanyWeight: 10,
} as const;
