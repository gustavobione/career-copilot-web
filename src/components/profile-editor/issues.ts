import type { DraftAction, ListPath } from "@/components/profile-editor/draft-state";
import type { ProfileDraftView } from "@/lib/api/browser";

export type Issue = ProfileDraftView["issues"][number];

/**
 * Keeps the server's issues, which point at list positions, in step with a change until
 * the next answer: what changed stops being pending, and positions follow the items.
 */
export function adjustIssues(issues: Issue[], action: DraftAction): Issue[] {
  switch (action.type) {
    case "set":
      return without(issues, action.path.join("."));
    case "renameSkill":
      return without(issues, `skills.${action.index}.name`);
    case "remove":
      return reindex(issues, action.list, (i) =>
        i === action.index ? null : i > action.index ? i - 1 : i,
      );
    case "move": {
      const { index, by } = action;
      return reindex(issues, action.list, (i) =>
        i === index ? index + by : i === index + by ? index : i,
      );
    }
    default:
      return issues;
  }
}

function without(issues: Issue[], path: string) {
  return issues.filter((issue) => issue.path !== path && !issue.path.startsWith(`${path}.`));
}

/** `to` gives each position of the list its new one, or `null` when it is gone. */
function reindex(issues: Issue[], list: ListPath, to: (index: number) => number | null) {
  const prefix = `${list.join(".")}.`;
  return issues.flatMap((issue) => {
    if (!issue.path.startsWith(prefix)) return [issue];
    const [index, ...rest] = issue.path.slice(prefix.length).split(".");
    const position = to(Number(index));
    return position === null ? [] : [{ ...issue, path: `${prefix}${[position, ...rest].join(".")}` }];
  });
}
