#!/usr/bin/env node
// Computes the next semantic version from Conventional Commits since the last
// `vX.Y.Z` tag, writes it to package.json / package-lock.json, prepends the
// release notes to CHANGELOG.md, and reports the result to GitHub Actions.
// It never commits, tags or pushes: the Release workflow does that.
//
//   node scripts/release.mjs --dry-run            # print the next release only
//   node scripts/release.mjs --head origin/develop --dry-run
//   node scripts/release.mjs --bump minor         # force at least a minor bump
//   node scripts/release.mjs --version 1.0.0      # exact version
//
// No dependencies, so it runs before `npm ci`.
import { execFileSync } from "node:child_process"
import { appendFileSync, readFileSync, writeFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/
const HEADER =
  /^(?<type>[a-z]+)(?:\((?<scope>[^)]+)\))?(?<bang>!)?:\s+(?<subject>.+)$/i
const BREAKING_FOOTER = /^BREAKING[ -]CHANGE:\s*(.+)/m
const CHANGELOG_MARKER = "<!-- releases -->"

const SECTIONS = [
  ["breaking", "⚠ Breaking changes"],
  ["feat", "Features"],
  ["fix", "Fixes"],
  ["perf", "Performance"],
  ["other", "Other changes"],
]

export function parseVersion(text) {
  const match = SEMVER.exec(String(text).replace(/^v/, ""))
  if (!match) throw new Error(`Not a semantic version: ${text}`)
  return match.slice(1, 4).map(Number)
}

/** Classifies one commit. Commits that do not follow Conventional Commits are "other". */
export function parseCommit({ sha, subject, body = "" }) {
  const header = HEADER.exec(subject.trim())
  const footer = BREAKING_FOOTER.exec(body)
  if (!header) {
    return {
      sha,
      type: "other",
      scope: undefined,
      subject: subject.trim(),
      breaking: Boolean(footer),
    }
  }
  const type = header.groups.type.toLowerCase()
  return {
    sha,
    type: ["feat", "fix", "perf"].includes(type) ? type : "other",
    scope: header.groups.scope,
    subject: header.groups.subject.trim(),
    breaking: Boolean(header.groups.bang || footer),
    breakingNote: footer?.[1]?.trim(),
  }
}

/**
 * Picks the bump for a set of parsed commits. Any commit releases at least a
 * patch, so every production deploy gets a version. Before 1.0.0 a breaking
 * change bumps the minor version; 1.0.0 is cut on purpose with --version.
 */
export function decideBump(commits, currentVersion, minimum = "auto") {
  const order = ["none", "patch", "minor", "major"]
  const [major] = parseVersion(currentVersion)
  let bump = commits.length === 0 ? "none" : "patch"
  if (commits.some((commit) => commit.type === "feat")) bump = "minor"
  if (commits.some((commit) => commit.breaking))
    bump = major === 0 ? "minor" : "major"
  if (minimum !== "auto" && order.indexOf(minimum) > order.indexOf(bump))
    bump = minimum
  return bump
}

export function bumpVersion(version, bump) {
  const [major, minor, patch] = parseVersion(version)
  if (bump === "major") return `${major + 1}.0.0`
  if (bump === "minor") return `${major}.${minor + 1}.0`
  if (bump === "patch") return `${major}.${minor}.${patch + 1}`
  return version
}

export function renderNotes({ version, previousTag, commits, repo, date }) {
  const tag = `v${version}`
  const heading =
    repo && previousTag
      ? `## [${version}](https://github.com/${repo}/compare/${previousTag}...${tag}) (${date})`
      : `## ${version} (${date})`
  const line = (commit, text = commit.subject) => {
    const scope = commit.scope ? `**${commit.scope}:** ` : ""
    const short = commit.sha.slice(0, 7)
    const link = repo
      ? `[${short}](https://github.com/${repo}/commit/${commit.sha})`
      : short
    return `- ${scope}${text} (${link})`
  }
  const blocks = [heading]
  for (const [key, title] of SECTIONS) {
    const items =
      key === "breaking"
        ? commits
            .filter((commit) => commit.breaking)
            .map((commit) =>
              line(commit, commit.breakingNote ?? commit.subject)
            )
        : commits
            .filter((commit) => commit.type === key)
            .map((commit) => line(commit))
    if (items.length > 0) blocks.push(`### ${title}\n\n${items.join("\n")}`)
  }
  if (commits.length === 0)
    blocks.push("No changes since the previous release.")
  return `${blocks.join("\n\n")}\n`
}

export function insertIntoChangelog(changelog, notes) {
  if (!changelog.includes(CHANGELOG_MARKER)) {
    throw new Error(`CHANGELOG.md must contain the ${CHANGELOG_MARKER} marker`)
  }
  return changelog.replace(
    CHANGELOG_MARKER,
    `${CHANGELOG_MARKER}\n\n${notes.trimEnd()}`
  )
}

function git(...args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim()
}

function tryGit(...args) {
  try {
    return git(...args)
  } catch {
    return undefined
  }
}

function readCommits(range) {
  const raw = git(
    "log",
    "--no-merges",
    "--reverse",
    "--format=%H%x1f%s%x1f%b%x1e",
    range
  )
  return (
    raw
      .split("\x1e")
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry) => {
        const [sha, subject, body] = entry.split("\x1f")
        return { sha, subject, body }
      })
      // The workflow's own version-bump commits are bookkeeping, not changes.
      .filter((commit) => !/^chore\(release\):/.test(commit.subject))
  )
}

function repoSlug() {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY
  const url = tryGit("remote", "get-url", "origin") ?? ""
  return /github\.com[:/](.+?)(?:\.git)?$/.exec(url)?.[1]
}

function parseArgs(argv) {
  const args = { dryRun: false, bump: "auto", version: "", head: "HEAD" }
  for (let index = 0; index < argv.length; index++) {
    const flag = argv[index]
    if (flag === "--dry-run") args.dryRun = true
    else if (flag === "--bump") args.bump = argv[++index] || "auto"
    else if (flag === "--version")
      args.version = (argv[++index] || "").replace(/^v/, "")
    else if (flag === "--head") args.head = argv[++index] || "HEAD"
    else throw new Error(`Unknown option ${flag}`)
  }
  if (!["auto", "patch", "minor", "major"].includes(args.bump)) {
    throw new Error(
      `--bump must be auto, patch, minor or major (got ${args.bump})`
    )
  }
  if (args.version) parseVersion(args.version)
  return args
}

function output(values) {
  if (!process.env.GITHUB_OUTPUT) return
  for (const [key, value] of Object.entries(values)) {
    appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`)
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  const config = JSON.parse(readFileSync("release.config.json", "utf8"))
  const previousTag = tryGit(
    "describe",
    "--tags",
    "--abbrev=0",
    "--match",
    "v[0-9]*.[0-9]*.[0-9]*",
    args.head
  )
  // Before the first tag exists, the baseline in release.config.json stands in
  // for it: the version and commit that were already in production.
  const currentVersion = previousTag
    ? previousTag.slice(1)
    : config.baselineVersion
  const since = previousTag ?? config.baselineSha
  const commits = readCommits(`${since}..${args.head}`).map(parseCommit)

  let version
  if (args.version) {
    if (tryGit("rev-parse", "-q", "--verify", `refs/tags/v${args.version}`)) {
      throw new Error(`Tag v${args.version} already exists`)
    }
    version = args.version
  } else {
    const bump = decideBump(commits, currentVersion, args.bump)
    if (bump === "none") {
      console.log(
        `Nothing to release: no commits since ${previousTag ?? `baseline ${since.slice(0, 7)}`}.`
      )
      output({ released: "false" })
      return
    }
    version = bumpVersion(currentVersion, bump)
  }

  const notes = renderNotes({
    version,
    previousTag,
    commits,
    repo: repoSlug(),
    date: new Date().toISOString().slice(0, 10),
  })
  console.log(
    `Current: ${currentVersion} (${previousTag ?? "baseline"}) -> next: v${version} from ${commits.length} commit(s)\n`
  )
  console.log(notes)
  if (args.dryRun) return

  writeFileSync(
    "CHANGELOG.md",
    insertIntoChangelog(readFileSync("CHANGELOG.md", "utf8"), notes)
  )
  writeFileSync(".release-notes.md", notes)
  const npmArgs = [
    "version",
    version,
    "--no-git-tag-version",
    "--allow-same-version",
  ]
  // npm is npm.cmd on Windows, which only runs through cmd.exe.
  if (process.platform === "win32")
    execFileSync("cmd.exe", ["/d", "/c", "npm", ...npmArgs], {
      stdio: "inherit",
    })
  else execFileSync("npm", npmArgs, { stdio: "inherit" })
  output({ released: "true", version, tag: `v${version}` })
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    main()
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
}
