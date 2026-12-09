export const USER_ROLES = {
  STUDENT: 'STUDENT',
  COORDINATOR: 'COORDINATOR',
  ADMIN: 'ADMIN',
};

export const APPLICATION_STATUSES = [
  'SAVED',
  'PLANNING_TO_APPLY',
  'APPLIED',
  'APPLICATION_VIEWED',
  'SHORTLISTED',
  'ONLINE_ASSESSMENT',
  'TECHNICAL_INTERVIEW',
  'HR_INTERVIEW',
  'FINAL_INTERVIEW',
  'OFFER_RECEIVED',
  'OFFER_ACCEPTED',
  'OFFER_DECLINED',
  'REJECTED',
  'WITHDRAWN',
];

export const APPLICATION_STATUS_META = {
  SAVED: { label: 'Saved', group: 'saved', color: 'slate', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700' },
  PLANNING_TO_APPLY: { label: 'Planning to Apply', group: 'saved', color: 'slate', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700' },
  APPLIED: { label: 'Applied', group: 'applied', color: 'blue', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70' },
  APPLICATION_VIEWED: { label: 'Application Viewed', group: 'applied', color: 'blue', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70' },
  SHORTLISTED: { label: 'Shortlisted', group: 'interview', color: 'indigo', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/70' },
  ONLINE_ASSESSMENT: { label: 'Online Assessment', group: 'assessment', color: 'amber', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70' },
  TECHNICAL_INTERVIEW: { label: 'Technical Interview', group: 'interview', color: 'purple', badgeClass: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800/70' },
  HR_INTERVIEW: { label: 'HR Interview', group: 'interview', color: 'purple', badgeClass: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/70' },
  FINAL_INTERVIEW: { label: 'Final Interview', group: 'interview', color: 'purple', badgeClass: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200 dark:bg-fuchsia-950/60 dark:text-fuchsia-300 dark:border-fuchsia-800/70' },
  OFFER_RECEIVED: { label: 'Offer Received', group: 'offer', color: 'green', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70' },
  OFFER_ACCEPTED: { label: 'Offer Accepted', group: 'offer', color: 'green', badgeClass: 'bg-green-50 text-green-800 border-green-200 dark:bg-green-950/60 dark:text-green-300 dark:border-green-800/70' },
  OFFER_DECLINED: { label: 'Offer Declined', group: 'closed', color: 'slate', badgeClass: 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700' },
  REJECTED: { label: 'Rejected', group: 'rejected', color: 'red', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70' },
  WITHDRAWN: { label: 'Withdrawn', group: 'closed', color: 'slate', badgeClass: 'bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700' },
};

export const DSA_TOPICS = [
  'Arrays',
  'Strings',
  'Linked Lists',
  'Stack and Queue',
  'Hashing',
  'Recursion',
  'Backtracking',
  'Binary Search',
  'Sorting',
  'Trees',
  'Binary Search Trees',
  'Graphs',
  'Greedy Algorithms',
  'Dynamic Programming',
  'Heaps',
  'Tries',
  'Sliding Window',
  'Two Pointers',
  'Bit Manipulation',
];

export const CODING_PLATFORMS = [
  { id: 'LEETCODE', name: 'LeetCode', baseUrl: 'https://leetcode.com/u/', syncMode: 'MANUAL_OR_PUBLIC', supportsOfficialApi: false },
  { id: 'CODEFORCES', name: 'Codeforces', baseUrl: 'https://codeforces.com/profile/', syncMode: 'OFFICIAL_API', supportsOfficialApi: true },
  { id: 'CODECHEF', name: 'CodeChef', baseUrl: 'https://www.codechef.com/users/', syncMode: 'MANUAL', supportsOfficialApi: false },
  { id: 'HACKERRANK', name: 'HackerRank', baseUrl: 'https://www.hackerrank.com/profile/', syncMode: 'MANUAL', supportsOfficialApi: false },
  { id: 'GEEKSFORGEEKS', name: 'GeeksforGeeks', baseUrl: 'https://www.geeksforgeeks.org/user/', syncMode: 'MANUAL', supportsOfficialApi: false },
  { id: 'HACKEREARTH', name: 'HackerEarth', baseUrl: 'https://www.hackerearth.com/@', syncMode: 'MANUAL', supportsOfficialApi: false },
  { id: 'INTERVIEWBIT', name: 'InterviewBit', baseUrl: 'https://www.interviewbit.com/profile/', syncMode: 'MANUAL', supportsOfficialApi: false },
  { id: 'CODE360', name: 'Coding Ninjas / Code360', baseUrl: 'https://www.naukri.com/code360/profile/', syncMode: 'MANUAL', supportsOfficialApi: false },
  { id: 'ATCODER', name: 'AtCoder', baseUrl: 'https://atcoder.jp/users/', syncMode: 'MANUAL', supportsOfficialApi: false },
];

export const CAREER_TRACKS = [
  { id: 'FRONTEND_DEVELOPER', name: 'Frontend Developer', coreSkills: ['HTML/CSS', 'JavaScript', 'React', 'Next.js', 'Tailwind CSS', 'Accessibility', 'Web Performance', 'Testing'] },
  { id: 'BACKEND_DEVELOPER', name: 'Backend Developer', coreSkills: ['Node.js', 'Java', 'PostgreSQL', 'Redis', 'REST APIs', 'Authentication', 'System Design', 'Docker'] },
  { id: 'FULLSTACK_DEVELOPER', name: 'Full-Stack Developer', coreSkills: ['JavaScript', 'React', 'Next.js', 'Node.js', 'PostgreSQL', 'Prisma', 'REST APIs', 'CI/CD'] },
  { id: 'SDE', name: 'Software Development Engineer', coreSkills: ['DSA', 'OOP', 'OS', 'DBMS', 'Computer Networks', 'System Design', 'Java/C++/Python', 'Git'] },
  { id: 'DATA_ANALYST', name: 'Data Analyst', coreSkills: ['SQL', 'Python', 'Excel', 'Tableau/Power BI', 'Statistics', 'Data Cleaning', 'A/B Testing', 'Storytelling'] },
  { id: 'DATA_SCIENTIST', name: 'Data Scientist', coreSkills: ['Python', 'SQL', 'Pandas', 'Scikit-Learn', 'Statistics', 'Probability', 'Feature Engineering', 'Experimentation'] },
  { id: 'AI_ML_ENGINEER', name: 'AI/ML Engineer', coreSkills: ['Python', 'PyTorch', 'Transformers', 'LLMs', 'RAG', 'Evaluation', 'MLOps', 'FastAPI'] },
  { id: 'CYBERSECURITY_ENGINEER', name: 'Cybersecurity Engineer', coreSkills: ['Networking', 'OWASP Top 10', 'Linux', 'IAM', 'Cryptography', 'Threat Modeling', 'AppSec', 'SIEM'] },
  { id: 'DEVOPS_ENGINEER', name: 'DevOps Engineer', coreSkills: ['Linux', 'Docker', 'Kubernetes', 'GitHub Actions', 'Terraform', 'Monitoring', 'AWS', 'Networking'] },
  { id: 'CLOUD_ENGINEER', name: 'Cloud Engineer', coreSkills: ['AWS/GCP/Azure', 'IAM', 'VPC Networking', 'Serverless', 'Containers', 'IaC', 'Observability', 'Security'] },
  { id: 'MOBILE_DEVELOPER', name: 'Mobile Application Developer', coreSkills: ['React Native/Flutter', 'Kotlin/Swift', 'State Management', 'Offline Sync', 'REST/GraphQL', 'App Store Release'] },
];

export const INTERVIEW_QUESTION_CATEGORIES = [
  'DSA',
  'DBMS',
  'Operating Systems',
  'Computer Networks',
  'OOP',
  'System Design',
  'Java',
  'JavaScript',
  'React',
  'Next.js',
  'Node.js',
  'SQL',
  'Aptitude',
  'HR',
  'Behavioral',
];

export const REFERRAL_STATUSES = [
  'NOT_CONTACTED',
  'CONTACTED',
  'RESPONSE_RECEIVED',
  'REFERRAL_REQUESTED',
  'REFERRAL_RECEIVED',
  'FOLLOW_UP_REQUIRED',
  'CLOSED',
];

export const INTEGRATION_STATES = {
  CONNECTED: 'CONNECTED',
  DISCONNECTED: 'DISCONNECTED',
  SYNCING: 'SYNCING',
  SYNC_FAILED: 'SYNC_FAILED',
  AUTH_EXPIRED: 'AUTH_EXPIRED',
  REAUTH_REQUIRED: 'REAUTH_REQUIRED',
  MANUAL_PROFILE: 'MANUAL_PROFILE',
  NOT_CONFIGURED: 'NOT_CONFIGURED',
};

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';
export const DEFAULT_CURRENCY = 'INR';
export const DEFAULT_LOCALE = 'en-IN';
