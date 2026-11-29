import { describe, expect, it } from "vitest"
import {
  bumpVersion,
  decideBump,
  insertIntoChangelog,
  parseCommit,
  renderNotes,
} from "./release.mjs"

const commit = (subject, body = "") =>
  parseCommit({ sha: "abcdef1234567890", subject, body })

describe("release versioning", () => {
  it("classifies conventional and plain commits", () => {
    expect(commit("feat(staff): edit permissions")).toMatchObject({
      type: "feat",
      scope: "staff",
      breaking: false,
    })
    expect(commit("fix: tighten copy")).toMatchObject({
      type: "fix",
      scope: undefined,
    })
    expect(commit("chore(deps): bump vite")).toMatchObject({ type: "other" })
    expect(commit("Let people choose their own PIN.")).toMatchObject({
      type: "other",
      subject: "Let people choose their own PIN.",
    })
    expect(commit("feat(api)!: drop v1 field")).toMatchObject({
      breaking: true,
    })
    expect(
      commit("refactor: x", "BREAKING CHANGE: orders need a shift")
    ).toMatchObject({
      breaking: true,
      breakingNote: "orders need a shift",
    })
  })

  it("bumps from the commits since the last release", () => {
    expect(decideBump([], "0.1.0")).toBe("none")
    expect(decideBump([commit("chore: tidy")], "0.1.0")).toBe("patch")
    expect(decideBump([commit("fix: a"), commit("feat: b")], "0.1.0")).toBe(
      "minor"
    )
    expect(decideBump([commit("feat!: b")], "0.4.2")).toBe("minor")
    expect(decideBump([commit("feat!: b")], "1.4.2")).toBe("major")
    expect(decideBump([commit("fix: a")], "1.0.0", "minor")).toBe("minor")
    expect(decideBump([commit("feat: a")], "1.0.0", "patch")).toBe("minor")
    expect(bumpVersion("0.1.0", "minor")).toBe("0.2.0")
    expect(bumpVersion("1.2.3", "major")).toBe("2.0.0")
    expect(bumpVersion("1.2.3", "patch")).toBe("1.2.4")
  })

  it("groups notes and prepends them under the changelog marker", () => {
    const notes = renderNotes({
      version: "0.3.0",
      previousTag: "v0.2.0",
      commits: [
        commit("fix(menu): photos"),
        commit("feat(staff)!: overrides"),
        commit("docs: readme"),
      ],
      repo: "Forge-SE/example",
      date: "2026-11-29",
    })
    expect(notes).toContain(
      "## [0.3.0](https://github.com/Forge-SE/example/compare/v0.2.0...v0.3.0) (2026-11-29)"
    )
    expect(notes.indexOf("### ⚠ Breaking changes")).toBeLessThan(
      notes.indexOf("### Features")
    )
    expect(notes.indexOf("### Features")).toBeLessThan(
      notes.indexOf("### Fixes")
    )
    expect(notes).toContain(
      "- **menu:** photos ([abcdef1](https://github.com/Forge-SE/example/commit/abcdef1234567890))"
    )
    expect(notes).toContain("### Other changes\n\n- readme")

    const changelog = insertIntoChangelog(
      "# Changelog\n\n<!-- releases -->\n\n## 0.2.0\n",
      notes
    )
    expect(changelog.indexOf("## [0.3.0]")).toBeLessThan(
      changelog.indexOf("## 0.2.0")
    )
    expect(() => insertIntoChangelog("# Changelog\n", notes)).toThrow(/marker/)
  })
})
