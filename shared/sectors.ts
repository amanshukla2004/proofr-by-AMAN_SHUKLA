// The fixed sector list (same ids as pipeline/score.py).
export const SECTORS: { id: string; label: string }[] = [
  { id: "ai-ml", label: "AI / ML" },
  { id: "fintech", label: "Fintech" },
  { id: "saas-b2b", label: "B2B SaaS" },
  { id: "devtools", label: "Dev tools & infra" },
  { id: "ecommerce-d2c", label: "Commerce & D2C" },
  { id: "consumer-social", label: "Consumer & social" },
  { id: "edtech", label: "Education" },
  { id: "healthtech", label: "Health" },
  { id: "climate-energy", label: "Climate & energy" },
  { id: "mobility-logistics", label: "Mobility & logistics" },
  { id: "gaming-media", label: "Gaming & media" },
  { id: "hrtech-careers", label: "HR & careers" },
  { id: "deeptech-hardware", label: "Deep tech & hardware" },
  { id: "agritech", label: "Agritech" },
  { id: "web3", label: "Web3" },
  { id: "other", label: "Other" },
];
export const SECTOR_IDS = SECTORS.map((s) => s.id);
export const sectorLabel = (id: string) => SECTORS.find((s) => s.id === id)?.label ?? id;
export const TECH_HEAVY = new Set(["ai-ml", "devtools", "fintech", "saas-b2b", "deeptech-hardware"]);

export const ROLES: { id: string; label: string; technical: boolean }[] = [
  { id: "frontend", label: "Frontend", technical: true },
  { id: "backend", label: "Backend", technical: true },
  { id: "fullstack", label: "Full-stack", technical: true },
  { id: "ml", label: "ML / AI", technical: true },
  { id: "data", label: "Data", technical: true },
  { id: "product", label: "Product", technical: false },
  { id: "design", label: "Design", technical: false },
  { id: "growth", label: "Growth & marketing", technical: false },
  { id: "ops", label: "Operations", technical: false },
];
export const roleLabel = (id: string) => ROLES.find((r) => r.id === id)?.label ?? id;

export const CITIES = ["Bengaluru", "Delhi NCR", "Mumbai", "Pune", "Hyderabad", "Chennai", "Remote", "Any"];

export const LOOKING_FOR = [
  { id: "internship", label: "An internship" },
  { id: "full-time", label: "A full-time role" },
  { id: "founding", label: "A founding-team role" },
  { id: "advice", label: "Advice & a conversation" },
] as const;

export const STAGES = [
  { id: "tiny", label: "Tiny team (1–10)" },
  { id: "early", label: "Early (seed – Series A)" },
  { id: "growth", label: "Growth stage" },
  { id: "any", label: "No preference" },
] as const;
