// Cases for repo-guard.mjs. hooks/pre-commit runs them; by hand: node hooks/repo-guard.test.mjs
// TIMINGS=1 also prints how long the large inputs take.
// The commands are only strings handed to decide(); nothing here runs them.
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { decide as rule } from './repo-guard.mjs';

const { statements } = await import(pathToFileURL(join(homedir(), '.claude/hooks/shell-statements.mjs')).href);
const decide = (input) => rule(input, statements);

const run = (c, t) => decide({ tool_name: t, tool_input: { command: c }, cwd: 'C:/x' });
const EXE = 'C:\\Program Files\\GitHub CLI\\gh.exe';
const GQL = (m) => `gh api graphql -f query='mutation { ${m}(input: {}) { clientMutationId } }'`;

// [want, shells, commands]
const BOTH = ['Bash', 'PowerShell'];
const table = [
  ['deny', BOTH, [
    'gh repo delete o/r',
    'gh repo create x --private',
    'gh repo new x',
    'gh.exe repo delete o/r',
    'GH repo delete o/r',
    '"/usr/bin/gh" repo delete',
    `"${EXE}" repo delete o/r`,
    '(gh repo delete o/r)',
    '$(gh repo create x)',
    'echo "$(gh repo create x)"',
    'bash -c "gh repo delete o/r"',
    "bash -lc 'gh repo delete o/r'",
    'pwsh -Command "gh repo delete o/r"',
    'pwsh -NoProfile -c "gh repo delete o/r"',
    'pwsh "gh repo delete o/r"',
    'pwsh -NoProfile -ExecutionPolicy Bypass "gh repo delete o/r"',
    'cmd /c "gh repo delete o/r"',
    'eval "gh repo delete o/r"',
    'iex "gh repo delete o/r"',
    'cd x\ngh repo delete o/r',
    'cd x\r\ngh repo delete o/r',
    'true && gh repo delete o/r',
    'true; gh repo delete o/r',
    '(true) && gh repo delete o/r',
    'x=$(date) gh repo delete o/r',
    'echo y | gh repo delete o/r',
    'GH_HOST=x gh repo delete o/r',
    'env GH_HOST=x gh repo delete o/r',
    'gh -R o/r repo delete',
    'gh repo --hostname x delete o/r',
    'gh repo create x -h https://example.com',
    'if true; then gh repo delete o/r; fi',
    // wrappers and the values of their flags
    'echo o/r | xargs gh repo delete',
    'cat l | xargs -I {} gh repo delete {}',
    'cat l | xargs -I % gh repo delete %',
    "cat l | xargs -d '\\n' gh repo delete",
    'cat l | xargs -0 -n 1 gh repo delete',
    'timeout -s KILL 30 gh repo delete o/r',
    'timeout 30 gh repo delete o/r',
    'sudo -u bob gh repo delete o/r',
    'sudo -nu bob gh repo delete o/r',
    'env -u X gh repo delete o/r',
    'winpty gh repo delete o/r',
    'nice -n 5 gh repo delete o/r',
    'npx gh repo delete o/r',
    'wsl gh repo delete o/r',
    'wsl -d Ubuntu -- gh repo delete o/r',
    'find . -name x -exec gh repo delete o/r \\;',
    // api
    'gh api -X DELETE repos/o/r',
    'gh api -XDELETE repos/o/r',
    'gh api repos/o/r --method=DELETE',
    'gh api --method DELETE repos/o/r',
    'gh api -X delete "repos/o/r"',
    'gh api -X DELETE /repos/o/r/',
    'gh api -X DELETE repos/{owner}/{repo}',
    'gh api -iXDELETE repos/o/r',
    'gh api -X DELETE https://api.github.com/repos/o/r',
    'gh api -H "Accept: x" -X DELETE repos/o/r',
    'gh api &>log -X DELETE repos/o/r',
    'gh api user/repos -f name=x',
    'gh api /user/repos -F name=x',
    'gh api user/repos --field name=x',
    'gh api user/repos --raw-field=name=x',
    'gh api user/repos -fname=x',
    'gh api user/repos --input body.json',
    'gh api orgs/o/repos -X POST',
    'gh api -X POST repos/o/t/generate',
    // one variable holding owner/name
    'gh api -X DELETE "repos/$REPO"',
    'gh api -X DELETE repos/${REPO}',
    'cat l | xargs -I {} gh api -X DELETE repos/{}',
    'gh api -X DELETE "repos/$(cat name)"',
    'gh api -X POST "repos/$TEMPLATE/generate" -f name=x',
    GQL('createRepository'),
    GQL('deleteRepository'),
    GQL('cloneTemplateRepository'),
    "gh api graphql -f query='mutation { deleteRepository }' | grep x",
    "q='mutation { deleteRepository }'; gh api graphql -f query=\"$q\"",
    "echo '{\"query\":\"mutation { deleteRepository }\"}' | gh api graphql --input -",
    // text fed to a shell
    'echo "gh repo delete o/r" | bash',
    "printf 'gh repo delete\\n' | sh",
    'echo -e "gh repo delete o/r" | bash',
    'echo "gh repo delete o/r" | pwsh',
    'echo "gh repo delete o/r" | pwsh -NoProfile -c -',
    'echo "gh repo delete o/r" | bash -s',
    "x=$(cat <<EOF\nit's\nEOF)\ngh repo delete o/r",
    'cmd /c "gh api -X DELETE repos/%REPO%"',
    'gh api -X DELETE "repos/o/r?x=1"',
    'timeout --signal KILL 5m gh repo delete o/r',
    'sudo -- gh repo delete o/r',
    '2>/dev/null gh repo delete o/r',
    'gh api -X POST "user/repos?x=1"',
    'bash <<< "gh repo delete o/r"',
    "bash <<'EOF'\ngh repo delete o/r\nEOF",
    "cat <<'EOF' | bash\ngh repo delete o/r\nEOF",
    '"gh repo delete o/r" | iex',
    "@'\ngh repo delete o/r\n'@ | iex",
    // comments and data around a real command
    "# don't\ngh repo delete o/r",
    "gh repo view o/r # it's fine\ngh repo delete o/r",
    "cat <<'END-DOC'\nit's\nEND-DOC\ngh repo delete o/r",
    "cat <<\\EOF\nit's\nEOF\ngh repo delete o/r",
    "cat <<A <<B\n1\nA\nit's\nB\ngh repo delete o/r",
    'echo $((1<<2))\ngh repo delete o/r',
    'cat <<NEVER\ngh repo delete o/r',
  ]],
  ['deny', ['PowerShell'], [
    `& "${EXE}" repo delete o/r`,
    `& '${EXE}' repo delete o/r`,
    'C:\\tools\\gh.exe repo delete o/r',
    "$env:GH_HOST='x'; gh repo delete o/r",
    '$r = gh repo create x',
    '[string]$out = gh repo delete o/r',
    '$out += gh repo delete o/r',
    '$out=gh repo delete o/r',
    'gh repo `\ndelete o/r',
    'gh api `\n  -X DELETE repos/o/r',
    '& { gh repo delete o/r }',
    '1..3|%{gh repo delete $_}',
    'if($a){ls}else{gh repo create y}',
    'try{gh repo delete o/r}catch{}',
    "<# it's #> gh repo delete o/r",
    "<#\n don't \n#>\ngh repo delete o/r",
    '$x = @"\n$(gh repo delete o/r)\n"@',
    'gh api -X DELETE "repos/$($r.nameWithOwner)"',
    "$q = @'\nmutation { deleteRepository(input: {}) { clientMutationId } }\n'@\ngh api graphql -f query=$q",
  ]],
  ['deny', ['Bash'], [
    'gh repo \\\ndelete o/r',
    'gh api \\\n  -X DELETE repos/o/r',
    'echo `gh repo delete o/r`',
    "echo $'don\\'t'; gh repo delete o/r",
    'echo \\"; gh repo delete o/r',
    'echo "`gh repo delete o/r`"',
  ]],
  // a ( the parser never sees closed must not lose what came before it
  ['deny', ['Bash'], ['gh repo delete o/r ${x/(/}']],
  ['allow', ['Bash'], [
    'echo "x \\"; gh repo delete o/r"',
    "echo $'x\\'; gh repo delete o/r'",
  ]],
  ['allow', ['PowerShell'], [
    'echo "a ""; gh repo delete o/r"',
    'pwsh -c "echo ""x; gh repo delete o/r"""',
  ]],
  ['allow', BOTH, [
    'git commit -m "block gh repo delete"',
    "git commit -m 'x; gh repo delete o/r'",
    'echo "gh repo delete o/r"',
    "grep 'gh repo delete' notes.txt",
    'echo gh repo delete',
    '# gh repo delete o/r',
    'ls # ; gh repo delete o/r',
    'echo "gh repo delete o/r" | grep repo',
    'xargs -I {} echo gh repo delete {}',
    "cat > run.sh <<'EOF'\ngh repo create x\nEOF",
    "bash deploy.sh <<'EOF'\ngh repo create x\nEOF",
    "git commit -m \"$(cat <<'EOF'\nblock it\n\ngh repo delete is banned\nEOF\n)\"",
    "cat > notes.md <<EOF\ngh repo delete o/r\nEOF",
    "$x = @'\nit's\ngh repo delete o/r\n'@",
    "git commit -m @'\nblock it\ngh repo delete is banned\n'@",
    'gh repo delete --help',
    'gh repo delete o/r --help',
    'gh repo create -h',
    'gh repo view o/r',
    'gh repo clone o/r',
    'gh repo fork o/r',
    'gh repo list',
    'gh repo edit o/r --description "delete me"',
    'gh pr list',
    'gh pr create --title "gh repo delete"',
    'gh api repos/o/r',
    'gh api user/repos',
    'gh api -X GET user/repos -f per_page=5',
    'gh api repos/o/r; curl -X POST https://example.com',
    'gh api repos/o/r && curl -X DELETE https://example.com/repos/o/r',
    'gh api -X DELETE repos/o/r/git/refs/heads/x',
    'gh api -X DELETE "repos/$REPO/git/refs/heads/x"',
    'gh api -X POST repos/o/r/forks',
    'gh api repos/o/r/forks -f name=x',
    'gh api -X POST repos/o/r/issues -f title=createRepository',
    "gh api graphql -f query='query { viewer { login } }'",
    "gh api graphql -f query='query { viewer { login } }' | grep createRepository",
    "gh api graphql -f query='query($o: String!) { x }' -f o=y; echo createRepository",
    'gh api repos/o/r --jq ".name" 2>&1',
  ]],
];

let bad = 0;
let count = 0;
const check = (want, c, t) => {
  count++;
  const got = run(c, t).decision;
  if (got !== want) { bad++; console.log(`FAIL want ${want} got ${got} (${t}): ${JSON.stringify(c)}`); }
};
for (const [want, shells, commands] of table) for (const c of commands) for (const t of shells) check(want, c, t);

// Monitor takes a shell command too, in either dialect
check('deny', 'gh repo delete o/r', 'Monitor');
check('deny', 'gh api `\n -X DELETE repos/o/r', 'Monitor');
check('deny', 'gh api \\\n -X DELETE repos/o/r', 'Monitor');
check('allow', 'gh pr list', 'Monitor');

for (const input of [{ tool_name: 'Read', tool_input: { file_path: 'gh repo delete' } }, { tool_name: 'Bash', tool_input: {} }, {}]) {
  count++;
  if (decide(input).decision !== 'allow') { bad++; console.log('FAIL want allow: ' + JSON.stringify(input)); }
}

// the hook has a 10 s limit that blocks the call, so the time must grow with the length, not with its square
const big = (unit) => unit.repeat(Math.ceil(200_000 / unit.length));
const large = [
  big('a | '), big('<<AB_c '), big('<<AB_c\n'), "x = @'\n" + big('std::cout << "v" << x << std::endl;\n') + "'@",
  big('a { } } '), big('x{'), big('( '), big('$( "'), big('eval '), big("@' \n"), big("@'\n' "), big('echo x | bash; '), big('gh api graphql -f query=$q; '),
];
for (const c of large) {
  for (const t of BOTH) {
    count++;
    const from = performance.now();
    run(c, t);
    const ms = performance.now() - from;
    if (process.env.TIMINGS) console.log(`${Math.round(ms)} ms ${t} ${JSON.stringify(c.slice(0, 20))}`);
    if (ms > 3000) { bad++; console.log(`FAIL slow ${Math.round(ms)} ms (${t}): ${JSON.stringify(c.slice(0, 30))}`); }
  }
}

console.log(`repo-guard: ${count} cases, ${bad} failures`);
process.exit(bad ? 1 : 0);
