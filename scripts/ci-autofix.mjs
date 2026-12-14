import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const MAX_EDIT_FILES = Number(process.env.AUTOFIX_MAX_FILES || 5);
export const MAX_DIFF_LINES = Number(process.env.AUTOFIX_MAX_DIFF_LINES || 200);
export const MAX_REPAIR_ROUNDS = Number(process.env.AUTOFIX_MAX_ROUNDS || 2);

const FORBIDDEN_PATTERNS = [
  /(^|\/)\.env/i,
  /(^|\/)\.git(\/|$)/i,
  /(^|\/)\.github(\/|$)/i,
  /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?)$/i,
  /(^|\/)src\/config\.(ts|js|mjs)$/i,
  /(^|\/)(auth|accessControl|adminGuard|permissions)\.(ts|js|mjs)$/i,
  /(^|\/)src\/main\/(spotifyAuth|store)\.(ts|js|mjs)$/i,
];

const PROTECTED_PKG_FIELDS = [
  "name",
  "type",
  "scripts",
  "bin",
  "exports",
  "main",
  "module",
  "workspaces",
  "engines",
  "overrides",
  "resolutions",
  "packageManager",
  "build",
];

const DEP_SECTIONS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
];

export function detectPackageManager(cwd = process.cwd()) {
  const override = process.env.PACKAGE_MANAGER?.trim().toLowerCase();
  if (["npm", "pnpm", "yarn", "bun"].includes(override)) return override;
  if (fs.existsSync(path.join(cwd, "pnpm-lock.yaml"))) return "pnpm";
  if (fs.existsSync(path.join(cwd, "yarn.lock"))) return "yarn";
  if (
    fs.existsSync(path.join(cwd, "bun.lock")) ||
    fs.existsSync(path.join(cwd, "bun.lockb"))
  ) {
    return "bun";
  }
  return "npm";
}

function getBinName(pm) {
  if (process.platform === "win32" && ["npm", "pnpm", "yarn"].includes(pm)) {
    return `${pm}.cmd`;
  }
  return pm;
}

export function isAllowedPath(relPath, options = {}) {
  const norm = String(relPath || "")
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .trim();
  if (!norm || norm.startsWith("/") || norm.includes("..")) return false;
  if (options.allowPackageJson && norm === "package.json") return true;
  if (norm === "package.json") return false;
  if (
    !/^(src|app|lib|pages|components|tests|test|__tests__)\/[A-Za-z0-9_./-]+\.(ts|tsx|js|jsx|mjs|cjs)$/.test(
      norm,
    )
  ) {
    return false;
  }
  return !FORBIDDEN_PATTERNS.some((re) => re.test(norm));
}

export function isSafePackageJsonChange(beforeText, afterText) {
  try {
    const before = JSON.parse(beforeText);
    const after = JSON.parse(afterText);

    for (const field of PROTECTED_PKG_FIELDS) {
      if (JSON.stringify(before[field] ?? null) !== JSON.stringify(after[field] ?? null)) {
        return false;
      }
    }

    for (const section of DEP_SECTIONS) {
      const bMap = before[section] ?? {};
      const aMap = after[section] ?? {};
      const bKeys = Object.keys(bMap).sort();
      const aKeys = Object.keys(aMap).sort();
      if (JSON.stringify(bKeys) !== JSON.stringify(aKeys)) {
        return false;
      }
      for (const key of aKeys) {
        if (typeof aMap[key] !== "string" || !aMap[key].trim()) {
          return false;
        }
        // Allow unchanged custom URL specifiers (e.g. Castlabs Electron), but block newly introduced URL specifiers
        if (
          aMap[key] !== bMap[key] &&
          /^(https?:|git\+|github:|file:|link:)/i.test(aMap[key].trim())
        ) {
          return false;
        }
      }
    }

    const beforeTopKeys = Object.keys(before).sort();
    const afterTopKeys = Object.keys(after).sort();
    if (JSON.stringify(beforeTopKeys) !== JSON.stringify(afterTopKeys)) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

export function validateEditLimits(
  fileEdits,
  { maxFiles = MAX_EDIT_FILES, maxDiffLines = MAX_DIFF_LINES } = {},
) {
  if (!Array.isArray(fileEdits) || fileEdits.length === 0) {
    return { ok: false, reason: "fileEdits が空です。" };
  }
  const uniqueFiles = new Set(fileEdits.map((e) => String(e?.path || "").trim()).filter(Boolean));
  if (uniqueFiles.size > maxFiles) {
    return {
      ok: false,
      reason: `変更ファイル数が上限 (${maxFiles}) を超過しています (${uniqueFiles.size} 件)。`,
    };
  }
  let totalChangedLines = 0;
  for (const edit of fileEdits) {
    const beforeLines = String(edit?.target ?? "").split(/\r?\n/).length;
    const afterLines = String(edit?.replacement ?? "").split(/\r?\n/).length;
    totalChangedLines += Math.max(beforeLines, afterLines);
  }
  if (totalChangedLines > maxDiffLines) {
    return {
      ok: false,
      reason: `変更行数が上限 (${maxDiffLines} 行) を超過しています (${totalChangedLines} 行)。`,
    };
  }
  return { ok: true, reason: "" };
}

function runCheck(cmd, args) {
  try {
    const out = execFileSync(cmd, args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 8 * 1024 * 1024,
      env: { ...process.env },
    });
    return { ok: true, output: String(out || "") };
  } catch (err) {
    const stdout = err?.stdout ? String(err.stdout) : "";
    const stderr = err?.stderr ? String(err.stderr) : "";
    return { ok: false, output: `${stdout}\n${stderr}`.trim() };
  }
}

function getStrictInstallStep(pm) {
  switch (pm) {
    case "pnpm":
      return { name: "pnpm install --frozen-lockfile", args: ["install", "--frozen-lockfile"] };
    case "yarn":
      return { name: "yarn install --frozen-lockfile", args: ["install", "--frozen-lockfile"] };
    case "bun":
      return { name: "bun install --frozen-lockfile", args: ["install", "--frozen-lockfile"] };
    default:
      return { name: "npm ci --ignore-scripts", args: ["ci", "--ignore-scripts"] };
  }
}

function getLockfileRegenStep(pm) {
  switch (pm) {
    case "pnpm":
      return { name: "pnpm install --lockfile-only", args: ["install", "--lockfile-only"] };
    case "yarn":
      return { name: "yarn install --mode update-lockfile", args: ["install", "--mode", "update-lockfile"] };
    case "bun":
      return { name: "bun install", args: ["install"] };
    default:
      return { name: "npm install --package-lock-only --ignore-scripts", args: ["install", "--package-lock-only", "--ignore-scripts"] };
  }
}

function resolveVerifyScriptNames(cwd = process.cwd()) {
  const envScripts = process.env.VERIFY_SCRIPTS?.trim();
  if (envScripts) {
    return envScripts.split(",").map((s) => s.trim()).filter(Boolean);
  }
  const pkgPath = path.join(cwd, "package.json");
  const pkg = fs.existsSync(pkgPath) ? JSON.parse(fs.readFileSync(pkgPath, "utf8")) : {};
  const scripts = pkg.scripts ?? {};
  return ["typecheck", "lint", "test", "build"].filter((name) => Boolean(scripts[name]));
}

function runAllVerificationSteps({ pm, verifyStrictInstall = false } = {}) {
  const bin = getBinName(pm);
  const steps = [];
  if (verifyStrictInstall) {
    steps.push(getStrictInstallStep(pm));
  }
  for (const scriptName of resolveVerifyScriptNames()) {
    steps.push({ name: `${pm} run ${scriptName}`, args: ["run", scriptName] });
  }
  const passed = [];
  for (const step of steps) {
    const res = runCheck(bin, step.args);
    if (!res.ok) {
      return { ok: false, failedStep: step.name, output: res.output, passedSteps: passed };
    }
    passed.push(step.name);
  }
  return { ok: true, failedStep: null, output: "", passedSteps: passed };
}

export function extractCandidateFiles(errorOutput) {
  const found = new Set();
  const re =
    /\b((?:src|app|lib|pages|components|tests|test|__tests__)[\\/][A-Za-z0-9_./\\-]+\.(?:ts|tsx|js|jsx|mjs|cjs))\b/g;
  for (const m of String(errorOutput || "").matchAll(re)) {
    const norm = m[1].replace(/\\/g, "/");
    if (isAllowedPath(norm) && fs.existsSync(path.resolve(process.cwd(), norm))) {
      found.add(norm);
    }
  }
  return [...found].slice(0, MAX_EDIT_FILES);
}

function setGitHubOutput(key, value) {
  const outFile = process.env.GITHUB_OUTPUT;
  if (!outFile) return;
  const clean = String(value || "").replace(/[\r\n]+/g, " ");
  fs.appendFileSync(outFile, `${key}=${clean}\n`, "utf8");
}

function appendStepSummary(markdown) {
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryFile) return;
  fs.appendFileSync(summaryFile, `${markdown}\n`, "utf8");
}

function rollbackWorkspace() {
  execFileSync("git", ["checkout", "--", "."], { stdio: "inherit" });
}

async function askGeminiForPlan(apiKey, prompt) {
  const { GoogleGenAI } = await import("@google/genai");
  const ai = new GoogleGenAI({ apiKey });
  const candidateModels = [
    ...new Set(
      [
        process.env.GEMINI_MODEL?.trim(),
        "gemini-4-hydrogen",
        "gemini-3.8-flash",
        "gemini-3.5-flash-lite",
      ].filter(Boolean),
    ),
  ];
  let res = null;
  let lastErr = null;
  for (const model of candidateModels) {
    try {
      res = await ai.models.generateContent({
        model,
        contents: prompt,
      });
      console.log(`Gemini モデル ${model} で修正案を生成しました。`);
      break;
    } catch (err) {
      lastErr = err;
      console.warn(
        `モデル ${model} 呼び出し失敗のためフォールバック試行: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
  if (!res) {
    throw lastErr || new Error("利用可能な Gemini モデルがありません");
  }
  const raw = res.text ?? "";
  const m = raw.trim().match(/\{[\s\S]*\}/);
  if (!m) {
    throw new Error("Gemini から有効な JSON 修正案を取得できませんでした。");
  }
  return JSON.parse(m[0]);
}

function applyPlanEdits(fileEdits, { allowPackageJson }) {
  const limitCheck = validateEditLimits(fileEdits);
  if (!limitCheck.ok) {
    return { ok: false, error: limitCheck.reason, touched: [] };
  }
  const touched = [];
  for (const edit of fileEdits) {
    if (!edit?.path || !isAllowedPath(edit.path, { allowPackageJson })) {
      return { ok: false, error: `禁止または不正なパスが指定されました: ${edit?.path}`, touched };
    }
    const abs = path.resolve(process.cwd(), edit.path);
    if (!fs.existsSync(abs)) {
      return { ok: false, error: `対象ファイルが存在しません: ${edit.path}`, touched };
    }
    const cur = fs.readFileSync(abs, "utf8");
    if (!edit.target || !cur.includes(edit.target)) {
      return { ok: false, error: `target がファイル内に見つかりません: ${edit.path}`, touched };
    }
    const nextText = cur.replace(edit.target, String(edit.replacement ?? ""));
    if (edit.path === "package.json" && !isSafePackageJsonChange(cur, nextText)) {
      return {
        ok: false,
        error: "package.json の禁止フィールド変更または新規パッケージ追加を検出しました。",
        touched,
      };
    }
    fs.writeFileSync(abs, nextText, "utf8");
    if (!touched.includes(edit.path)) touched.push(edit.path);
  }
  return { ok: true, error: "", touched };
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "ci-dummy-gemini-api-key") {
    console.log("GEMINI_API_KEY が未設定のため CI 自動修復をスキップします。");
    setGitHubOutput("fixed", "false");
    return;
  }

  const pm = detectPackageManager();
  const installFailed = process.env.INSTALL_FAILED === "true" || process.env.NPM_CI_FAILED === "true";
  const installErrorLogPath =
    process.env.INSTALL_ERROR_LOG?.trim() || process.env.NPM_CI_ERROR_LOG?.trim() || "";

  let failedStep = "";
  let failureOutput = "";
  let fileBlocks = [];

  if (installFailed) {
    failedStep = getStrictInstallStep(pm).name;
    failureOutput =
      installErrorLogPath && fs.existsSync(installErrorLogPath)
        ? fs.readFileSync(installErrorLogPath, "utf8")
        : `${failedStep} failed with dependency conflict or lockfile mismatch`;
    console.log(`失敗ステップ検出: ${failedStep}（依存関係修復モード / pm=${pm}）`);
    const pkgContent = fs.readFileSync(path.resolve(process.cwd(), "package.json"), "utf8");
    fileBlocks = [`=== FILE: package.json ===\n${pkgContent}`];
  } else {
    const initial = runAllVerificationSteps({ pm });
    if (initial.ok) {
      console.log("全チェックがすでに成功しているため修正不要です。");
      setGitHubOutput("fixed", "false");
      return;
    }
    failedStep = initial.failedStep || "unknown";
    failureOutput = initial.output;
    console.log(`失敗ステップ検出: ${failedStep} (pm=${pm})`);
    const candidates = extractCandidateFiles(failureOutput);
    if (candidates.length === 0) {
      const msg = "エラー出力から修正対象ファイルを特定できませんでした。";
      console.error(msg);
      appendStepSummary(`### ❌ CI Auto-Fix 失敗\n- **理由**: ${msg}\n- **失敗ステップ**: \`${failedStep}\``);
      setGitHubOutput("fixed", "false");
      setGitHubOutput("failure_summary", msg);
      process.exit(1);
    }
    fileBlocks = candidates.map((rel) => {
      const content = fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
      return `=== FILE: ${rel} ===\n${content.slice(0, 14000)}`;
    });
  }

  let retryFeedback = "";
  let lastFailureReason = "";

  for (let round = 1; round <= MAX_REPAIR_ROUNDS; round++) {
    console.log(`--- 自動修復ラウンド ${round} / ${MAX_REPAIR_ROUNDS} ---`);
    const prompt = [
      `CI ステップ「${failedStep}」が失敗しました。根本原因を特定し、最小限かつ安全な修正を JSON のみで返してください。`,
      installFailed
        ? `注意: 依存関係衝突を解消するため、package.json の既存 dependencies / devDependencies のバージョン指定のみを最小限修正してください（scripts / overrides / resolutions / build の変更や新規パッケージ追加は絶対禁止。ロックファイルは後段で自動再生成します）。`
        : `注意: 許可されたソース・テストファイルのみを最小限修正してください（最大 ${MAX_EDIT_FILES} ファイル・${MAX_DIFF_LINES} 行以内）。`,
      "出力形式 (JSON のみ、マークダウン不可):",
      '{"reason":"原因と修正内容の要約(日本語)","commitMessage":"imperative English 1-line commit message","fileEdits":[{"path":"対象相対パス","target":"元のコード断片(完全一致)","replacement":"修正後のコード断片"}]}',
      retryFeedback ? `\n前回ラウンドの失敗フィードバック（これを踏まえて修正し直してください）:\n${retryFeedback}` : "",
      "",
      `失敗ログ:\n${failureOutput.slice(-6000)}`,
      "",
      fileBlocks.join("\n\n"),
    ]
      .filter(Boolean)
      .join("\n");

    const plan = await askGeminiForPlan(apiKey, prompt);
    const applied = applyPlanEdits(plan.fileEdits, { allowPackageJson: installFailed });
    if (!applied.ok) {
      lastFailureReason = applied.error;
      console.warn(`ラウンド ${round} パッチ適用拒否: ${applied.error}`);
      rollbackWorkspace();
      retryFeedback = `パッチ適用エラー: ${applied.error}`;
      continue;
    }

    if (installFailed) {
      const regenStep = getLockfileRegenStep(pm);
      console.log(`ロックファイルを再生成しています (${regenStep.name})...`);
      const regen = runCheck(getBinName(pm), regenStep.args);
      if (!regen.ok) {
        lastFailureReason = `${regenStep.name} に失敗しました`;
        console.warn(`ラウンド ${round} ロックファイル再生成失敗:\n${regen.output.slice(-1500)}`);
        rollbackWorkspace();
        retryFeedback = `${regenStep.name} 失敗ログ:\n${regen.output.slice(-2500)}`;
        continue;
      }
    }

    console.log(`パッチ適用完了 (${applied.touched.join(", ")})。全検証を再実行します...`);
    const verified = runAllVerificationSteps({ pm, verifyStrictInstall: installFailed });
    if (!verified.ok) {
      lastFailureReason = `修正後の検証 (${verified.failedStep}) に失敗しました`;
      console.warn(`ラウンド ${round} 検証失敗 (${verified.failedStep}):\n${verified.output.slice(-1500)}`);
      rollbackWorkspace();
      retryFeedback = `修正後の検証ステップ「${verified.failedStep}」が失敗しました:\n${verified.output.slice(-2500)}`;
      continue;
    }

    const commitMsg = String(plan.commitMessage || "fix CI failure automatically")
      .replace(/[\r\n]+/g, " ")
      .slice(0, 100);
    const reason = String(plan.reason || "CI エラーを自動修復しました")
      .replace(/[\r\n]+/g, " ")
      .slice(0, 300);

    console.log(`全検証通過 (ラウンド ${round})！ commitMessage="${commitMsg}"`);
    appendStepSummary(
      [
        `### 🩹 CI Auto-Fix 成功 (ラウンド ${round}/${MAX_REPAIR_ROUNDS})`,
        `- **修正概要**: ${reason}`,
        `- **変更ファイル**: ${applied.touched.map((f) => `\`${f}\``).join(", ")}`,
        `- **通過した検証**: ${verified.passedSteps.map((s) => `\`${s}\``).join(" / ")}`,
      ].join("\n"),
    );
    setGitHubOutput("fixed", "true");
    setGitHubOutput("commit_message", commitMsg);
    setGitHubOutput("reason", reason);
    setGitHubOutput("touched_files", applied.touched.join(", "));
    setGitHubOutput("verified_steps", verified.passedSteps.join(" / "));
    return;
  }

  const finalSummary = lastFailureReason || "自動修復の全ラウンドが検証に失敗しました。";
  console.error(`自動修復を断念しました: ${finalSummary}`);
  appendStepSummary(
    [
      `### ❌ CI Auto-Fix 失敗 (${MAX_REPAIR_ROUNDS} ラウンド試行)`,
      `- **失敗ステップ**: \`${failedStep}\``,
      `- **最終理由**: ${finalSummary}`,
      "```text",
      retryFeedback.slice(-1500),
      "```",
    ].join("\n"),
  );
  setGitHubOutput("fixed", "false");
  setGitHubOutput("failure_summary", finalSummary.slice(0, 300));
  process.exit(1);
}

const isDirectEntry =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectEntry) {
  main().catch((err) => {
    console.error("CI auto-fix error:", err);
    try {
      rollbackWorkspace();
    } catch {
      // ignore
    }
    const msg = err instanceof Error ? err.message : String(err);
    appendStepSummary(`### ❌ CI Auto-Fix 異常終了\n\`\`\`text\n${msg.slice(0, 1000)}\n\`\`\``);
    setGitHubOutput("fixed", "false");
    setGitHubOutput("failure_summary", msg.slice(0, 300));
    process.exit(1);
  });
}
