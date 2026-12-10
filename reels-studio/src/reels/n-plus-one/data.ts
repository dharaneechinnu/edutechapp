/** On-screen content for the N+1 reel. Numbers are illustrative. */
export const POSTS = 50;
export const SLOW_SECONDS = 2.1;
export const FAST_SECONDS = 0.09;

export const SLOW_CODE = `posts = Post.objects.all()
for post in posts:
    print(post.author.name)`;

export const OLD_LINE = "posts = Post.objects.all()";
export const NEW_LINE = 'posts = Post.objects.select_related("author")';
export const LOOP_LINES = ["for post in posts:", "    print(post.author.name)"];

export const FIXES = [
  { stack: "Django", code: "select_related()", color: "#34D399" },
  { stack: "Django", code: "prefetch_related()", color: "#34D399" },
  { stack: "Rails", code: "includes()", color: "#FB7185" },
  { stack: "Laravel", code: "with()", color: "#F472B6" },
  { stack: "JPA", code: "JOIN FETCH", color: "#FBBF24" },
  { stack: "SQL", code: "JOIN", color: "#60A5FA" },
];
