import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const localeFiles = ["en", "zh-CN"];
const expectedKeys = [
  "submitSuccessTitle",
  "submitSuccessDesc",
];

// Every message id the installed guide-form package asks for must exist in both locales, or the
// form shows the raw id. An id the package extends at runtime (an options group, or a slider's
// `q1` that becomes `q1SliderTitle`) counts when a message starts with it.
const packageSource = readFileSync(
  fileURLToPath(new URL("../node_modules/@replit/guide-form/index.mjs", import.meta.url)),
  "utf8"
);
const packageIds = [
  ...new Set(
    [
      ...packageSource.matchAll(
        /["'`]((?:becomeGuide|guideForm|supplementalMaterials|applicationStatus|approvalTimeline)\.[A-Za-z0-9_.]*[A-Za-z0-9])["'`]/g
      ),
    ].map((match) => match[1])
  ),
];

// The login page renders @yaotu/auth's SignInForm (and its card stage) with this site's
// messages, under auth.*. A key missing here falls back to the package's English.
const authSource = readFileSync(
  fileURLToPath(new URL("../node_modules/@yaotu/auth/index.mjs", import.meta.url)),
  "utf8"
);
const functionBody = (name) => {
  const start = authSource.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`@yaotu/auth no longer has ${name}; update this check`);
  const next = authSource.slice(start + 1).search(/\nfunction [A-Z]/);
  return authSource.slice(start, next < 0 ? undefined : start + 1 + next);
};
const loginPageSource = readFileSync(
  fileURLToPath(new URL("../src/pages/LoginPage.tsx", import.meta.url)),
  "utf8"
);
const loginIds = [
  ...new Set([
    ...["SignInForm", "LoginSurfImmersive"].flatMap((name) =>
      [...functionBody(name).matchAll(/\bt\(\s*"([A-Za-z0-9_.]+)"/g)].map((match) => `auth.${match[1]}`)
    ),
    ...[...loginPageSource.matchAll(/id:\s*'(auth\.[A-Za-z0-9_.]+)'/g)].map((match) => match[1]),
  ]),
];

const flatten = (node, prefix = "", out = {}) => {
  for (const [key, value] of Object.entries(node)) {
    const id = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) flatten(value, id, out);
    else out[id] = value;
  }
  return out;
};

for (const locale of localeFiles) {
  const path = fileURLToPath(
    new URL(`../src/i18n/locales/${locale}.json`, import.meta.url)
  );
  const messages = JSON.parse(readFileSync(path, "utf8"));
  const toast = messages?.becomeGuide?.toast;

  for (const key of expectedKeys) {
    const value = toast?.[key];
    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`${locale}: missing becomeGuide.toast.${key}`);
    }
    if (value.includes("becomeGuide.")) {
      throw new Error(`${locale}: becomeGuide.toast.${key} renders a raw message id`);
    }
  }

  const ids = Object.keys(flatten(messages));
  const missing = packageIds.filter(
    (id) => !ids.some((known) => known.startsWith(id))
  );
  if (missing.length > 0) {
    throw new Error(`${locale}: guide-form message ids missing: ${missing.join(", ")}`);
  }

  const flat = flatten(messages);
  const missingLogin = loginIds.filter((id) => typeof flat[id] !== "string" || !flat[id].trim());
  if (missingLogin.length > 0) {
    throw new Error(`${locale}: login page message ids missing: ${missingLogin.join(", ")}`);
  }
  const misspelled = Object.entries(flat).filter(
    ([id, value]) => /^(auth|login)\./.test(id) && /\bYaotu\b/.test(String(value))
  );
  if (misspelled.length > 0) {
    throw new Error(`${locale}: write the brand as YaoTu in ${misspelled.map(([id]) => id).join(", ")}`);
  }
}

console.log(
  `Guide form and login translations are valid for en and zh-CN (${packageIds.length} package message ids, ${loginIds.length} login ids).`
);
