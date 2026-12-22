import Link from "next/link";
import { z } from "zod";
import { farmTools } from "@/lib/farm/tools";
import { type DocPrompt, type DocSection, type DocTool, TOOL_PAGE } from "@/lib/docs/pages";
import { docValues, toolInfo } from "@/lib/docs/values";
import { CopyButton } from "./copy-button";

export const docLink = "text-brand-70 underline underline-offset-4 hover:text-brand-80";
const code = "rounded-sm bg-muted box-decoration-clone px-1.5 py-0.5 font-mono text-[0.85em]";

/** Text with `code` spans, and with {names} filled in from the settings. */
export function Rich({ text }: { text: string }) {
  const values = docValues();
  const filled = text.replace(/\{(\w+)\}/g, (all, name: string) => (name in values ? String(values[name]) : all));
  return (
    <>
      {filled.split(/(`[^`]+`)/).map((part, i) =>
        part.startsWith("`") ? <code key={i} className={code}>{part.slice(1, -1)}</code> : part,
      )}
    </>
  );
}

export function Heading({ children }: { children: React.ReactNode }) {
  return <h2 className="text-xl font-medium text-brand-70">{children}</h2>;
}

export function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="ml-5 list-disc space-y-1.5 marker:text-brand-60">
      {items.map((item) => <li key={item}><Rich text={item} /></li>)}
    </ul>
  );
}

/** A prompt to copy. The parts of a template that the reader replaces stand out. */
export function PromptBox({ prompt }: { prompt: DocPrompt }) {
  const template = prompt.kind === "template";
  return (
    <div className="rounded border">
      <div className="flex items-center justify-between gap-3 px-4 pt-3">
        <p className="text-xs font-semibold tracking-wide text-brand-70 uppercase">
          {template ? "Template" : "Worked example"}
          {prompt.label && <span className="font-normal tracking-normal text-muted-foreground normal-case">: {prompt.label}</span>}
        </p>
        <CopyButton text={prompt.text} />
      </div>
      <p className="px-4 pt-2 pb-4 font-serif">
        {template
          ? prompt.text.split(/(\[[^\]]+\])/).map((part, i) =>
              part.startsWith("[") ? <span key={i} className="font-sans text-[0.92em] font-semibold text-brand-70">{part}</span> : part,
            )
          : prompt.text}
      </p>
      {prompt.answer && (
        <p className="border-t bg-muted px-4 py-3 text-sm">
          <span className="font-semibold">What came back: </span>
          {prompt.answer}
        </p>
      )}
    </div>
  );
}

export function Section({ section }: { section: DocSection }) {
  return (
    <section className="flex flex-col gap-3">
      <Heading>{section.title}</Heading>
      {section.paragraphs?.map((p) => <p key={p}><Rich text={p} /></p>)}
      {section.steps && (
        <ol className="ml-5 list-decimal space-y-2 marker:font-semibold marker:text-brand-70">
          {section.steps.map((step) => <li key={step}><Rich text={step} /></li>)}
        </ol>
      )}
      {section.list && <Bullets items={section.list} />}
      {section.table && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>{section.table.columns.map((c) => <th key={c} className="border-b py-2 pr-4 font-semibold">{c}</th>)}</tr>
            </thead>
            <tbody>
              {section.table.rows.map(([first, ...rest]) => (
                <tr key={first}>
                  <th scope="row" className="border-b py-2 pr-4 align-top font-semibold whitespace-nowrap">{first}</th>
                  {rest.map((cell) => <td key={cell} className="border-b py-2 pr-4 align-top"><Rich text={cell} /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** The tools a page relies on, in the order the assistant usually runs them. */
export function ToolList({ tools }: { tools: DocTool[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1">
      {tools.map((name) => (
        <li key={name}>
          <Link href={`/docs/${TOOL_PAGE[name]}`} className="hover:underline">{toolInfo(name).title}</Link>{" "}
          <code className="font-mono text-xs text-muted-foreground">{name}</code>
        </li>
      ))}
    </ul>
  );
}

type JsonInput = { type?: string | string[]; enum?: unknown[]; default?: unknown; minimum?: number; maximum?: number; minItems?: number; maxItems?: number; description?: string; anyOf?: JsonInput[] };

/** One input of a tool in words: its kind, its limits and whether it can be left out. */
function describeInput(input: JsonInput, required: boolean) {
  const base = input.anyOf?.find((a) => a.type !== "null") ?? input;
  const types = [base.type ?? []].flat().filter((t) => t !== "null");
  const orNull = input.anyOf?.some((a) => a.type === "null") || [input.type ?? []].flat().includes("null");
  const bits = [
    base.enum ? base.enum.join(", ") : base.type === "array" ? `list of ${base.minItems} to ${base.maxItems}` : types.join(" or "),
    base.minimum !== undefined && base.maximum !== undefined ? `${base.minimum} to ${base.maximum}` : "",
    orNull ? "or null" : "",
    required ? "required" : input.default !== undefined ? `default ${JSON.stringify(input.default)}` : "optional",
  ];
  return bits.filter(Boolean).join("; ");
}

/** Every tool with its inputs, read from the tools themselves. */
export function ToolReference() {
  return (
    <section className="flex flex-col gap-3">
      <Heading>The tools and their inputs</Heading>
      <dl className="flex flex-col">
        {Object.entries(farmTools).map(([name, tool]) => {
          const schema = z.toJSONSchema(tool.inputSchema, { io: "input" }) as { properties?: Record<string, JsonInput>; required?: string[] };
          return (
            <div key={name} className="flex flex-col gap-1.5 border-b py-4 first:pt-1">
              <dt className="flex flex-wrap items-baseline gap-x-3">
                <code className="font-mono font-semibold">{name}</code>
                <Link href={`/docs/${TOOL_PAGE[name as DocTool]}`} className={`${docLink} text-sm`}>{tool.title}</Link>
              </dt>
              <dd className="text-sm">{tool.description}</dd>
              <dd>
                <ul className="flex flex-col gap-1 text-sm">
                  {Object.entries(schema.properties ?? {}).map(([key, input]) => (
                    <li key={key}>
                      <code className={code}>{key}</code>{" "}
                      <span className="text-muted-foreground">{describeInput(input, schema.required?.includes(key) ?? false)}.</span>{" "}
                      {input.description}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
