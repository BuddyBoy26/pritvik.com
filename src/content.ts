// ALL site copy, data and settings live in this one file (plus data/research.json).
// Nothing here has been verified yet: edit freely; layout and 3D adapt automatically.
// Entries marked `verify: true` came from a CV line the records could not confirm.

import research from './data/research.json';

export type Link = { label: string; href: string };
export type Project = {
  id: string;
  name: string;
  kicker: string;          // one short line above the name
  summary: string;         // 1-2 sentences
  points: string[];        // 2-4 short facts
  stack: string[];
  status: string;
  links: Link[];           // leave empty for private or client work
  tower: 'spire' | 'stepped' | 'blade' | 'crown' | 'needle' | 'block';
  verify?: boolean;
};
export type ResearchItem = {
  track: string; group: string; code: string; title: string;
  finding: string; status: 'Done' | 'Partial'; note: string; feature: boolean;
};

export const site = {
  title: 'Pritvik — builder, founder of DawnCore',
  description:
    'Pritvik Premkumar Shanmuga: founder of DawnCore, IIT Kharagpur dual-degree student, builder of AI systems, quant research and 187 research projects.',
  url: 'https://pritvik.com',
  name: 'Pritvik',
  fullName: 'Pritvik Premkumar Shanmuga',
  callsign: 'PPS-01',
  // Contact form. FormSubmit sends each entry to this inbox; the very first entry triggers a
  // one-time activation email to that inbox. After activating, you can swap the address for
  // the random alias FormSubmit gives you so the address is not in the page source.
  formEndpoint: 'https://formsubmit.co/ajax/pritvikps26@gmail.com',
  // Photo-real city: Google Photorealistic 3D Tiles through Cesium ion (free plan = personal, non-commercial).
  // The Cesium ion token is read at build time from VITE_ION_TOKEN (put it in .env.local, which git ignores).
  // Without a token the site uses the built-in open-data city instead.
  ionAsset: '2275207',
  social: [
    { label: 'GitHub', href: 'https://github.com/BuddyBoy26' },
    // { label: 'LinkedIn', href: 'https://www.linkedin.com/in/<your-handle>' },
  ] as Link[],
};

export const hero = {
  eyebrow: 'Systems online · Dubai / Kharagpur',
  lines: ['I build', 'systems that', 'run companies.'],
  intro:
    'Founder of DawnCore, an AI operating system for growing businesses. Dual-degree engineer at IIT Kharagpur. 187 research projects across company world models, commodity derivatives and carbon markets.',
  stats: [
    { value: '187', label: 'research projects' },
    { value: '33', label: 'DawnCore modules' },
    { value: '3,000+', label: 'automated tests' },
  ],
  hint: 'Scroll to fly',
};

// Big landmarks on the flight path.
export const featured: Project[] = [
  {
    id: 'dawncore',
    name: 'DawnCore',
    kicker: 'Founder · 2026 → now',
    summary:
      'An AI operating system for GCC businesses with 25 to 200 staff: one platform that runs sales, finance, operations and people, with an assistant and AI roles that work from the company’s own records.',
    points: [
      '33 modules on one core: CRM, invoices, cash flow, payroll, compliance, tasks, reports',
      'A digital twin of the company and an assistant that answers only from data the user may see',
      'Tally and GPS connectors, approvals, audit trail, per-company AI controls',
      '3,000+ automated tests; preparing for first customers',
    ],
    stack: ['Python', 'FastAPI', 'PostgreSQL', 'Next.js', 'Celery', 'Gemini / Claude'],
    status: 'Building · not yet live',
    links: [{ label: 'dawncore.pritvik.com', href: 'https://dawncore.pritvik.com' }],
    tower: 'spire',
  },
  {
    id: 'claire',
    name: 'Claire',
    kicker: 'Personal AI · 2026',
    summary:
      'My own assistant: tasks, reminders and file search that follow me between laptop and phone, built on Gemini.',
    points: [
      'Tasks and reminders that ring on any device',
      'Searches files across laptop and phone and relays them',
      'Runs on my own laptop',
    ],
    stack: ['FastAPI', 'Next.js', 'PostgreSQL', 'Gemini'],
    status: 'Working v0',
    links: [],
    tower: 'crown',
  },
];

// Second row of landmarks.
export const builds: Project[] = [
  {
    id: 'openoption',
    name: 'OpenOption',
    kicker: 'Quant research platform',
    summary:
      'Options research in one app: Black-Scholes pricing and Greeks, an implied-volatility surface, machine-learning and GARCH volatility forecasts and regime-filtered strategies.',
    points: ['Two numerical pricing methods across four modules', 'Random forest and XGBoost volatility forecasts', 'Three-regime market classification, five analytical views'],
    stack: ['Python', 'XGBoost', 'arch', 'Streamlit'],
    status: 'Open source',
    links: [{ label: 'Code', href: 'https://github.com/BuddyBoy26/OpenOption' }],
    tower: 'blade',
  },
  {
    id: 'veritas',
    name: 'Veritas',
    kicker: 'Financial news intelligence',
    summary:
      'Scores news sentiment on 110+ NYSE stocks across 11 sectors with FinBERT, and finds sector look-alikes by market data.',
    points: ['Async news pipeline across three feeds', 'Local FinBERT inference, three sentiment classes', 'SQLite similarity engine for sector peers'],
    stack: ['Python', 'FinBERT', 'SQLite', 'Streamlit'],
    status: 'Open source',
    links: [{ label: 'Code', href: 'https://github.com/BuddyBoy26/veritas' }],
    tower: 'stepped',
  },
  {
    id: 'eigenarb',
    name: 'EigenArb',
    kicker: 'Statistical arbitrage',
    summary:
      'Statistical-arbitrage research: cointegration screening, pair backtests, walk-forward testing and machine-learning ranking of pairs.',
    points: ['Cointegration screens across a universe', 'Walk-forward tests to avoid look-ahead', 'ML ranking of candidate pairs'],
    stack: ['Python', 'statsmodels', 'scikit-learn'],
    status: 'Open source',
    links: [{ label: 'Code', href: 'https://github.com/BuddyBoy26/EigenArb' }],
    tower: 'needle',
  },
  {
    id: 'esp32',
    name: 'ESP32 sensor network',
    kicker: 'Research · IIT Kharagpur CS',
    summary:
      'A wireless network of ESP32 boards with accelerometers feeding a Raspberry Pi 5, with C++ firmware and a live API for the readings.',
    points: ['C++ firmware with SPI links, NTP time sync and bit-packed samples', 'FastAPI service exposing readings for live dashboards', 'PostgreSQL storage for time-series retrieval'],
    stack: ['C++', 'ESP32', 'Raspberry Pi', 'FastAPI', 'PostgreSQL'],
    status: 'Research internship · 2025',
    links: [],
    tower: 'block',
  },
  {
    id: 'cdc',
    name: 'CDC Companion',
    kicker: 'Campus platform · with Tejal',
    summary:
      'A CV review portal for IIT Kharagpur students preparing for campus internships, built with the Communique team.',
    points: ['Reviewers and students matched in one portal', 'Used during the internship season', 'Built and tested end to end'],
    stack: ['React', 'Node', 'PostgreSQL'],
    status: 'Live in 2025',
    links: [],
    tower: 'stepped',
    verify: true,
  },
  {
    id: 'toms',
    name: 'TOMS',
    kicker: 'Client system · KK Abbas LLC',
    summary:
      'A tender, order and guarantee management system for an engineering contractor, with a 14-rule reminder engine and per-user task tracking.',
    points: ['24 tables, 350+ fields', 'Automated delay and penalty calculations', 'Backups, JWT sign-in and split-panel dashboards'],
    stack: ['FastAPI', 'Next.js', 'SQLAlchemy', 'PostgreSQL'],
    status: 'In client use',
    links: [],
    tower: 'crown',
  },
];

// Smaller entries, shown as a list (no landmark).
export const more: Project[] = [
  {
    id: 'graphnexus', name: 'GraphNexus', kicker: 'Systems', tower: 'block',
    summary: 'A graph database in C++ with block storage, indexes and SNAP graph analytics, plus a web viewer.',
    points: [], stack: ['C++'], status: '2026', links: [],
  },
  {
    id: 'chesspp', name: 'Chess++', kicker: 'Systems', tower: 'block',
    summary: 'A terminal chess engine in C++ with legal-move checking, a chess clock with increments and PGN export.',
    points: [], stack: ['C++', 'STL'], status: '2026', links: [],
  },
  {
    id: 'gmun', name: 'GMUN website', kicker: 'Team build · Communique', tower: 'block',
    summary: 'Website for the 3rd Global Model United Nations at IIT Kharagpur, and its campus-ambassador sign-up site.',
    points: [], stack: ['React'], status: '2024–25',
    links: [{ label: 'Code', href: 'https://github.com/GMUN-IITKGP/GMUN-24-25' }],
  },
  {
    id: 'scrapo', name: 'Scrapo', kicker: 'Fintech internship · Dhruva Capital', tower: 'block',
    summary: 'A marketplace and analytics dashboard for recycled plastics, with live stock alerts and payments.',
    points: [], stack: ['Next.js', 'Express', 'Prisma', 'Socket.IO'], status: '2025', links: [],
  },
  {
    id: 'horizons', name: 'Horizons', kicker: 'Early project', tower: 'block',
    summary: 'Control slides and CAD views with hand gestures through a webcam.',
    points: [], stack: ['Python', 'OpenCV'], status: '2023',
    links: [{ label: 'Code', href: 'https://github.com/BuddyBoy26/Horizons' }],
  },
];

export const experience = [
  { role: 'Founder', org: 'DawnCore', when: '2026 → now', line: 'Building an AI operating system for growing businesses in the Gulf.' },
  { role: 'Research Intern', org: 'Dept. of Computer Science, IIT Kharagpur', when: 'Apr – Jul 2025', line: 'Wireless ESP32 sensor network and its data pipeline.' },
  { role: 'Fintech Intern', org: 'Dhruva Capital', when: 'Apr – Jul 2025', line: 'Built Scrapo, a recycled-plastics marketplace and dashboard.' },
  { role: 'Software Development Intern', org: 'KK Abbas LLC', when: 'Dec 2024 – Mar 2025', line: 'Built TOMS, their tender and order management system.' },
];

export const researchIntro = {
  title: '187 research projects',
  lead:
    'Two programmes, run end to end with tests, reports and dashboards: 66 on AI world models of companies, 121 on commodity derivatives and carbon credits. Each finding below is the corrected wording after review, including the results that came out negative.',
  caveat:
    'Most company data is simulated; finance projects use real filings and earnings calls, and real-data projects name their source in the report. Partial projects say what is missing.',
  tracks: [
    { name: 'AI for Companies', count: 66, line: 'Simulated companies, forecasting, decisions, markets and finance.' },
    { name: 'Commodities and Carbon', count: 121, line: 'Pricing, hedging, carbon credits, allowances and policy.' },
  ],
};
export const researchItems = research as ResearchItem[];

export const achievements = [
  { big: 'IIT KGP', title: 'Dual degree, IIT Kharagpur', line: 'B.Tech (Hons) Manufacturing Science and Engineering + M.Tech Industrial Engineering and Management, class of 2028.' },
  { big: '500+', title: 'Global Model UN, 3rd edition', line: 'Organised it as Governor of Communique, Technology Students’ Gymkhana, and raised INR 2.5 lakh+ in corporate deals.' },
  { big: '743', title: 'General Secretary, Azad Hall', line: 'Ran the mess for 743 students on a INR 1.6 crore semester budget; online library tracking cut asset loss by 42%.' },
  { big: '2nd · 3rd', title: 'General Championship', line: 'Placed 2nd and 3rd in the IIT Kharagpur General Championship; represented Azad Hall in OpenSoft and data competitions.' },
  { big: '1.5K+', title: 'CV Review Portal', line: 'Built and tested the portal that helped students prepare for campus internships.', verify: true },
  { big: 'NCC', title: 'National Cadet Corps', line: 'Two years of firing drills and volunteer work across Kharagpur.' },
  { big: '95%+', title: 'CBSE boards', line: '95.8% in Class 10 and 95.0% in Class 12.' },
  { big: 'Certs', title: 'Certifications', line: 'Akuna Capital Options 101; Machine Learning Specialization (DeepLearning.AI).' },
];

export const skills = {
  Languages: ['Python', 'TypeScript', 'C++', 'C', 'SQL', 'JavaScript'],
  Building: ['FastAPI', 'Next.js', 'React', 'SQLAlchemy', 'Alembic', 'Celery', 'three.js'],
  'Data & ML': ['PyTorch', 'scikit-learn', 'XGBoost', 'Hugging Face', 'LangChain', 'Pandas'],
  Infra: ['PostgreSQL', 'Redis', 'Docker', 'AWS', 'GitHub Actions'],
};

export const contact = {
  title: 'Land here.',
  lead: 'Building something, hiring, investing or just curious? Send a message and it reaches my inbox.',
  topics: ['Work together', 'DawnCore', 'Research', 'Hiring', 'Something else'],
  success: 'Message received. I will get back to you soon.',
  failure: 'That did not go through. Please try again in a minute.',
};

export const footer = {
  line: 'Designed and built from scratch. Original city, no real buildings were harmed.',
};
