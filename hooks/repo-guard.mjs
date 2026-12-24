// The rule behind the gh-repo-ban plugin: creating and deleting GitHub repos are the owner's actions alone.
// It covers OpenCode only. The shell parser is handed in, because it lives in ~/.claude/hooks/shell-statements.mjs.
//
// Denied: gh repo create|new|delete, and through gh api: DELETE repos/O/R, POST user/repos, orgs/O/repos and
// repos/O/T/generate, and the GraphQL mutations createRepository, deleteRepository, cloneTemplateRepository.
//
// KNOWN LIMITS (it prevents accidents, it is not a security boundary):
//  - commands built from variables or encoded text, gh aliases and extensions, Start-Process.
//  - a script file that calls gh, interpreter code (python -c), other clients such as curl.
//  - a GraphQL query read from a file.
//  - code that reaches a shell other than by a string, plain echo, here-string or heredoc (base64 -d | bash).
//  - $( ) inside the body of an unquoted heredoc: the body counts as data.

// ---------- the rule ----------

const BODY_FLAGS = new Set(['f', 'F', 'field', 'raw-field', 'input']);
const VALUE_FLAGS = new Set([...BODY_FLAGS, 'X', 'method', 'H', 'header', 'q', 'jq', 't', 'template', 'p', 'preview', 'cache', 'hostname']);
const MUTATIONS = /\b(?:createRepository|deleteRepository|cloneTemplateRepository)\b/;
// owner/name, which a single variable or an xargs placeholder can hold
const REPO = String.raw`(?:[^/]+\/[^/]+|\$[^/]*|\{\}|%\w+%)`;
const DELETE_REPO = new RegExp(`^repos/${REPO}$`);
const CREATE_REPO = new RegExp(`^(?:user/repos|orgs/[^/]+/repos|repos/${REPO}/generate)$`);

// anywhere() says whether the whole command names a repo mutation
function apiChangesRepos(args, anywhere) {
  let method;
  let body = false;
  const endpoints = [];
  for (let i = 0; i < args.length; i++) {
    const long = args[i].match(/^--([\w-]+)(?:=([\s\S]*))?$/);
    const short = args[i].match(/^-i*([XfFHqtp])=?([\s\S]*)$/);
    const flag = long?.[1] ?? short?.[1];
    if (!flag) {
      if (!args[i].startsWith('-')) endpoints.push(args[i]);
      continue;
    }
    if (!VALUE_FLAGS.has(flag)) continue;
    const value = (long ? long[2] : short[2] || undefined) ?? args[++i] ?? '';
    if (flag === 'X' || flag === 'method') method = value.toUpperCase();
    else if (BODY_FLAGS.has(flag)) body = true;
  }
  method ??= body ? 'POST' : 'GET';
  return endpoints.some((raw) => {
    const e = raw.replace(/^https?:\/\/[^/]+/i, '').split(/[?#]/)[0].split('/').filter(Boolean).join('/').toLowerCase();
    if (e === 'graphql') {
      // only this statement's own text counts, unless it takes the query from a variable or from its input
      const elsewhere = args.some((a) => /query=\$|^--input/.test(a));
      return elsewhere ? anywhere() : MUTATIONS.test(args.join(' '));
    }
    if (method === 'DELETE') return DELETE_REPO.test(e);
    return method === 'POST' && CREATE_REPO.test(e);
  });
}

function changesRepos(args, anywhere) {
  let i = 0;
  const next = () => {
    while (args[i]?.startsWith('-')) if (/^(?:-R|--repo|--hostname)$/.test(args[i++])) i++;
    return args[i++]?.toLowerCase() ?? '';
  };
  const group = next();
  if (group === 'repo') {
    // asking for help changes nothing; -h asks for it only at the end, since create reads it as --homepage
    return /^(?:create|new|delete)$/.test(next()) && !args.includes('--help') && args.at(-1) !== '-h';
  }
  return group === 'api' && apiChangesRepos(args.slice(i), anywhere);
}

const allow = () => ({ decision: 'allow' });
const deny = (reason) => ({ decision: 'deny', reason });
const REASON = 'Creating and deleting GitHub repos belongs to the owner: ask them to run this command. Viewing, cloning, forking and editing repos stay allowed.';

// Monitor runs a shell command too, and does not say in which shell. true stands for PowerShell.
const DIALECTS = new Map([['Bash', [false]], ['PowerShell', [true]], ['Monitor', [false, true]]]);

export function decide(input, statements) {
  const dialects = DIALECTS.get(input?.tool_name);
  const command = String(input?.tool_input?.command ?? '');
  if (!dialects || !command) return allow();
  let named;
  const anywhere = () => (named ??= MUTATIONS.test(command));
  const hit = dialects.some((ps) => statements(command, ps).some((s) => s.name === 'gh' && changesRepos(s.args, anywhere)));
  return hit ? deny(REASON) : allow();
}
