/* ---------------------------------------------------------------------------
 * EduMan. AI Assistant
 * Role-scoped answers for Owner/Principal, Teacher/Staff, Parent/Student.
 * The route passes only data that the signed-in user may see.
 * AI_PROVIDER=ark with ARK_API_KEY sends those scoped facts to ModelArk.
 * Otherwise the assistant replies from those facts on this server.
 * ------------------------------------------------------------------------- */

import type { Role } from "../permissions";
import { fetchWithPolicy } from "../http";
import { logInfo, logWarn } from "../log";

export type RoleId = Role;

export type AssistantContext = {
  instituteName: string;
  instituteKind: string;
  roleName: string;
  facts: string[];
};

const ARK_API_KEY = process.env.ARK_API_KEY;
const ARK_MODEL_ID = process.env.ARK_MODEL_ID;

// Role‑scoped system prompts – kept short and premium
const ROLE_PROMPTS = {
  owner:
    "You are EduMan. AI Assistant for an Institute Owner/Principal. Help with institute summaries, fee overviews, attendance trends, and strategic advice. Keep answers concise, professional, and in plain English. No jargon. Do not process payments or share private student data.",
  teacher:
    "You are EduMan. AI Assistant for a Teacher/Staff member. Help with class summaries, homework explanations, attendance notes, and exam guidance. Keep answers short, practical, and classroom‑focused. Do not process payments or share private student data.",
  parent:
    "You are EduMan. AI Assistant for a Parent/Student. Help with simple summaries of your child's attendance, upcoming homework, fee balance, and school circulars. Keep answers brief, friendly, and in plain English. Do not process payments.",
};

// Pick the right prompt based on the user's role
export function getRolePrompt(role: Role): string {
  return ROLE_PROMPTS[role] || ROLE_PROMPTS.parent;
}

export function buildLocalAnswer(prompt: string, context: AssistantContext): string {
  const lower = prompt.toLowerCase();
  const facts = context.facts.slice(0, 12);
  const matched = facts.filter((fact) => {
    const words = fact.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((word) => word.length > 3);
    return words.some((word) => lower.includes(word));
  });
  const chosen = matched.length > 0 ? matched : facts;
  if (chosen.length === 0) {
    return `${context.instituteName} has no matching record for that question yet. Try asking about attendance, fees, homework, exams, or circulars.`;
  }
  return chosen.map((fact) => `• ${fact}`).join("\n");
}

// Call BytePlus ModelArk only when explicitly enabled with a scoped key.
async function callArk(
  prompt: string,
  role: Role,
  context: AssistantContext,
): Promise<string> {
  if (process.env.AI_PROVIDER !== "ark" || !ARK_API_KEY || !ARK_MODEL_ID) {
    return buildLocalAnswer(prompt, context);
  }

  const startedAt = Date.now();
  try {
    const response = await fetchWithPolicy(
      "https://ark.byteplus.com/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ARK_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: ARK_MODEL_ID,
          messages: [
            { role: "system", content: getRolePrompt(role) },
            {
              role: "user",
              content: `Institute: ${context.instituteName}\nQuestion: ${prompt}\nAvailable records:\n${context.facts.join("\n")}`,
            },
          ],
          temperature: 0.2,
          max_tokens: 500,
        }),
      },
      // One attempt only: a retried completion is billed twice.
      { label: "ark", timeoutMs: 15_000, retries: 0 },
    );

    if (!response.ok) {
      const errTxt = await response.text();
      throw new Error(`Ark API ${response.status}: ${errTxt.slice(0, 200)}`);
    }

    const data = await response.json();
    logInfo("ai.answer", { provider: "ark", role, durationMs: Date.now() - startedAt });
    return data.choices?.[0]?.message?.content ?? "No response from AI.";
  } catch (error) {
    // Fallback to the scoped local answer if Ark call fails
    logWarn("ai.fallback", {
      provider: "ark",
      role,
      durationMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : "unknown",
    });
    return buildLocalAnswer(prompt, context);
  }
}

// Public export – used by API routes
export async function getAIResponse(
  message: string,
  role: Role,
  context: AssistantContext,
): Promise<string> {
  return await callArk(message, role, context);
}