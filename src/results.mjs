import { PublicError } from "./client.mjs";

function strings(value, keys) {
  return Object.fromEntries(keys.filter((key) => typeof value?.[key] === "string")
    .map((key) => [key, value[key]]));
}

const articleFields = ["slug", "title", "summary", "status", "updatedAt"];
const paragraphs = (value) => Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
const invalid = () => new PublicError("INVALID_RESPONSE", "Creator OS returned an unexpected JSON response.");

export function formatResult(command, result) {
  switch (command) {
    case "status":
      if (result.ok === true || result.healthy === true) return { reachable: true };
      if (result.ok === false || result.healthy === false) {
        throw new PublicError("UNHEALTHY", "The service reports an unhealthy state.");
      }
      throw invalid();
    case "auth status":
      if (result.authenticated === true || (result.authenticated === undefined && result.ok === true)) {
        return { authenticated: true };
      }
      throw new PublicError("AUTH_REQUIRED", "Creator OS did not accept the credential.", 3);
    case "articles list":
      if (!Array.isArray(result.items)) throw invalid();
      return { items: result.items.filter((item) => typeof item?.slug === "string")
        .map((item) => strings(item, articleFields)) };
    case "articles get": {
      if (typeof result.slug !== "string") throw invalid();
      const content = result.content ?? {};
      const sections = Array.isArray(content.sections) ? content.sections : [];
      return {
        ...strings(result, articleFields),
        content: {
          intro: paragraphs(content.intro),
          sections: sections
            .filter((section) => section !== null && typeof section === "object" && !Array.isArray(section))
            .map((section) => ({
              ...strings(section, ["title", "highlight"]),
              paragraphs: paragraphs(section.paragraphs),
            })),
          outro: paragraphs(content.outro),
        },
      };
    }
    case "jobs get":
      if (typeof result.job?.status !== "string") throw invalid();
      return strings(result.job, ["id", "status", "articleSlug"]);
    default:
      throw invalid();
  }
}
