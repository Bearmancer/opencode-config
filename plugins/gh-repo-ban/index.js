// Owner ban: no gh repo subcommands from any session. Repo creation and
// deletion are the owner's actions alone. Registered in
// ~/.config/opencode/opencode.jsonc plugins.

const MESSAGE =
  "gh-repo-ban: gh repo is banned by the owner. Repo creation and deletion belong to the owner; ask before running any gh repo command.";

const API_MESSAGE =
  "gh-repo-ban: creating or deleting repos through gh api is banned by the owner as well as gh repo. Ask before running it.";

const GH_API = /(^|[;&|\s])gh\s+api(\s|$)/i;
const VERB = /(?:-X|--method|--request)\s*["']?(POST|DELETE)/i;
const CREATE_USER_REPO = /user\/repos/i;
const CREATE_FORK = /repos\/[^\/\s"']+\/[^\/\s"']+\/forks/i;
// A repo-level DELETE path: exactly two segments after /repos/, ending the token.
const DELETE_REPO = /repos\/[^\/\s"']+\/[^\/\s"']+(?=["'\s;|&)]|$)/i;

export default {
  id: "gh-repo-ban",
  async setup(ctx) {
    await ctx.tool.hook("execute.before", (event) => {
      const tool = String(event.tool);
      if (tool !== "bash" && tool !== "shell") return;
      const cmd = String((event.input || {}).command || "");
      if (/(^|[;&|\s])gh\s+repo(\s|$)/i.test(cmd)) {
        throw new Error(MESSAGE);
      }
      if (GH_API.test(cmd) && VERB.test(cmd)) {
        if (CREATE_USER_REPO.test(cmd) || CREATE_FORK.test(cmd) || DELETE_REPO.test(cmd)) {
          throw new Error(API_MESSAGE);
        }
      }
    });
  },
};
