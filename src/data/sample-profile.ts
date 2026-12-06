import type { Profile } from "../../shared/types";

// A fictional student, made up for the demo. IIT Delhi and Microsoft were chosen because they are the most common
// college and employer among founders in our database, so a reviewer sees genuine, sourced overlaps.
const resumeText = `AARAV MEHTA
New Delhi, India · aarav.mehta@example.com · github.com/aarav-builds

EDUCATION
Indian Institute of Technology Delhi, B.Tech in Computer Science and Engineering, 2022 – 2026
CGPA 8.4 / 10

EXPERIENCE
Microsoft, Software Engineering Intern, May 2025 – July 2025
Built an internal dashboard in React and TypeScript that cut weekly reporting time for the Azure billing team.

PROJECTS
Ledgerly: an open-source app that reconciles UPI payments for student clubs, used by 40 clubs at IIT Delhi. React, Node.js, PostgreSQL.
Askdocs: a retrieval-based Q&A bot over course notes using Python and LLM APIs.

SKILLS
TypeScript, React, Node.js, Python, PostgreSQL, Docker, LLM APIs

INTERESTS
Fintech infrastructure, applied AI, developer tools`;

export const SAMPLE_PROFILE: Profile = {
  version: 1,
  source: "sample",
  name: "Aarav Mehta",
  email: "aarav.mehta@example.com",
  location: "New Delhi, India",
  headline: "CS student at IIT Delhi who builds full-stack fintech tools",
  links: { github: "https://github.com/aarav-builds" },
  education: [{
    id: "e1", institution: "IIT Delhi", degree: "B.Tech", field: "Computer Science", end_year: 2026,
    evidence: "Indian Institute of Technology Delhi, B.Tech in Computer Science and Engineering, 2022 – 2026",
  }],
  experience: [{
    id: "x1", company: "Microsoft", title: "Software Engineering Intern", start: "2025-05", end: "2025-07",
    summary: "built an internal React dashboard for the Azure billing team",
    evidence: "Microsoft, Software Engineering Intern, May 2025 – July 2025",
  }],
  projects: [
    { id: "pr1", name: "Ledgerly", description: "an open-source app that reconciles UPI payments for student clubs, used by 40 clubs at IIT Delhi",
      tech: ["React", "Node.js", "PostgreSQL"], evidence: "Ledgerly: an open-source app that reconciles UPI payments for student clubs" },
    { id: "pr2", name: "Askdocs", description: "a retrieval-based Q&A bot over course notes", tech: ["Python", "LLM APIs"],
      evidence: "Askdocs: a retrieval-based Q&A bot over course notes" },
  ],
  skills: ["TypeScript", "React", "Node.js", "Python", "PostgreSQL", "Docker", "LLM APIs"],
  interests: ["fintech", "ai-ml", "devtools"],
  answers: {
    lookingFor: "internship",
    roles: ["fullstack", "ml"],
    sectorsYes: ["fintech", "ai-ml"],
    sectorsNo: [],
    stage: "early",
    locations: ["Bengaluru", "Delhi NCR", "Remote"],
    proudProject: "Ledgerly, an open-source app that reconciles UPI payments for student clubs, used by 40 clubs at IIT Delhi",
    availability: "May–July 2026",
  },
  resumeText,
  updatedAt: new Date(0).toISOString(),
};
