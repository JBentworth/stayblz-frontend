import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";

const token = process.env.GITHUB_TOKEN;
const repo = process.env.GITHUB_REPOSITORY;
const sha = process.env.SMOKE_SHA || process.env.GITHUB_SHA;
const runUrl = process.env.SMOKE_RUN_URL || "";
const afterDeploy = process.env.SMOKE_AFTER_DEPLOY === "1";
const api = `https://api.github.com/repos/${repo}`;

if (!token || !repo) {
  console.error("GITHUB_TOKEN and GITHUB_REPOSITORY are required.");
  process.exit(1);
}

function gh(path, { method = "GET", body } = {}) {
  const args = ["-sS", "-X", method, "-H", `Authorization: Bearer ${token}`, "-H", "Accept: application/vnd.github+json", `${api}${path}`];
  if (body) args.push("-H", "Content-Type: application/json", "-d", JSON.stringify(body));
  const out = execFileSync("curl", args, { encoding: "utf8" });
  return out ? JSON.parse(out) : null;
}

function failingPages() {
  if (!existsSync("smoke-results.json")) return ["Smoke results file was missing."];
  const report = JSON.parse(readFileSync("smoke-results.json", "utf8"));
  const failed = [];
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) {
      const bad = (spec.tests ?? []).some((t) => (t.results ?? []).some((r) => r.status !== "passed" && r.status !== "skipped"));
      if (bad) failed.push(spec.title);
    }
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const suite of report.suites ?? []) walk(suite);
  return failed.length ? failed : ["Prod smoke failed; see the workflow run."];
}

function revertCommand(commit) {
  try {
    const parents = execFileSync("git", ["rev-list", "--parents", "-n", "1", commit], { encoding: "utf8" }).trim().split(/\s+/);
    return parents.length > 2 ? `git revert -m 1 ${commit}` : `git revert ${commit}`;
  } catch {
    return `git revert ${commit}`;
  }
}

async function ensureLabel() {
  const existing = gh("/labels/prod-smoke-failure");
  if (existing && existing.name === "prod-smoke-failure") return;
  gh("/labels", { method: "POST", body: { name: "prod-smoke-failure", color: "B60205", description: "Production smoke suite failed" } });
}

const pages = failingPages();
const revert = revertCommand(sha);
const title = `Prod smoke failed on ${sha.slice(0, 7)}`;
const body = [
  `Production smoke failed against https://stayblz-app.com.`,
  ``,
  `Deployed SHA: \`${sha}\``,
  runUrl ? `Run: ${runUrl}` : "",
  ``,
  `Failing pages / checks:`,
  ...pages.map((page) => `- ${page}`),
  ``,
  `Exact revert command:`,
  "```",
  revert,
  "```",
  ``,
  `This issue is updated in place while the failure stays open.`,
].filter(Boolean).join("\n");

await ensureLabel();
const issues = gh(`/issues?labels=prod-smoke-failure&state=open&per_page=20`) ?? [];
const existing = issues.find((issue) => !issue.pull_request);
if (existing) {
  gh(`/issues/${existing.number}`, { method: "PATCH", body: { title, body } });
  gh(`/issues/${existing.number}/comments`, { method: "POST", body: { body: `Smoke failed again on \`${sha}\`.\n\n${pages.map((page) => `- ${page}`).join("\n")}` } });
  console.log(`Updated issue #${existing.number}`);
} else {
  const created = gh("/issues", { method: "POST", body: { title, body, labels: ["prod-smoke-failure"] } });
  console.log(`Opened issue #${created.number}`);
}

if (!afterDeploy) {
  console.log("Not a deployment_status run; skipping revert PR.");
  process.exit(0);
}

const branch = `revert-prod-${sha.slice(0, 7)}`;
const existingPrs = gh(`/pulls?state=open&head=${repo.split("/")[0]}:${branch}`) ?? [];
if (existingPrs.length) {
  console.log(`Revert PR already open: ${existingPrs[0].html_url}`);
  process.exit(0);
}

execFileSync("git", ["config", "user.name", "github-actions[bot]"]);
execFileSync("git", ["config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com"]);
execFileSync("git", ["fetch", "origin", "main"]);
execFileSync("git", ["checkout", "-B", branch, "origin/main"]);
try {
  const parents = execFileSync("git", ["rev-list", "--parents", "-n", "1", sha], { encoding: "utf8" }).trim().split(/\s+/);
  if (parents.length > 2) execFileSync("git", ["revert", "-m", "1", "--no-edit", sha], { stdio: "inherit" });
  else execFileSync("git", ["revert", "--no-edit", sha], { stdio: "inherit" });
} catch (error) {
  console.error("Revert failed; leaving the issue as the record.", error);
  process.exit(0);
}
execFileSync("git", ["push", "-u", "origin", branch], { stdio: "inherit" });
const pr = gh("/pulls", {
  method: "POST",
  body: {
    title: `Revert ${sha.slice(0, 7)} after prod smoke failure`,
    head: branch,
    base: "main",
    body: `Prod smoke failed after this commit reached Production.\n\nSHA: \`${sha}\`\n\nRevert command:\n\`\`\`\n${revert}\n\`\`\`\n\nDo not merge until the smoke failure is understood. This PR was opened automatically and was not merged.`,
  },
});
console.log(`Opened revert PR ${pr.html_url}`);
