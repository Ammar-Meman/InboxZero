/**
 * Proof that the token vault actually protects what it stores.
 * Run with: npm run check:crypto -w apps/api
 */
import { encryptToken, decryptToken } from "../src/lib/crypto";

const aad = "account-123";
const secret = "1//some-refresh-token-value";

const enc = encryptToken(secret, aad);

console.log("1. ciphertext is not the plaintext      :", enc.ciphertext !== secret);
console.log("2. round-trip returns the same token    :", decryptToken(enc, aad) === secret);

let wrongAadRejected = false;
try {
  decryptToken(enc, "some-other-account");
} catch {
  wrongAadRejected = true;
}
console.log("3. wrong account id rejected            :", wrongAadRejected);

let tamperedRejected = false;
try {
  decryptToken({ ...enc, ciphertext: Buffer.from("evil").toString("base64") }, aad);
} catch {
  tamperedRejected = true;
}
console.log("4. tampered ciphertext rejected         :", tamperedRejected);

const allPassed = wrongAadRejected && tamperedRejected && decryptToken(enc, aad) === secret;
console.log(allPassed ? "\nALL CHECKS PASSED" : "\nFAILED");
process.exit(allPassed ? 0 : 1);
