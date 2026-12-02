import type { BundleCode } from './api'

/** A small, complete activity that shows every part of the Curiomate bridge. Editors start from this. */
export const EXAMPLE: BundleCode = {
  html: `<main>
  <p class="eyebrow">Order them</p>
  <h1>Tap the planets from the Sun outwards</h1>
  <div id="answer" class="row answer" aria-live="polite"></div>
  <div id="choices" class="row"></div>
  <p id="hint" class="hint">Start with the closest one.</p>
</main>`,
  css: `:root { --bg: #f5f7fa; --card: #fff; --ink: #101828; --muted: #475467; --brand: #2f5bea; --good: #12b76a; --bad: #e31b54; }
[data-theme='dark'] { --bg: #0b1220; --card: #141c2f; --ink: #f2f4f7; --muted: #98a2b3; }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; background: var(--bg); color: var(--ink); font: 16px/1.5 system-ui, sans-serif; }
main { padding: 28px 20px; max-width: 520px; margin: 0 auto; }
.eyebrow { color: var(--brand); font-weight: 700; margin: 0; }
h1 { font-size: 26px; line-height: 1.2; margin: 6px 0 20px; }
.row { display: flex; flex-wrap: wrap; gap: 10px; }
.answer { min-height: 56px; padding: 10px; border-radius: 16px; border: 2px dashed #d0d5dd; margin-bottom: 18px; }
button { font: inherit; font-weight: 700; padding: 12px 16px; border-radius: 14px; border: 2px solid #d0d5dd; background: var(--card); color: var(--ink); cursor: pointer; }
.placed { border-color: var(--good); color: var(--good); }
.wrong { animation: shake .3s; border-color: var(--bad); }
@keyframes shake { 25% { transform: translateX(-6px); } 75% { transform: translateX(6px); } }
.hint { color: var(--muted); }`,
  js: `const ORDER = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
const choices = document.getElementById('choices');
const answer = document.getElementById('answer');
const hint = document.getElementById('hint');
let next = 0;
let mistakes = 0;

ORDER.slice().sort(() => Math.random() - 0.5).forEach((name) => {
  const b = document.createElement('button');
  b.textContent = name;
  b.onclick = () => {
    if (name !== ORDER[next]) {
      mistakes += 1;
      b.classList.remove('wrong'); void b.offsetWidth; b.classList.add('wrong');
      hint.textContent = 'Not that one yet. Which is closer to the Sun?';
      return;
    }
    b.classList.add('placed');
    answer.appendChild(b);
    next += 1;
    Curiomate.progress(next / ORDER.length);
    hint.textContent = next < ORDER.length ? 'Good! Next one?' : 'All in order!';
    if (next === ORDER.length) {
      // score: planets placed on the first try
      setTimeout(() => Curiomate.complete({ score: Math.max(0, ORDER.length - mistakes), total: ORDER.length }), 600);
    }
  };
  choices.appendChild(b);
});

if (Curiomate.user.name) hint.textContent = 'Hi ' + Curiomate.user.name + '! Start with the closest one.';
Curiomate.ready();`,
}
