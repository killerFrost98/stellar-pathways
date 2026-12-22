export interface BlogItem {
  title: string;
  file: string;
}

export interface BlogSection {
  title: string;
  items: BlogItem[];
  collapsed: boolean;
}

const post = (title: string, name: string): BlogItem => ({ title, file: `assets/blogs/${name}.html` });

export const BLOG_SECTIONS: BlogSection[] = [
  {
    title: 'Computer Science',
    collapsed: false,
    items: [
      post('ARM vs x86', 'cpu-micro-architecture'),
      post('Memory management', 'memory-management'),
      post('Distributed computing', 'distributed-systems'),
      post('Design patterns', 'design-patterns'),
      post('Exact calculators', 'exact-calculators'),
      post('Maths in computer science', 'math-in-computer-science'),
      post('Threads and transactions', 'threads-and-transactions'),
      post('Interfaces and composition', 'composition-vs-inheritance')
    ]
  },
  {
    title: 'Biology',
    collapsed: false,
    items: [
      post('Immune System', 'immune-system'),
      post('Cancer', 'cancer')
    ]
  },
  {
    title: 'Physics',
    collapsed: false,
    items: [
      post('Noether theorem', 'noether-theorem'),
      post('How we found out', 'how-we-found-out'),
      post('Unsolved mysteries', 'unsolved-mysteries'),
      post('Rocket engines', 'rocket-engines')
    ]
  },
  {
    title: 'History',
    collapsed: false,
    items: [
      post('History of astronomy', 'history-of-astronomy'),
      post('Johannes Kepler', 'johannes-kepler')
    ]
  },
  {
    title: 'Mathematics',
    collapsed: false,
    items: [
      post('Gödel incompleteness', 'godel-incompleteness')
    ]
  }
];
