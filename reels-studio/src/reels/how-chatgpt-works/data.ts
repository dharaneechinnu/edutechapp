import { tokenPalette } from "../../config/theme";

/** Example content shown on screen (illustrative token ids). */
export const QUESTION = "Why is the sky blue?";

export const TOKENS = [
  { text: "Why", id: 10445 },
  { text: " is", id: 382 },
  { text: " the", id: 290 },
  { text: " sky", id: 17307 },
  { text: " blue", id: 9861 },
  { text: "?", id: 30 },
].map((t, i) => ({ ...t, color: tokenPalette[i % tokenPalette.length] }));

export const CANDIDATES = [
  { token: "Sunlight", p: 0.62 },
  { token: "Because", p: 0.21 },
  { token: "The", p: 0.11 },
  { token: "Blue", p: 0.06 },
];

export const ANSWER_TOKENS = ["Sunlight", " scatters", " off", " air", " molecules", ",", " and", " blue", " light", " scatters", " the", " most", "."];

export const ANSWER = ANSWER_TOKENS.join("");

export const LOOP_CODE = `tokens = tokenize(prompt)
while not done:
    next = model.predict(tokens)
    tokens.append(next)`;
