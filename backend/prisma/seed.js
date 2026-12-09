import { PrismaClient } from '@prisma/client';
import { hashPassword } from 'better-auth/crypto';

const prisma = new PrismaClient();

async function upsertDemoUser({ id, email, name, role, passwordHash, onboardingCompleted = true }) {
  const user = await prisma.user.upsert({
    where: { email },
    update: { name, role, emailVerified: true, onboardingCompleted },
    create: {
      id,
      email,
      name,
      role,
      emailVerified: true,
      onboardingCompleted,
    },
  });

  await prisma.account.upsert({
    where: {
      providerId_accountId: {
        providerId: 'credential',
        accountId: user.id,
      },
    },
    update: { password: passwordHash },
    create: {
      providerId: 'credential',
      accountId: user.id,
      userId: user.id,
      password: passwordHash,
    },
  });

  await prisma.userPreference.upsert({
    where: { userId: user.id },
    update: {},
    create: {
      userId: user.id,
      timezone: 'Asia/Kolkata',
      locale: 'en-IN',
      currency: 'INR',
      theme: 'system',
    },
  });

  return user;
}

const CURATED_DSA_PROBLEMS = [
  { id: 'dsa-arrays-1', title: 'Two Sum & Index Pair Lookup', topic: 'Arrays', difficulty: 'EASY', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/two-sum/' },
  { id: 'dsa-arrays-2', title: 'Maximum Subarray Sum (Kadane)', topic: 'Arrays', difficulty: 'MEDIUM', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/maximum-subarray/' },
  { id: 'dsa-strings-1', title: 'Longest Substring Without Repeating Characters', topic: 'Strings', difficulty: 'MEDIUM', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/longest-substring-without-repeating-characters/' },
  { id: 'dsa-ll-1', title: 'Reverse Linked List & Cycle Detection', topic: 'Linked Lists', difficulty: 'EASY', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/reverse-linked-list/' },
  { id: 'dsa-stack-1', title: 'Valid Parentheses & Monotonic Stack', topic: 'Stack and Queue', difficulty: 'EASY', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/valid-parentheses/' },
  { id: 'dsa-hash-1', title: 'Group Anagrams by Frequency Signature', topic: 'Hashing', difficulty: 'MEDIUM', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/group-anagrams/' },
  { id: 'dsa-rec-1', title: 'Generate All Subsets & Permutations', topic: 'Recursion', difficulty: 'MEDIUM', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/subsets/' },
  { id: 'dsa-bt-1', title: 'N-Queens Constraint Placement', topic: 'Backtracking', difficulty: 'HARD', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/n-queens/' },
  { id: 'dsa-bs-1', title: 'Search in Rotated Sorted Array', topic: 'Binary Search', difficulty: 'MEDIUM', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/search-in-rotated-sorted-array/' },
  { id: 'dsa-sort-1', title: 'Merge Intervals & Custom Comparators', topic: 'Sorting', difficulty: 'MEDIUM', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/merge-intervals/' },
  { id: 'dsa-trees-1', title: 'Binary Tree Level Order Traversal', topic: 'Trees', difficulty: 'MEDIUM', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/binary-tree-level-order-traversal/' },
  { id: 'dsa-bst-1', title: 'Validate Binary Search Tree & Kth Smallest', topic: 'Binary Search Trees', difficulty: 'MEDIUM', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/validate-binary-search-tree/' },
  { id: 'dsa-graph-1', title: 'Course Schedule Topological Sort', topic: 'Graphs', difficulty: 'MEDIUM', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/course-schedule/' },
  { id: 'dsa-greedy-1', title: 'Minimum Platforms / Activity Selection', topic: 'Greedy Algorithms', difficulty: 'MEDIUM', platform: 'GEEKSFORGEEKS', problemUrl: 'https://www.geeksforgeeks.org/problems/minimum-platforms-1587115620/1' },
  { id: 'dsa-dp-1', title: '0/1 Knapsack & Longest Increasing Subsequence', topic: 'Dynamic Programming', difficulty: 'MEDIUM', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/longest-increasing-subsequence/' },
  { id: 'dsa-heap-1', title: 'Merge K Sorted Lists with Min-Heap', topic: 'Heaps', difficulty: 'HARD', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/merge-k-sorted-lists/' },
  { id: 'dsa-trie-1', title: 'Implement Trie (Prefix Tree)', topic: 'Tries', difficulty: 'MEDIUM', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/implement-trie-prefix-tree/' },
  { id: 'dsa-sw-1', title: 'Minimum Window Substring', topic: 'Sliding Window', difficulty: 'HARD', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/minimum-window-substring/' },
  { id: 'dsa-tp-1', title: 'Container With Most Water', topic: 'Two Pointers', difficulty: 'MEDIUM', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/container-with-most-water/' },
  { id: 'dsa-bit-1', title: 'Single Number & XOR Bit Manipulation', topic: 'Bit Manipulation', difficulty: 'EASY', platform: 'LEETCODE', problemUrl: 'https://leetcode.com/problems/single-number/' },
];

const CURATED_INTERVIEW_QUESTIONS = [
  { id: 'iq-dsa-1', category: 'DSA', difficulty: 'MEDIUM', question: 'Explain how a LRU Cache achieves O(1) get and put operations.', keyPoints: ['HashMap for O(1) lookup', 'Doubly linked list for O(1) eviction/move-to-head', 'Thread-safety considerations'] },
  { id: 'iq-dbms-1', category: 'DBMS', difficulty: 'MEDIUM', question: 'Compare B-Tree and Hash indexes in PostgreSQL and explain when composite index column order matters.', keyPoints: ['Leftmost prefix rule', 'Range queries vs equality', 'Selectivity and index-only scans'] },
  { id: 'iq-os-1', category: 'Operating Systems', difficulty: 'MEDIUM', question: 'What is the difference between a process, a thread, and a coroutine? How does virtual memory paging work?', keyPoints: ['Shared vs isolated address space', 'Context switch overhead', 'TLB, page tables, page faults'] },
  { id: 'iq-cn-1', category: 'Computer Networks', difficulty: 'MEDIUM', question: 'Walk through what happens from typing a URL in a browser to receiving an HTTPS response.', keyPoints: ['DNS resolution', 'TCP 3-way handshake', 'TLS 1.3 handshake', 'HTTP request/response & caching'] },
  { id: 'iq-oop-1', category: 'OOP', difficulty: 'EASY', question: 'Explain SOLID principles with practical backend examples.', keyPoints: ['Single Responsibility', 'Open/Closed', 'Liskov Substitution', 'Interface Segregation', 'Dependency Inversion'] },
  { id: 'iq-sd-1', category: 'System Design', difficulty: 'HARD', question: 'Design a rate-limited notification and reminder service that guarantees no duplicate deliveries.', keyPoints: ['Idempotency keys', 'Sliding window Redis rate limiting', 'Dead-letter queues & retries', 'At-least-once + dedupe'] },
  { id: 'iq-java-1', category: 'Java', difficulty: 'MEDIUM', question: 'How does ConcurrentHashMap achieve high concurrency compared to synchronized HashMap?', keyPoints: ['CAS & bucket-level locking', 'No global lock on reads', 'Volatile memory visibility'] },
  { id: 'iq-js-1', category: 'JavaScript', difficulty: 'MEDIUM', question: 'Explain the Node.js and browser event loop: microtasks vs macrotasks.', keyPoints: ['Call stack', 'Promise callbacks in microtask queue', 'setTimeout/I/O in macrotask phases'] },
  { id: 'iq-react-1', category: 'React', difficulty: 'MEDIUM', question: 'When should you use React Server Components vs Client Components in Next.js App Router?', keyPoints: ['Zero client bundle for RSC', 'Interactive hooks/browser APIs require client boundary', 'Data fetching security'] },
  { id: 'iq-next-1', category: 'Next.js', difficulty: 'MEDIUM', question: 'How do caching, dynamic rendering, and route handlers interact in Next.js App Router?', keyPoints: ['Request memoization', 'Dynamic cookies/headers opt-out', 'Revalidation strategies'] },
  { id: 'iq-node-1', category: 'Node.js', difficulty: 'MEDIUM', question: 'How do you prevent event loop blocking and handle backpressure in Node.js streams?', keyPoints: ['Worker threads for CPU work', 'Stream pipe & highWaterMark', 'Async I/O'] },
  { id: 'iq-sql-1', category: 'SQL', difficulty: 'MEDIUM', question: 'Write a SQL query to find the second highest salary per department using window functions.', keyPoints: ['DENSE_RANK() OVER (PARTITION BY dept ORDER BY salary DESC)', 'Handling ties & NULLs'] },
  { id: 'iq-apt-1', category: 'Aptitude', difficulty: 'EASY', question: 'A pipeline converts 40% of applications to assessments and 25% of assessments to interviews. Out of 200 applications, how many reach interviews?', keyPoints: ['200 * 0.40 = 80', '80 * 0.25 = 20 interviews (10% overall)'] },
  { id: 'iq-hr-1', category: 'HR', difficulty: 'EASY', question: 'Why are you interested in this role and how does it align with your long-term growth?', keyPoints: ['Company product alignment', 'Specific engineering interest', 'Mutual value'] },
  { id: 'iq-beh-1', category: 'Behavioral', difficulty: 'MEDIUM', question: 'Tell me about a time you resolved a critical production or team conflict under tight deadlines.', keyPoints: ['STAR format', 'Clear ownership', 'Measurable outcome & retrospective'] },
];

async function main() {
  if (process.env.NODE_ENV === 'production') {
    console.log('Skipping development seed in production environment.');
    return;
  }
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(databaseUrl).hostname)) {
    throw new Error('Demo seeding requires a local PostgreSQL database');
  }

  const demoPasswordHash = await hashPassword('PlacePilot@2026!');

  const institution = await prisma.institution.upsert({
    where: { code: 'NITBLR' },
    update: {},
    create: {
      id: 'inst-nitblr',
      name: 'National Institute of Technology, Bengaluru',
      code: 'NITBLR',
      domain: 'nitblr.ac.in',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      isVerified: true,
    },
  });

  const student = await upsertDemoUser({
    id: 'user-demo-student',
    email: 'student@placepilot.dev',
    name: 'Aarav Sharma',
    role: 'STUDENT',
    passwordHash: demoPasswordHash,
    onboardingCompleted: true,
  });

  const coordinator = await upsertDemoUser({
    id: 'user-demo-coordinator',
    email: 'coordinator@placepilot.dev',
    name: 'Dr. Meera Iyer',
    role: 'COORDINATOR',
    passwordHash: demoPasswordHash,
    onboardingCompleted: true,
  });

  await upsertDemoUser({
    id: 'user-demo-admin',
    email: 'admin@placepilot.dev',
    name: 'PlacePilot Admin',
    role: 'ADMIN',
    passwordHash: demoPasswordHash,
    onboardingCompleted: true,
  });

  await prisma.institutionMembership.upsert({
    where: { userId_institutionId: { userId: student.id, institutionId: institution.id } },
    update: { isAuthorized: true },
    create: {
      userId: student.id,
      institutionId: institution.id,
      role: 'STUDENT',
      rollNumber: '2026CS042',
      department: 'Computer Science & Engineering',
      isAuthorized: true,
    },
  });

  await prisma.institutionMembership.upsert({
    where: { userId_institutionId: { userId: coordinator.id, institutionId: institution.id } },
    update: { isAuthorized: true },
    create: {
      userId: coordinator.id,
      institutionId: institution.id,
      role: 'COORDINATOR',
      department: 'Training & Placement Cell',
      isAuthorized: true,
    },
  });

  await prisma.studentProfile.upsert({
    where: { userId: student.id },
    update: {},
    create: {
      userId: student.id,
      fullName: 'Aarav Sharma',
      headline: 'Final-Year CSE Undergrad • Full-Stack & Distributed Backend Systems',
      bio: 'Building resilient Node.js, Next.js, and PostgreSQL applications while practicing algorithmic problem solving.',
      college: institution.name,
      degree: 'B.Tech',
      department: 'Computer Science & Engineering',
      academicYear: 'Final Year (4th)',
      graduationYear: 2027,
      currentCgpa: 8.75,
      activeBacklogs: 0,
      programmingLanguages: ['JavaScript', 'Java', 'Python', 'SQL'],
      internshipExperience: 'Software Engineering Intern at FinStack Labs (Summer 2026): built webhook idempotency layer reducing duplicate events by 94%.',
      linkedinUrl: 'https://linkedin.com/in/aarav-sharma-dev',
      githubUrl: 'https://github.com/octocat',
      portfolioUrl: 'https://aaravsharma.dev',
      completionPercent: 92,
    },
  });

  for (const skillName of ['JavaScript', 'React', 'Next.js', 'Node.js', 'PostgreSQL', 'Prisma', 'System Design', 'Docker']) {
    await prisma.userSkill.upsert({
      where: { userId_name: { userId: student.id, name: skillName } },
      update: {},
      create: { userId: student.id, name: skillName, category: 'Technical', proficiency: 4 },
    });
  }

  await prisma.careerPreference.upsert({
    where: { userId: student.id },
    update: {},
    create: {
      userId: student.id,
      preferredRoles: ['Software Development Engineer', 'Full-Stack Developer', 'Backend Developer'],
      preferredLocations: ['Bengaluru', 'Hyderabad', 'Remote'],
      careerInterests: ['Distributed Systems', 'Developer Tools', 'FinTech'],
      targetCompanies: ['Atlassian', 'Razorpay', 'Stripe', 'Microsoft'],
      expectedCtc: 1800000,
      expectedCurrency: 'INR',
      workModes: ['HYBRID', 'REMOTE', 'ONSITE'],
      openToOnCampus: true,
      openToOffCampus: true,
    },
  });

  for (const problem of CURATED_DSA_PROBLEMS) {
    await prisma.codingProblem.upsert({
      where: { id: problem.id },
      update: { title: problem.title, topic: problem.topic, difficulty: problem.difficulty, problemUrl: problem.problemUrl },
      create: { ...problem, isCurated: true },
    });
  }

  for (const q of CURATED_INTERVIEW_QUESTIONS) {
    await prisma.interviewQuestion.upsert({
      where: { id: q.id },
      update: { question: q.question, keyPoints: q.keyPoints },
      create: { ...q, isCurated: true },
    });
  }

  const opp1 = await prisma.jobOpportunity.upsert({
    where: { dedupeKey: 'atlassian-sde1-2027' },
    update: { createdByUserId: student.id, source: 'Development sample', lastVerifiedAt: null },
    create: {
      id: 'opp-atlassian-sde',
      createdByUserId: student.id,
      companyName: 'Atlassian',
      title: 'Software Engineer (Grad 2027)',
      description: 'Build scalable collaboration microservices with Java, Node.js, React, and PostgreSQL.',
      source: 'Development sample',
      sourceUrl: 'https://www.atlassian.com/company/careers',
      dedupeKey: 'atlassian-sde1-2027',
      employmentType: 'FULL_TIME',
      category: 'OFF_CAMPUS',
      workMode: 'HYBRID',
      location: 'Bengaluru, India',
      experienceLevel: 'Entry Level / New Grad',
      salaryMin: 2200000,
      salaryMax: 2800000,
      salaryCurrency: 'INR',
      requiredSkills: ['Java', 'JavaScript', 'React', 'PostgreSQL', 'System Design', 'Docker'],
      deadline: new Date(Date.now() + 12 * 86400000),
    },
  });

  const opp2 = await prisma.jobOpportunity.upsert({
    where: { dedupeKey: 'razorpay-backend-sde' },
    update: { createdByUserId: student.id, source: 'Development sample', lastVerifiedAt: null },
    create: {
      id: 'opp-razorpay-be',
      createdByUserId: student.id,
      companyName: 'Razorpay',
      title: 'Backend Engineer — Payments Core',
      description: 'Work on high-throughput payment settlement pipelines using Node.js, Go, Redis, and PostgreSQL.',
      source: 'Development sample',
      sourceUrl: 'https://razorpay.com/jobs',
      dedupeKey: 'razorpay-backend-sde',
      employmentType: 'FULL_TIME',
      category: 'OFF_CAMPUS',
      workMode: 'ONSITE',
      location: 'Bengaluru, India',
      experienceLevel: '0-2 Years',
      salaryMin: 1800000,
      salaryMax: 2400000,
      salaryCurrency: 'INR',
      requiredSkills: ['Node.js', 'PostgreSQL', 'Redis', 'REST APIs', 'Docker', 'Kubernetes'],
      deadline: new Date(Date.now() + 7 * 86400000),
    },
  });

  await prisma.placementDrive.upsert({
    where: { id: 'drive-nitblr-cloudscale' },
    update: {},
    create: {
      id: 'drive-nitblr-cloudscale',
      institutionId: institution.id,
      createdByUserId: coordinator.id,
      companyName: 'CloudScale Systems',
      jobRole: 'Associate Software Development Engineer',
      jobDescription: 'Campus placement drive for 2027 graduating CSE/ECE/IT students. Focus on DSA, DBMS, and backend engineering.',
      ctcOrStipend: '19.5 LPA CTC',
      eligibleBranches: ['Computer Science & Engineering', 'Information Technology', 'Electronics & Communication'],
      eligibleGradYears: [2027],
      minCgpa: 7.5,
      maxBacklogs: 0,
      requiredSkills: ['DSA', 'Java', 'JavaScript', 'SQL', 'Operating Systems'],
      registrationDeadline: new Date(Date.now() + 9 * 86400000),
      assessmentDetails: '90-minute HackerRank OA (2 DSA + 1 SQL + 10 CS fundamentals MCQs)',
      interviewRounds: ['Online Assessment', 'Technical Round 1', 'System Design & Projects', 'HR Round'],
      venue: 'NITBLR Placement Seminar Hall B',
      requiredDocuments: ['Updated Resume PDF', 'Academic Transcript', 'College ID Card'],
      announcementText: 'Shortlist will be announced 48 hours after the assessment window closes.',
      isPublished: true,
    },
  });

  const existingApps = await prisma.jobApplication.count({ where: { userId: student.id } });
  if (existingApps === 0) {
    const app1 = await prisma.jobApplication.create({
      data: {
        userId: student.id,
        opportunityId: opp1.id,
        companyName: 'Atlassian',
        jobTitle: 'Software Engineer (Grad 2027)',
        jobSource: 'Official Career Page',
        applicationUrl: opp1.sourceUrl,
        employmentType: 'FULL_TIME',
        category: 'OFF_CAMPUS',
        location: 'Bengaluru, India',
        workMode: 'HYBRID',
        salaryAmount: 2400000,
        salaryCurrency: 'INR',
        requiredSkills: ['Java', 'React', 'PostgreSQL', 'System Design'],
        appliedAt: new Date(Date.now() - 8 * 86400000),
        deadline: new Date(Date.now() + 12 * 86400000),
        status: 'TECHNICAL_INTERVIEW',
        priority: 'HIGH',
        recruiterName: 'Rohan Mehta',
        recruiterEmail: 'rohan.mehta@example.com',
        tags: ['Tier-1', 'Product'],
        notesSummary: 'Focus on concurrency primitives and REST pagination design.',
        statusHistory: {
          create: [
            { fromStatus: null, toStatus: 'APPLIED', note: 'Submitted with tailored backend resume' },
            { fromStatus: 'APPLIED', toStatus: 'SHORTLISTED', note: 'Passed initial profile screen' },
            { fromStatus: 'SHORTLISTED', toStatus: 'TECHNICAL_INTERVIEW', note: 'Round 1 scheduled' },
          ],
        },
      },
    });

    await prisma.jobApplication.create({
      data: {
        userId: student.id,
        opportunityId: opp2.id,
        companyName: 'Razorpay',
        jobTitle: 'Backend Engineer — Payments Core',
        jobSource: 'LinkedIn Job Link',
        applicationUrl: opp2.sourceUrl,
        employmentType: 'FULL_TIME',
        category: 'OFF_CAMPUS',
        location: 'Bengaluru, India',
        workMode: 'ONSITE',
        salaryAmount: 2000000,
        salaryCurrency: 'INR',
        requiredSkills: ['Node.js', 'PostgreSQL', 'Redis'],
        appliedAt: new Date(Date.now() - 4 * 86400000),
        deadline: new Date(Date.now() + 7 * 86400000),
        status: 'ONLINE_ASSESSMENT',
        priority: 'HIGH',
        tags: ['FinTech'],
        statusHistory: {
          create: [
            { fromStatus: null, toStatus: 'APPLIED', note: 'Applied via referral link' },
            { fromStatus: 'APPLIED', toStatus: 'ONLINE_ASSESSMENT', note: 'Received OA link valid for 72h' },
          ],
        },
      },
    });

    await prisma.interview.create({
      data: {
        userId: student.id,
        applicationId: app1.id,
        companyName: 'Atlassian',
        jobRole: 'Software Engineer (Grad 2027)',
        roundName: 'Technical Round 1 — Data Structures & Low-Level Design',
        interviewType: 'TECHNICAL',
        scheduledAt: new Date(Date.now() + 2 * 86400000),
        timezone: 'Asia/Kolkata',
        durationMinutes: 60,
        prepNotes: 'Review rate limiter LLD, Java/JS hash collisions, and SQL indexing.',
        result: 'PENDING',
      },
    });
  }

  await prisma.codingProfile.upsert({
    where: { userId_platform: { userId: student.id, platform: 'LEETCODE' } },
    update: {},
    create: {
      userId: student.id,
      platform: 'LEETCODE',
      username: 'aarav_codes',
      profileUrl: 'https://leetcode.com/u/aarav_codes',
      syncStatus: 'MANUAL_PROFILE',
      dataOrigin: 'MANUAL',
      statistics: {
        create: {
          totalSolved: 248,
          easySolved: 92,
          mediumSolved: 126,
          hardSolved: 30,
          contestRating: 1742,
          contestsAttended: 14,
          currentStreak: 11,
          dataOrigin: 'MANUAL',
        },
      },
    },
  });

  await prisma.publicProfile.upsert({
    where: { userId: student.id },
    update: {},
    create: {
      userId: student.id,
      username: 'aarav-sharma',
      isEnabled: false,
      headline: 'CSE Final Year • Full-Stack & Backend Systems',
      intro: 'Passionate about building fault-tolerant APIs and developer productivity tooling.',
    },
  });

  const existingTasks = await prisma.task.count({ where: { userId: student.id } });
  if (existingTasks === 0) {
    await prisma.task.createMany({
      data: [
        { userId: student.id, title: 'Solve 2 Graph topological sort problems', category: 'DSA', priority: 'HIGH', isDailyGoal: true },
        { userId: student.id, title: 'Review Atlassian Technical Round 1 LLD notes', category: 'INTERVIEW', priority: 'URGENT', isDailyGoal: true, dueDate: new Date(Date.now() + 86400000) },
        { userId: student.id, title: 'Follow up with Rohan Mehta on OA timeline', category: 'NETWORKING', priority: 'MEDIUM', isDailyGoal: false },
      ],
    });
  }

  console.log('Seeded PlacePilot AI development data successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
