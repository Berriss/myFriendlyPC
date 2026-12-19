// Synthetic Firebase identities and Deck Log rows. No external calls.
const project = "hololive-ocg-tracker-sb";
const encode = (data) => Buffer.from(JSON.stringify(data)).toString("base64url");

export async function identity() {
  const keys = await crypto.subtle.generateKey({
    name: "RSASSA-PKCS1-v1_5", modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256",
  }, true, ["sign", "verify"]);
  const jwk = { ...await crypto.subtle.exportKey("jwk", keys.publicKey), kid: "test", use: "sig" };
  async function sign(claims = {}, meta = {}) {
    const now = Math.floor(Date.now() / 1000);
    const payload = {
      sub: "test-user", iss: "https://securetoken.google.com/" + project, aud: project,
      auth_time: now - 120, iat: now - 60, exp: now + 3000,
      firebase: { sign_in_provider: "google.com" }, ...claims,
    };
    const input = encode({ alg: "RS256", kid: "test", ...meta }) + "." + encode(payload);
    const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", keys.privateKey, Buffer.from(input));
    return "Bearer " + input + "." + Buffer.from(signature).toString("base64url");
  }
  return { sign, jwks: { keys: [jwk] } };
}

export const origins = ["https://hololive-ocg-tracker-sb.web.app", "https://hololive-ocg-tracker-sb.firebaseapp.com"];
export const endpoint = "https://example.test/api/decklog";

export const recipe = {
  title: "Control", game_title_id: 8,
  p_list: [{ card_number: "hBP06-003", num: 1, manage_id: 1386, rare: "OSR", img: "test/O.png" }],
  list: [
    { card_number: "hSD01-018", num: 3, manage_id: 570, rare: "P", img: "test/P.png" },
    { card_number: "hSD01-018", num: 1, manage_id: "1", rare: "C", img: "test/C.png" },
  ],
  sub_list: [{ card_number: "hY02-001", num: 20, manage_id: "24", rare: "C", img: "test/Y.png" }],
};

export function request(authorization, input = { codeOrUrl: "3WACT" }, origin = origins[0]) {
  return new Request(endpoint, {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json",
      ...(authorization && { Authorization: authorization }) },
    body: JSON.stringify(input),
  });
}
