/** A pretend leaked table (made-up users). */
export const LEAKED = [
  { email: "asha@mail.com", password: "sunshine99" },
  { email: "ravi@mail.com", password: "123456" },
  { email: "meera@mail.com", password: "ilovecats" },
  { email: "dev@mail.com", password: "password1" },
];

/**
 * Real SHA-256 digests, computed with node's crypto, so the reel shows true
 * values (salted = salt + password). Real sites use bcrypt/Argon2, which
 * also salt automatically; SHA-256 just keeps the demo readable.
 */
export const HASHES = {
  sunshine: "6a84917f8a4cecc9035c92202b26cbd0f298cfff99d499fa29a572313dddfe46",
  plain123456: "8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92",
  ashaSalted: "80db5b1fe44856259d7415a8fa9fa8d588a134b19e71e5a50fc59ef015c143cf",
  raviSalted: "4283b230eb2dc3a3ddeb1f5c3d03f7ae62aa6a0576c38dae4aeebdf5eb51b187",
};
