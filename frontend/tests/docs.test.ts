import { describe, expect, it } from "vitest";
import { DOC_GROUPS, DOC_PAGES, TOOL_PAGE, docBySlug } from "@/lib/docs/pages";
import { farmTools } from "@/lib/farm/tools";

describe("docs pages", () => {
  it("explain every tool, and name no tool that does not exist", () => {
    const known = [...Object.keys(farmTools), "write_brief"].sort();
    expect(Object.keys(TOOL_PAGE).sort()).toEqual(known);
    for (const [tool, slug] of Object.entries(TOOL_PAGE)) expect(docBySlug(slug)?.tools, `${tool} on ${slug}`).toContain(tool);
    for (const page of DOC_PAGES) for (const tool of page.tools) expect(known, page.slug).toContain(tool);
  });

  it("have unique addresses, a known group and links that lead somewhere", () => {
    expect(new Set(DOC_PAGES.map((p) => p.slug)).size).toBe(DOC_PAGES.length);
    for (const page of DOC_PAGES) {
      expect(page.slug).toMatch(/^[a-z-]+$/);
      expect(DOC_GROUPS).toContain(page.group);
      expect(page.related.length).toBeGreaterThan(0);
      for (const slug of page.related) expect(docBySlug(slug), `${page.slug} links to ${slug}`).toBeDefined();
      expect(page.related).not.toContain(page.slug);
    }
  });

  it("give every page about a tool a template and a worked example with its answer", () => {
    for (const page of DOC_PAGES.filter((p) => p.group === "Questions and tools")) {
      const prompts = page.ask?.prompts ?? [];
      expect(prompts.some((p) => p.kind === "template" && /\[[^\]]+\]/.test(p.text)), `${page.slug} template`).toBe(true);
      expect(prompts.some((p) => p.kind === "example" && p.answer), `${page.slug} example`).toBe(true);
    }
    for (const prompt of DOC_PAGES.flatMap((p) => p.ask?.prompts ?? [])) {
      if (prompt.kind === "example") expect(prompt.text, "an example has nothing left to replace").not.toMatch(/\[[^\]]+\]/);
    }
  });
});
