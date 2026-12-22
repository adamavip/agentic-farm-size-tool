/** Everything about the model and its limits, in one place. */
export const MODEL = "anthropic/claude-sonnet-5.6";
export const EFFORT = "medium";
/** Model calls per question. The last one must be a reply, not another tool. */
export const MAX_STEPS = 12;
/** US dollars per question. Past this the assistant must wrap up with what it has. */
export const QUESTION_BUDGET_USD = 0.5;
export const MAX_QUESTION_CHARS = 2000;
export const MAX_TURNS = 25;

const numberFrom = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return process.env[name] && Number.isFinite(value) && value >= 0 ? value : fallback;
};

export const limits = () => ({
  off: process.env.ASSISTANT_OFF === "1",
  questionsPerVisitorPerDay: numberFrom("QUESTIONS_PER_VISITOR_PER_DAY", 20),
  spendPerDayUsd: numberFrom("SPEND_PER_DAY_USD", 10),
  mcpCallsPerVisitorPerDay: numberFrom("MCP_CALLS_PER_VISITOR_PER_DAY", 500),
});
