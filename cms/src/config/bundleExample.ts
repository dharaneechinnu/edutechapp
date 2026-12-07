import type { BundleCode } from '../api/client'

/** A small, complete coding activity that shows every part of the Curiomate bridge. Editors start from this. */
export const EXAMPLE: BundleCode = {
  html: `<main>
  <p class="eyebrow">Python · Put the code in order</p>
  <h1>Build a function that adds up a list</h1>
  <pre id="answer" class="code answer" aria-live="polite"></pre>
  <div id="choices" class="choices"></div>
  <p id="hint" class="hint">Tap the lines in the order Python runs them.</p>
</main>`,
  css: `:root { --bg: #f5f7fa; --card: #fff; --ink: #101828; --muted: #475467; --brand: #2f5bea; --good: #12b76a; --bad: #e31b54; --code: #0b1220; }
[data-theme='dark'] { --bg: #0b1220; --card: #141c2f; --ink: #f2f4f7; --muted: #98a2b3; --code: #05080f; }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; background: var(--bg); color: var(--ink); font: 16px/1.5 system-ui, sans-serif; }
main { padding: 28px 20px; max-width: 560px; margin: 0 auto; }
.eyebrow { color: var(--brand); font-weight: 700; margin: 0; }
h1 { font-size: 24px; line-height: 1.25; margin: 6px 0 18px; }
.code { font: 15px/1.6 ui-monospace, Menlo, Consolas, monospace; }
.answer { min-height: 150px; margin: 0 0 18px; padding: 14px; border-radius: 16px; background: var(--code); color: #e4e7ec; white-space: pre; overflow-x: auto; }
.choices { display: flex; flex-direction: column; gap: 8px; }
button { text-align: left; white-space: pre; font: 15px/1.4 ui-monospace, Menlo, Consolas, monospace; padding: 12px 14px; border-radius: 12px; border: 2px solid #d0d5dd; background: var(--card); color: var(--ink); cursor: pointer; }
.wrong { animation: shake .3s; border-color: var(--bad); }
@keyframes shake { 25% { transform: translateX(-6px); } 75% { transform: translateX(6px); } }
.hint { color: var(--muted); }`,
  js: `const LINES = [
  'def total(nums):',
  '    result = 0',
  '    for n in nums:',
  '        result += n',
  '    return result',
  'print(total([3, 5, 2]))  # 10',
];
const choices = document.getElementById('choices');
const answer = document.getElementById('answer');
const hint = document.getElementById('hint');
let next = 0;
let mistakes = 0;

LINES.slice().sort(() => Math.random() - 0.5).forEach((line) => {
  const b = document.createElement('button');
  b.textContent = line;
  b.onclick = () => {
    if (line !== LINES[next]) {
      mistakes += 1;
      b.classList.remove('wrong'); void b.offsetWidth; b.classList.add('wrong');
      hint.textContent = next === 0 ? 'Start with the line that defines the function.' : 'Not yet. What has to happen before that line?';
      return;
    }
    answer.textContent += (next ? '\\n' : '') + line;
    b.remove();
    next += 1;
    Curiomate.progress(next / LINES.length);
    hint.textContent = next < LINES.length ? 'Good! Next line?' : 'It runs and prints 10.';
    if (next === LINES.length) {
      // score: lines placed on the first try
      setTimeout(() => Curiomate.complete({ score: Math.max(0, LINES.length - mistakes), total: LINES.length }), 700);
    }
  };
  choices.appendChild(b);
});

if (Curiomate.user.name) hint.textContent = 'Hi ' + Curiomate.user.name + '! Tap the lines in the order Python runs them.';
Curiomate.ready();`,
}
