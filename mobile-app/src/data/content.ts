// Bundled sample content. The app shows this until the API answers (or when no API is set),
// and the backend's seed command loads the same data.

export type CourseId = string;
export type LessonType = 'video' | 'doc' | 'activity';
export type LessonState = 'done' | 'current' | 'locked';

export type Lesson = {
  id?: number;
  title: string;
  type: LessonType;
  meta: string;
  state: LessonState;
  /** What the lesson opens (from the API). */
  video?: string | null;
  note?: string | null;
  exercise?: string | null;
  /** Why a closed lesson is closed, from the API: order, date, prerequisite or score. */
  locked_reason?: 'order' | 'date' | 'prerequisite' | 'score' | null;
  /** A sentence to show the learner, e.g. "This lesson opens on 14 Dec 2026, 9:00 am." */
  unlock_message?: string | null;
  opens_on?: string | null;
};
export type Module = { title: string; lessons: Lesson[]; /** When the whole section opens, if it has a date. */ opens_on?: string | null };
export type Course = {
  id: CourseId;
  /** Cover image URL from the API; bundled covers are used when missing. */
  cover?: string | null;
  title: string;
  tag: string;
  lessons: number;
  hours: string;
  level: string;
  done: number;
  mix: [number, number, number];
  modules: Module[];
  /** How this course's certificate is released (from the CMS); none = no certificate. */
  certificate?: { mode: 'auto' | 'manual'; requires_project: boolean; project_brief: string } | null;
  outcomes: string[];
  noteIds: NoteId[];
  ideas: string[];
  code: { file: string; lines: string[] };
};

export const courses: Course[] = [
  {
    id: 'cpp',
    title: 'C++ & DSA Foundations',
    tag: 'C++',
    lessons: 18,
    hours: '3h 20m',
    level: 'Beginner',
    done: 3,
    mix: [10, 4, 4],
    modules: [
      {
        title: 'Thinking in C++',
        lessons: [
          { title: 'Variables & types', type: 'video', meta: '5 min', state: 'done' },
          { title: 'Loops cheat sheet', type: 'doc', meta: '2 pages', state: 'done' },
          { title: 'Pointers, visually', type: 'video', meta: '2 min', state: 'current' },
          { title: 'Pointer playground', type: 'activity', meta: 'Code lab', state: 'locked' },
        ],
      },
      {
        title: 'Arrays & strings',
        lessons: [
          { title: 'Arrays in memory', type: 'video', meta: '7 min', state: 'locked' },
          { title: 'Reverse a string', type: 'activity', meta: 'Coding challenge', state: 'locked' },
          { title: 'STL cheat sheet', type: 'doc', meta: '3 pages', state: 'locked' },
        ],
      },
      {
        title: 'DSA kick-off',
        lessons: [
          { title: 'Big-O without fear', type: 'video', meta: '8 min', state: 'locked' },
          { title: 'Checkpoint quiz', type: 'activity', meta: '5 questions', state: 'locked' },
        ],
      },
    ],
    outcomes: ['Write clean C++ with pointers and references', 'Solve array and string problems', 'Explain Big-O in interviews'],
    noteIds: ['d2', 'd1'],
    ideas: [
      'A pointer stores a memory address, not the value itself.',
      'Use & to get an address and * to read what lives there.',
      'nullptr means “points to nothing” — check before you use it.',
    ],
    code: { file: 'pointers.cpp', lines: ['int score = 90;', 'int* p = &score;', 'cout << *p;  // 90'] },
  },
  {
    id: 'ds',
    title: 'Data Science with Python',
    tag: 'Data Science',
    lessons: 24,
    hours: '4h 30m',
    level: 'Beginner',
    done: 6,
    mix: [13, 5, 6],
    modules: [
      {
        title: 'Python for data',
        lessons: [
          { title: 'Your first DataFrame', type: 'video', meta: '2 min', state: 'current' },
          { title: 'Load a CSV in pandas', type: 'activity', meta: 'Notebook', state: 'locked' },
          { title: 'pandas cheat sheet', type: 'doc', meta: '4 pages', state: 'locked' },
        ],
      },
      {
        title: 'Seeing patterns',
        lessons: [
          { title: 'Plots that tell a story', type: 'video', meta: '7 min', state: 'locked' },
          { title: 'Predict exam scores', type: 'activity', meta: 'Mini project', state: 'locked' },
        ],
      },
    ],
    outcomes: ['Load, clean and explore data with pandas', 'Make charts that tell a story', 'Build a simple prediction model'],
    noteIds: ['d3'],
    ideas: [
      'A DataFrame is a table you can program.',
      'Each column is a Series — do maths on the whole column at once.',
      'Always peek with df.head() before you analyse.',
    ],
    code: { file: 'explore.py', lines: ['import pandas as pd', 'df = pd.read_csv("marks.csv")', 'df["marks"].mean()'] },
  },
  {
    id: 'da',
    title: 'Data Analysis: Excel, SQL & Power BI',
    tag: 'Data Analysis',
    lessons: 16,
    hours: '2h 50m',
    level: 'Beginner',
    done: 2,
    mix: [9, 4, 3],
    modules: [
      {
        title: 'Ask the data',
        lessons: [
          { title: 'SQL GROUP BY, step by step', type: 'video', meta: '2 min', state: 'current' },
          { title: 'Query the college canteen', type: 'activity', meta: 'SQL lab', state: 'locked' },
        ],
      },
      {
        title: 'Show the story',
        lessons: [
          { title: 'Your first dashboard', type: 'video', meta: '8 min', state: 'locked' },
          { title: 'SQL joins, visually', type: 'doc', meta: '3 pages', state: 'locked' },
        ],
      },
    ],
    outcomes: ['Write SQL queries with GROUP BY and JOIN', 'Build a dashboard in Power BI', 'Answer business questions with data'],
    noteIds: ['d1'],
    ideas: ['GROUP BY splits rows into buckets.', 'COUNT, SUM and AVG summarise each bucket.', 'Filter groups afterwards with HAVING, not WHERE.'],
    code: { file: 'query.sql', lines: ['SELECT city, COUNT(*)', 'FROM students', 'GROUP BY city;'] },
  },
  {
    id: 'fs',
    title: 'Full Stack Web (MERN)',
    tag: 'Full Stack',
    lessons: 30,
    hours: '6h 10m',
    level: 'Beginner to pro',
    done: 0,
    mix: [16, 6, 8],
    modules: [
      {
        title: 'Front end',
        lessons: [
          { title: 'React components', type: 'video', meta: '2 min', state: 'current' },
          { title: 'HTML & CSS cheat sheet', type: 'doc', meta: '3 pages', state: 'locked' },
          { title: 'Build your portfolio page', type: 'activity', meta: 'Project', state: 'locked' },
        ],
      },
      {
        title: 'Back end',
        lessons: [
          { title: 'Your first REST API', type: 'video', meta: '9 min', state: 'locked' },
          { title: 'Connect MongoDB', type: 'activity', meta: 'Code lab', state: 'locked' },
        ],
      },
    ],
    outcomes: ['Build React components', 'Create a REST API with Node', 'Deploy a full-stack portfolio'],
    noteIds: ['d4'],
    ideas: ['A component is a reusable piece of UI.', 'Props pass data in, like function arguments.', 'Keep components small and name them clearly.'],
    code: { file: 'Hello.jsx', lines: ['function Hello({ name }) {', '  return <h1>Hi {name}</h1>;', '}'] },
  },
  {
    id: 'ai',
    title: 'AI Engineer: Build with LLMs',
    tag: 'AI Engineering',
    lessons: 20,
    hours: '4h 00m',
    level: 'Intermediate',
    done: 0,
    mix: [11, 4, 5],
    modules: [
      {
        title: 'How LLMs think',
        lessons: [
          { title: 'Next-word prediction, visually', type: 'video', meta: '2 min', state: 'current' },
          { title: 'Prompting playbook', type: 'doc', meta: '5 pages', state: 'locked' },
          { title: 'Prompt battle', type: 'activity', meta: 'Challenge', state: 'locked' },
        ],
      },
      {
        title: 'Ship an AI app',
        lessons: [
          { title: 'Calling an LLM API', type: 'video', meta: '8 min', state: 'locked' },
          { title: 'Build a study-buddy bot', type: 'activity', meta: 'Project', state: 'locked' },
        ],
      },
    ],
    outcomes: ['Understand how LLMs generate text', 'Write effective prompts', 'Ship a study-buddy AI app'],
    noteIds: ['d3'],
    ideas: [
      'An LLM predicts the next token from everything before it.',
      'Your prompt is the context — be clear and specific.',
      'Temperature trades safe answers for creative ones.',
    ],
    code: { file: 'buddy.py', lines: ['prompt = "Explain recursion simply"', 'reply = llm.generate(prompt)', 'print(reply)'] },
  },
];

export const courseById = (id: string): Course => courses.find((c) => c.id === id) ?? courses[0];

export const currentLesson = (c: Course) => {
  let n = 0;
  for (const m of c.modules) {
    for (const l of m.lessons) {
      n += 1;
      if (l.state === 'current') return { lesson: l, number: n };
    }
  }
  // A course with no lessons yet (possible from the CMS) gets a harmless placeholder.
  const first = c.modules.find((m) => m.lessons.length)?.lessons[0];
  return { lesson: first ?? { title: 'Lessons coming soon', type: 'video' as const, meta: '', state: 'locked' as const }, number: first ? 1 : 0 };
};

export const tracks = ['C++', 'DSA', 'Python', 'Data Science', 'Data Analysis', 'SQL', 'Full Stack', 'React', 'AI Engineering', 'Machine Learning', 'Java', 'Git & GitHub'];

export const stages = [
  { key: 'school', title: 'School student', sub: 'Class 8–12 · start coding early' },
  { key: 'college', title: 'College student', sub: 'B.Tech, BCA, BSc · internships & placements' },
  { key: 'grad', title: 'Fresher', sub: 'Graduated · get job-ready fast' },
  { key: 'self', title: 'Self-learner', sub: 'Switching into tech' },
] as const;

export const dailyGoals = [
  { minutes: 5, title: 'Casual', sub: 'A reel or two a day' },
  { minutes: 10, title: 'Regular', sub: 'One lesson a day' },
  { minutes: 20, title: 'Serious', sub: 'A lesson plus an activity' },
  { minutes: 30, title: 'Intense', sub: 'A full deep-dive' },
];

export const reminders = [
  { key: 'morning', label: 'Morning · 7:00', short: '7:00 am' },
  { key: 'evening', label: 'Evening · 6:00', short: '6:00 pm' },
  { key: 'night', label: 'Night · 9:00', short: '9:00 pm' },
  { key: 'off', label: 'No reminder', short: 'no reminder' },
] as const;

// ---------- reels ----------
export type Reel = {
  id: string;
  course: CourseId;
  topic: string;
  duration: string;
  title: string;
  description: string;
  quiz: { q: string; options: string[]; answer: number; why: string } | null;
  url?: string;
  /** A video bundled with the app (require()), used when there is no url. */
  video?: number;
  likes?: number;
  shares?: number;
  comments?: number;
  liked?: boolean;
};

export const reels: Reel[] = [
  // Animated explainers made in reels-studio/, bundled so they play with no server.
  {
    id: 'how-chatgpt-works',
    course: 'ai',
    topic: 'AI Engineering',
    duration: '0:45',
    title: 'How ChatGPT actually works',
    description:
      'ChatGPT doesn\'t look answers up. Your prompt is cut into tokens, each token becomes a list of numbers, and attention lets every word look at every other word for context. Then the model scores every possible next token, picks one, adds it to the text and repeats — one token at a time.',
    quiz: { q: 'What does ChatGPT do to produce each word of a reply?', options: ['Looks it up in a database', 'Predicts the next token from the context', 'Copies the closest web page'], answer: 1, why: 'It scores every possible next token, picks one and repeats until the reply is done.' },
    video: require('../../assets/reels/how-chatgpt-works.mp4'),
  },
  {
    id: 'n-plus-one',
    course: 'fs',
    topic: 'Backend',
    duration: '0:59',
    title: 'Why is my page slow? The N+1 query',
    description:
      'Your page lists 100 orders and shows each customer\'s name. The code runs 1 query for the orders, then 1 more query per order to fetch its customer — 101 trips to the database. Fix it by fetching related rows together: a JOIN, or select_related / include / eager loading in your ORM. 101 queries become 1 or 2.',
    quiz: { q: 'A page loads 50 posts, then runs a separate query for each post\'s author. How many queries is that?', options: ['1', '2', '51'], answer: 2, why: '1 query for the posts plus 1 per post for its author: 1 + 50 = 51. That\'s the N+1 problem.' },
    video: require('../../assets/reels/n-plus-one.mp4'),
  },
  {
    id: 'rag',
    course: 'ai',
    topic: 'AI Engineering',
    duration: '0:51',
    title: 'RAG: give the AI your own documents',
    description:
      'An LLM has never seen your company\'s files, so it guesses. Retrieval-Augmented Generation fixes that: split your documents into chunks, turn each chunk into an embedding, and when a question comes in, find the closest chunks and paste them into the prompt. The model answers from your facts, not from memory.',
    quiz: { q: 'In RAG, what gets added to the prompt before the model answers?', options: ['The most relevant chunks of your documents', 'The whole internet', 'A bigger model'], answer: 0, why: 'Retrieval finds the closest chunks by meaning, and they go into the prompt as context.' },
    video: require('../../assets/reels/rag.mp4'),
  },
  {
    id: 'url',
    course: 'fs',
    topic: 'Web',
    duration: '0:52',
    title: 'What happens when you type a URL?',
    description:
      'You press Enter. DNS turns the name into an IP address. Your browser opens a TCP connection, TLS sets up encryption, then it sends an HTTP request. The server replies with HTML, and the browser fetches the CSS, JavaScript and images it mentions, then paints the page — all in under a second.',
    quiz: { q: 'What turns a website\'s name into an IP address?', options: ['HTML', 'DNS', 'CSS'], answer: 1, why: 'DNS is the internet\'s phone book: it maps names like example.com to IP addresses.' },
    video: require('../../assets/reels/url.mp4'),
  },
  {
    id: 'api',
    course: 'fs',
    topic: 'APIs',
    duration: '0:52',
    title: 'What is an API? The restaurant waiter',
    description:
      'You don\'t walk into a restaurant kitchen — you give your order to a waiter, who brings back your food. An API is that waiter: your app sends a request to an endpoint (GET /menu, POST /orders), the server does the work and sends back a response, usually JSON, with a status code like 200 OK or 404 Not Found.',
    quiz: { q: 'Which status code means the thing you asked for was not found?', options: ['200', '404', '500'], answer: 1, why: '404 means not found. 200 is OK, and 500 means the server itself broke.' },
    video: require('../../assets/reels/api.mp4'),
  },
  {
    id: 'git',
    course: 'fs',
    topic: 'Git',
    duration: '0:45',
    title: 'Git branches and merges, visually',
    description:
      'Every commit is a snapshot. A branch is a pointer that lets you build a feature without touching main. When you\'re done, merge brings the work back. If two branches changed the same line, Git stops and asks you to resolve the conflict — you pick what stays, then commit.',
    quiz: { q: 'When does Git report a merge conflict?', options: ['When two branches changed the same lines', 'Every time you merge', 'When you forget to push'], answer: 0, why: 'Git merges different lines on its own; it only asks you when both sides edited the same part.' },
    video: require('../../assets/reels/git.mp4'),
  },
  {
    id: 'ai-images',
    course: 'ai',
    topic: 'AI Engineering',
    duration: '0:47',
    title: 'How AI makes images from text',
    description:
      'Image models like Stable Diffusion learn by watching pictures get buried in noise, step by step, and practising how to undo it. To make a new image they start from pure noise and remove a little at a time, guided by your text prompt, until a cat astronaut appears.',
    quiz: { q: 'What does a diffusion model start from when it makes a new image?', options: ['A photo from the web', 'Random noise', 'A blank white canvas'], answer: 1, why: 'It starts from pure noise and removes it step by step, guided by the prompt.' },
    video: require('../../assets/reels/ai-images.mp4'),
  },
  {
    id: 'sql-nosql',
    course: 'da',
    topic: 'SQL',
    duration: '0:54',
    title: 'SQL vs NoSQL: which one?',
    description:
      'SQL databases store data in tables with a fixed schema and join them together — great for orders, payments and anything that must stay consistent. NoSQL databases store flexible documents or key-values that scale out easily — great for feeds, logs and fast-changing data. Most real apps use both.',
    quiz: { q: 'You\'re storing bank payments that must never go out of sync. Which fits best?', options: ['SQL, with tables and transactions', 'NoSQL, because it\'s newer', 'A text file'], answer: 0, why: 'Relational databases with transactions keep related data consistent.' },
    video: require('../../assets/reels/sql-nosql.mp4'),
  },
  {
    id: 'big-o',
    course: 'cpp',
    topic: 'DSA',
    duration: '0:43',
    title: 'Big-O notation in 45 seconds',
    description:
      'Big-O tells you how much slower code gets as the input grows. O(1) stays the same, O(log n) barely grows — like binary search — O(n) grows with the data, and O(n²) explodes because of a loop inside a loop. With a million items, that\'s the difference between instant and hours.',
    quiz: { q: 'A loop inside a loop over the same list is usually…', options: ['O(1)', 'O(n)', 'O(n²)'], answer: 2, why: 'For each of n items you loop over n items again: n × n = n².' },
    video: require('../../assets/reels/big-o.mp4'),
  },
  {
    id: 'password-hashing',
    course: 'fs',
    topic: 'Security',
    duration: '0:46',
    title: 'How websites store your password',
    description:
      'Good sites never store your real password. They store a hash — a one-way fingerprint. At login they hash what you type and compare. A random salt per user means the same password gives different hashes, and slow algorithms like bcrypt or Argon2 make guessing millions of passwords painfully expensive.',
    quiz: { q: 'Why add a random salt before hashing a password?', options: ['So the same password gives different hashes', 'To make it easy to decrypt', 'To make the password shorter'], answer: 0, why: 'Salts stop attackers using one precomputed table to crack everyone with the same password.' },
    video: require('../../assets/reels/password-hashing.mp4'),
  },
  {
    id: 'r1',
    course: 'cpp',
    topic: 'DSA',
    duration: '0:45',
    title: 'Recursion in 45 seconds',
    description:
      'A recursive function solves a big problem by calling a smaller copy of itself, again and again, until it reaches a base case it can answer directly. Then every call returns in reverse order — the stack unwinds. Classic examples: factorial, Fibonacci and walking a folder tree.',
    quiz: { q: 'What stops a recursive function from running forever?', options: ['A base case', 'A bigger input', 'A faster computer'], answer: 0, why: 'The base case is the answer the function knows without calling itself again.' },
  },
  {
    id: 'r2',
    course: 'da',
    topic: 'Data Analysis',
    duration: '0:50',
    title: 'Mean vs median',
    description:
      'Nine friends score around 40 in a test. One scores 240. The average jumps to about 60 and says everyone did great — but nobody actually scored 60. The median is the middle value, so one extreme score barely moves it. Use the median for salaries, prices and marks with outliers.',
    quiz: { q: 'Your data has a huge outlier. Which describes a typical value better?', options: ['The mean (average)', 'The median', 'The biggest value'], answer: 1, why: 'The median is the middle value, so one extreme number barely moves it.' },
  },
  {
    id: 'r3',
    course: 'ai',
    topic: 'AI Engineering',
    duration: '0:55',
    title: 'How does an LLM write?',
    description:
      'A language model reads your prompt, scores every possible next token, picks one, adds it to the text and repeats — thousands of times a second. It has no lookup table of answers; good prompts give it better context to predict from.',
    quiz: { q: 'At its core, how does an LLM generate text?', options: ['It searches the web for answers', 'It predicts the next token, one at a time', 'It copies from a database'], answer: 1, why: 'Every word is a prediction based on everything that came before it.' },
  },
  {
    id: 'r4',
    course: 'fs',
    topic: 'Git',
    duration: '0:40',
    title: 'Git in 40 seconds',
    description: 'commit saves a snapshot of your code. branch starts a parallel timeline so you can experiment safely. merge brings the timelines back together. push sends your commits to GitHub so your team can see them.',
    quiz: { q: 'What does git commit do?', options: ['Uploads to GitHub', 'Saves a snapshot locally', 'Deletes old code'], answer: 1, why: 'commit saves locally; push sends it to GitHub.' },
  },
  {
    id: 'r5',
    course: 'fs',
    topic: 'Full Stack',
    duration: '0:50',
    title: 'Flexbox in 50 seconds',
    description: 'Set display: flex on a parent. justify-content moves children along the main axis, align-items moves them across it. Together they centre anything — the trick every web developer reaches for daily.',
    quiz: { q: 'Which property centres items along the main axis?', options: ['align-items', 'justify-content', 'flex-wrap'], answer: 1, why: 'justify-content works along the main axis; align-items across it.' },
  },
  {
    id: 'r6',
    course: 'cpp',
    topic: 'DSA',
    duration: '0:48',
    title: 'Binary search, visually',
    description: 'On sorted data, look at the middle item. Too big? Throw away the right half. Too small? Throw away the left. Each step halves the work, so even a million items takes only about 20 steps.',
    quiz: { q: 'Binary search needs the data to be…', options: ['Sorted', 'Unique', 'Small'], answer: 0, why: 'Halving only works when order tells you which side to keep.' },
  },
];

// ---------- videos ----------
export type Video = { id: string; title: string; course: CourseId; duration: string; progress: number; url?: string };

export const videos: Video[] = [
  { id: 'v1', title: 'Pointers, visually', course: 'cpp' as CourseId, duration: '1:45', progress: 35 },
  { id: 'v2', title: 'Your first DataFrame', course: 'ds' as CourseId, duration: '1:30', progress: 0 },
  { id: 'v3', title: 'SQL GROUP BY, step by step', course: 'da' as CourseId, duration: '1:40', progress: 80 },
  { id: 'v4', title: 'React components', course: 'fs' as CourseId, duration: '1:35', progress: 10 },
  { id: 'v5', title: 'Next-word prediction, visually', course: 'ai' as CourseId, duration: '1:30', progress: 100 },
];

// ---------- notes ----------
export type NoteId = string;
export type NoteSection = { heading: string; text?: string; highlight?: string; code?: string[] };
export type Note = { course?: string | null; id: NoteId; title: string; kind: string; meta: string; read: string; tint: 'orange' | 'blue' | 'purple'; sections: NoteSection[]; takeaway: string; ai: [string, string] };

export const notes: Note[] = [
  {
    id: 'd2',
    title: 'Pointers & references',
    kind: 'NOTE',
    meta: 'C++ · 4 pages',
    read: '4 min',
    tint: 'blue',
    sections: [
      { heading: 'What is a pointer?', text: 'A variable that stores a memory address.', highlight: 'Think house number, not the house.' },
      { heading: 'Two symbols', code: ['int x = 7;', 'int* p = &x;   // & = address of', 'cout << *p;    // 7'] },
      { heading: 'References', text: 'Another name for an existing variable. It can never be null.', code: ['int& r = x;', 'r = 9;  // x is now 9'] },
    ],
    takeaway: '& gets the address, * reads it. Check for nullptr first.',
    ai: [
      'A pointer is a note with a locker number. * opens the locker; & tells you the number.',
      'int a = 5; int* p = &a; *p = 10; — now a is 10, because p pointed at a.',
    ],
  },
  {
    id: 'd1',
    title: 'Big-O cheat sheet',
    kind: 'PDF',
    meta: 'DSA · 2 pages',
    read: '2 min',
    tint: 'orange',
    sections: [
      { heading: 'Why Big-O?', text: 'It tells you how the work grows when the input grows.', highlight: 'Drop constants: O(2n) is just O(n).' },
      { heading: 'The common five', code: ['O(1)        array[i]', 'O(log n)    binary search', 'O(n)        one loop', 'O(n log n)  good sorting', 'O(n²)       loop in a loop'] },
    ],
    takeaway: 'Fewer nested loops = faster code.',
    ai: [
      'Big-O is like asking “if my class doubles, how much longer does roll-call take?”',
      'Flipping every page of a phone book is O(n). Opening the middle and halving is O(log n).',
    ],
  },
  {
    id: 'd3',
    title: 'Interview DSA patterns',
    kind: 'PDF',
    meta: 'Placements · 12 pages',
    read: '6 min',
    tint: 'orange',
    sections: [
      { heading: 'Two pointers', text: 'Walk in from both ends instead of nesting loops.' },
      { heading: 'Sliding window', text: 'Keep a moving range to solve sub-array problems in one pass.', highlight: 'Most “longest / shortest substring” questions.' },
      { heading: 'Hash map', text: 'Trade memory for speed — look things up instantly.' },
    ],
    takeaway: 'Most array questions fit one of these three.',
    ai: ['Two pointers: like two friends searching a row of seats from each end.', 'Two-sum: store each number in a map and check if target − number is already there.'],
  },
  {
    id: 'd4',
    title: 'REST APIs explained',
    kind: 'SLIDES',
    meta: 'Full Stack · 22 slides',
    read: '5 min',
    tint: 'purple',
    sections: [
      { heading: 'What is an API?', text: 'A menu your app orders data from.' },
      { heading: 'The four verbs', code: ['GET     /courses     read', 'POST    /courses     create', 'PUT     /courses/7   update', 'DELETE  /courses/7   remove'] },
    ],
    takeaway: 'Nouns in URLs, verbs in methods.',
    ai: ['Your app is the customer, the server is the kitchen, the API is the waiter.', 'GET /courses returns a list; POST /courses with a JSON body adds one.'],
  },
];

export const noteById = (id: string): Note => notes.find((n) => n.id === id) ?? notes[0];

// ---------- exercises ----------
/** `topic`: the topic staff gave the question in the CMS, used to suggest what to look at after a miss. */
export type Question = (
  | { kind: 'mcq'; q: string; code?: string[]; options: string[]; answer: number; why: string }
  | { kind: 'fill'; q: string; before: string; after: string; options: string[]; answer: number; why: string }
  | { kind: 'tf'; q: string; options: string[]; answer: number; why: string }
) & { topic?: string | null };

export type ExerciseSet = {
  id: string;
  title: string;
  /**
   * 'web' = an Interactive activity made in the CMS (HTML, CSS, JS) that opens in a WebView.
   * 'custom' = a reusable bundle from the CMS catalog with this activity's own text and payload (LMSBridge).
   */
  type: 'quiz' | 'code' | 'cards' | 'web' | 'custom';
  meta: string;
  xp: number;
  status: string;
  questions: Question[];
  bundle_url?: string | null;
  custom?: CustomActivityData | null;
  /** The course it belongs to in the CMS (its id); listed in that course's Activities tab even if no lesson uses it. */
  course?: string | null;
};

/** {language: {key: value}} */
export type LangText = Record<string, Record<string, string>>;

/** What the app hands a custom bundle in lms:init (see backend/bundles/lms.js). */
export type CustomActivityData = {
  url: string;
  bundle: string;
  version: string;
  bundle_text: LangText;
  text: LangText;
  payload: Record<string, unknown>;
  /** Also listed in the Games tab (it stays a normal activity in its course). */
  game?: boolean;
  /** How the game scores (the bundle's manifest). Missing on older servers: a score out of 100. */
  scoring?: GameScoring;
  /** A leaderboard of best scores exists for this game (the bundle allows it and staff left it on). */
  leaderboard?: boolean;
};

/** backend/bundles/scoring.py: percent (0-100) or the game's own points, where most or fewest wins. */
export type GameScoring = { type: 'percent' | 'points'; max: number; label: string; better: 'higher' | 'lower'; leaderboard: boolean };
export const PERCENT_SCORING: GameScoring = { type: 'percent', max: 100, label: '%', better: 'higher', leaderboard: true };

/** "3,450 points", "42 seconds", "80%". */
export function formatScore(n: number, s: GameScoring = PERCENT_SCORING): string {
  return s.type === 'percent' ? `${n}%` : `${n.toLocaleString('en-IN')} ${s.label}`;
}

const cppQs: Question[] = [
  { kind: 'mcq', q: 'What does p store?', code: ['int x = 7;', 'int* p = &x;'], options: ['The value 7', 'The address of x', 'A copy of x'], answer: 1, why: 'p holds where x lives in memory.' },
  { kind: 'fill', q: 'Print the value p points to', before: 'cout << ', after: 'p;', options: ['&', '*', '->'], answer: 1, why: '*p reads the value at that address.' },
  { kind: 'mcq', q: 'What gets printed?', code: ['int a = 5;', 'int* p = &a;', '*p = 10;', 'cout << a;'], options: ['5', '10', 'An address'], answer: 1, why: 'Changing *p changes a itself.' },
  { kind: 'tf', q: 'nullptr means the pointer points to nothing.', options: ['True', 'False'], answer: 0, why: 'Always check for nullptr before using it.' },
];

export const exercises: ExerciseSet[] = [
  { id: 'cpp', title: 'Pointers practice', type: 'quiz', meta: '4 Qs · 5 min', xp: 40, status: 'Today', questions: cppQs },
  {
    id: 'sql',
    title: 'SQL basics',
    type: 'quiz',
    meta: '3 Qs · 3 min',
    xp: 30,
    status: 'New',
    questions: [
      { kind: 'mcq', q: 'Which keyword groups rows?', options: ['ORDER BY', 'GROUP BY', 'WHERE'], answer: 1, why: 'GROUP BY buckets rows so you can COUNT or SUM them.' },
      { kind: 'fill', q: 'Count every student', before: 'SELECT ', after: '(*) FROM students;', options: ['COUNT', 'SUM', 'MAX'], answer: 0, why: 'COUNT(*) counts rows.' },
      { kind: 'tf', q: 'WHERE filters rows after grouping.', options: ['True', 'False'], answer: 1, why: 'WHERE runs before grouping. Use HAVING after.' },
    ],
  },
  {
    id: 'py',
    title: 'pandas warm-up',
    type: 'code',
    meta: '3 Qs · 3 min',
    xp: 30,
    status: 'New',
    questions: [
      { kind: 'mcq', q: 'Which loads a CSV?', options: ['pd.open_csv()', 'pd.read_csv()', 'pd.load()'], answer: 1, why: 'read_csv turns a file into a DataFrame.' },
      { kind: 'fill', q: 'Show the first 5 rows', before: 'df.', after: '()', options: ['head', 'top', 'first'], answer: 0, why: 'df.head() previews the top rows.' },
      { kind: 'tf', q: 'One column of a DataFrame is a Series.', options: ['True', 'False'], answer: 0, why: 'Columns are Series; the table is a DataFrame.' },
    ],
  },
  { id: 'rev', title: 'Reverse a string', type: 'code', meta: 'C++ · 6 min', xp: 20, status: 'Due', questions: cppQs },
  { id: 'bigo', title: 'Big-O flashcards', type: 'cards', meta: '12 cards', xp: 20, status: 'Done', questions: cppQs },
];

export const exerciseById = (id: string): ExerciseSet => exercises.find((e) => e.id === id) ?? exercises[0];

// ---------- notifications ----------
/**
 * A connection staff made in the CMS (backend learning/): after `source`, suggest `target`.
 * Both are written "kind:id" with the app's own ids, e.g. "activity:cpp", "reel:big-o", "course:ds".
 */
export type LinkRelation = 'next' | 'related' | 'practice' | 'prerequisite' | 'alternative' | 'advanced';
export type ContentLink = { id: string; source: string; target: string; targetType?: string | null; relation: LinkRelation; order: number; note: string };

/** Sample connections, so the no-server app shows next steps too. */
export const links: ContentLink[] = [
  { id: 's1', source: 'reel:big-o', target: 'activity:bigo', targetType: 'quiz', relation: 'practice', order: 0, note: 'Check yourself in 2 minutes' },
  { id: 's2', source: 'reel:big-o', target: 'activity:rev', targetType: 'quiz', relation: 'next', order: 1, note: '' },
  { id: 's3', source: 'activity:cpp', target: 'activity:v1', targetType: 'video', relation: 'alternative', order: 0, note: 'Pointers shown step by step' },
  { id: 's4', source: 'activity:cpp', target: 'activity:rev', targetType: 'quiz', relation: 'practice', order: 1, note: '' },
  { id: 's5', source: 'activity:cpp', target: 'activity:bigo', targetType: 'quiz', relation: 'advanced', order: 2, note: '' },
  { id: 's6', source: 'activity:v1', target: 'activity:cpp', targetType: 'quiz', relation: 'practice', order: 0, note: 'Try what you just watched' },
  { id: 's7', source: 'course:cpp', target: 'course:ds', relation: 'next', order: 0, note: '' },
];

/** What an item is about, from the CMS ("Subject and tags"), keyed "kind:id" like links. */
/**
 * Rank badges, earned by reaching a place in the all-games ranking. The server decides who has earned which (and keeps
 * them for good); the app only needs their names and the place each one is for.
 */
export const RANK_BADGES = [
  { key: 'top20', label: 'Top 20', at: 20, icon: 'trending-up', color: '#B4693A' },
  { key: 'top10', label: 'Top 10', at: 10, icon: 'award', color: '#7C8A99' },
  { key: 'top5', label: 'Top 5', at: 5, icon: 'star', color: '#C99700' },
  { key: 'podium', label: 'Podium', at: 3, icon: 'award', color: '#E07B00' },
  { key: 'champion', label: 'Champion', at: 1, icon: 'flag', color: '#0F7A4A' },
] as const;

/** "Badge earned: Top 10!" for the badges the server has just awarded (the newest, hardest one first). */
export function badgeToast(keys: string[] | undefined, toast: (text: string) => void) {
  const b = [...RANK_BADGES].reverse().find((x) => keys?.includes(x.key));
  if (b) toast(`Badge earned: ${b.label}!`);
}

/**
 * How high up the mountain a place is, 0 (the foot) to 1 (the summit, rank 1). With more than 20 players the upper
 * half is the top 20, one step per place, and the lower half is everyone below; with fewer, the whole slope is shared.
 */
export function climbHeight(rank: number, players: number): number {
  if (players <= 1) return 1;
  if (players <= 20) return Math.max(0.06, (players - rank) / (players - 1));
  if (rank <= 20) return 0.5 + (0.5 * (20 - rank)) / 19;
  return Math.max(0.06, (0.5 * (players - rank)) / (players - 20));
}

export type ItemMeta = { subject: string | null; topic: string | null; subtopic: string | null; tags: string[]; difficulty: 'intro' | 'core' | 'stretch' | null; minutes: number | null; description: string | null };

/** Sample metadata, so search and suggestions can use topics without a server. */
export const meta: Record<string, ItemMeta> = {
  'activity:cpp': { subject: 'Computer science', topic: 'Pointers', subtopic: null, tags: ['c++', 'memory'], difficulty: 'core', minutes: 5, description: null },
  'activity:v1': { subject: 'Computer science', topic: 'Pointers', subtopic: null, tags: ['c++', 'memory'], difficulty: 'intro', minutes: 2, description: null },
  'activity:bigo': { subject: 'Computer science', topic: 'Big-O', subtopic: null, tags: ['algorithms'], difficulty: 'core', minutes: 6, description: null },
  'reel:big-o': { subject: 'Computer science', topic: 'Big-O', subtopic: null, tags: ['algorithms'], difficulty: 'intro', minutes: 1, description: null },
};

/** One step of a learning path, with this student's state. The server works out the states (learning/progress.py). */
export type PathStep = {
  kind: 'course' | 'activity' | 'reel' | 'path';
  id: string;
  type: string | null;
  title: string;
  route: string;
  required: boolean;
  minScore: number | null;
  state: 'done' | 'open' | 'locked';
  reason: string;
};

/** A learning path a teacher assigned: a route through items from any course. */
export type LearningPath = { id: string; title: string; description: string; done: number; total: number; percent: number; complete: boolean; next: PathStep | null; steps: PathStep[] };

/** A sample path, so the path screen works without a server. */
export const paths: LearningPath[] = [
  (() => {
    const steps: PathStep[] = [
      { kind: 'reel', id: 'big-o', type: null, title: 'Big-O notation in 45 seconds', route: '/reels?start=big-o', required: true, minScore: null, state: 'done', reason: '' },
      { kind: 'activity', id: 'v1', type: 'video', title: 'Pointers, visually', route: '/player/v1', required: true, minScore: null, state: 'open', reason: '' },
      { kind: 'activity', id: 'cpp', type: 'quiz', title: 'Pointers practice', route: '/exercise/cpp', required: true, minScore: 60, state: 'locked', reason: 'Finish “Pointers, visually” first.' },
    ];
    return { id: 'sample-path', title: 'Memory basics', description: 'From Big-O to pointers, one short step at a time.', done: 1, total: 3, percent: 33, complete: false, next: steps[1], steps };
  })(),
];

/** A topic the student missed questions on in 2+ quizzes over the last 14 days, with one gentle intro item for it. */
export type WeakTopic = { topic: string; misses: number; suggestion: { kind: string; id: string; title: string; route: string } | null };

export type Notif = { id: string; group: 'Today' | 'Earlier'; icon: 'code' | 'flame' | 'reel' | 'play' | 'badge'; title: string; sub: string; time: string; to: string; read?: boolean };

export const notifications: Notif[] = [
  { id: 'n1', group: 'Today', icon: 'code', title: 'Daily challenge is live', sub: 'Reverse a string · +20 XP', time: '2m', to: '/exercise/cpp' },
  { id: 'n2', group: 'Today', icon: 'flame', title: 'Keep your 3-day streak', sub: '5 minutes keeps it alive', time: '1h', to: '/streak' },
  { id: 'n3', group: 'Today', icon: 'reel', title: 'New reel: Binary search', sub: 'C++ & DSA Foundations · 48s', time: '3h', to: '/reels' },
  { id: 'n4', group: 'Earlier', icon: 'play', title: 'Lesson 3 unlocked', sub: 'Pointers, visually', time: 'Yesterday', to: '/player/cpp' },
  { id: 'n5', group: 'Earlier', icon: 'badge', title: 'Badge earned: First 100 XP', sub: 'Tap to see your streak', time: '2d', to: '/streak' },
];

export const weekMinutes = [12, 8, 15, 4, 0, 0, 0];

// ---------- streak ----------
const BASE_STREAK = 3;
export const streakDays = (practisedToday: boolean) => BASE_STREAK + (practisedToday ? 1 : 0);
