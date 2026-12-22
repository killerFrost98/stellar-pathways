import { BLOG_SECTIONS } from './posts';

/** The first posts were written as whole pages; newer ones are a single article. */
const OLDER = ['cpu-micro-architecture', 'memory-management', 'distributed-systems', 'design-patterns', 'immune-system'];

describe('Blog posts', () => {
  const posts = BLOG_SECTIONS.flatMap(section => section.items);

  it('never lists the same title or file twice', () => {
    expect(new Set(posts.map(p => p.title)).size).toBe(posts.length);
    expect(new Set(posts.map(p => p.file)).size).toBe(posts.length);
  });

  for (const post of posts) {
    it(`"${post.title}" exists and is well formed`, async () => {
      const response = await fetch(post.file);
      expect(response.status).toBe(200);
      const text = await response.text();
      const page = new DOMParser().parseFromString(text, 'text/html');
      expect(page.querySelectorAll('h1').length).toBe(1);
      if (OLDER.some(name => post.file.includes(name))) { return; }

      // Strict parsing finds unclosed tags that a browser would silently repair.
      const strict = new DOMParser().parseFromString(text.replace(/&(\w+);/g, '&amp;$1;'), 'application/xhtml+xml');
      expect(strict.querySelector('parsererror')?.textContent ?? '').toBe('');
      expect(strict.documentElement.className).toBe('post');
      expect(page.querySelectorAll('h2').length).toBeGreaterThan(2);
      expect(page.querySelectorAll('script, style').length).toBe(0);
      for (const link of Array.from(page.querySelectorAll('a'))) {
        expect(link.getAttribute('href')).toMatch(/^https:\/\//);
        expect(link.getAttribute('rel')).toBe('noopener');
      }
    });
  }
});
