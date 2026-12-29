/**
 * Publishes the last commit to GitHub Pages (the gh-pages branch).
 *
 *   npm run deploy                 builds the commit and publishes it
 *   npm run deploy -- --dry-run    everything except the push
 *
 * Uncommitted changes are never published: the build is made in a temporary copy of the commit.
 * It replaces "ng deploy", which passes the names of all the files on the site to one Git command;
 * there are more of them than a Windows command line can hold.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE_HREF = '/pdr-test/';
const BRANCH = 'gh-pages';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dryRun = process.argv.includes('--dry-run');

const run = (command, args, cwd) => execFileSync(command, args, { cwd, stdio: 'inherit' });
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1e9 }).trim();

/** The service worker refuses files whose content differs from its list, so check what Git has really stored. */
function checkHashes(pages) {
    const { hashTable } = JSON.parse(git(pages, 'show', 'HEAD:ngsw.json'));
    const files = Object.entries(hashTable).map(([url, hash]) => [url.slice(BASE_HREF.length), hash]);
    const output = execFileSync('git', ['cat-file', '--batch'], {
        cwd: pages,
        input: files.map(([file]) => `HEAD:${file}\n`).join(''),
        maxBuffer: 1e9,
    });

    // Each answer is "<id> blob <size>\n<content>\n" or "<name> missing\n".
    let offset = 0;
    const wrong = files.filter(([, hash]) => {
        const lineEnd = output.indexOf('\n', offset);
        const [, type, size] = output.toString('utf8', offset, lineEnd).split(' ');
        offset = lineEnd + 1;
        if (type !== 'blob') {
            return true;
        }
        const content = output.subarray(offset, offset + Number(size));
        offset += Number(size) + 1;
        return createHash('sha1').update(content).digest('hex') !== hash;
    });
    if (wrong.length) {
        throw new Error(`${wrong.length} files differ from ngsw.json, e.g. ${wrong[0][0]}`);
    }
    console.log(`Checked ${files.length} files`);
}

const commit = git(root, 'log', '-1', '--format=%h %s');
console.log(`Publishing ${commit}`);
if (git(root, 'status', '--porcelain')) {
    console.warn('There are uncommitted changes: they will not be published.');
}

const temp = mkdtempSync(join(tmpdir(), 'pdr-deploy-'));
const source = join(temp, 'source');
const pages = join(temp, 'pages');
const modules = join(source, 'node_modules');

try {
    git(root, 'worktree', 'add', '--detach', source, 'HEAD');
    symlinkSync(join(root, 'node_modules'), modules, 'junction');
    run(process.execPath, [join(modules, '@angular/cli/bin/ng.js'), 'build', `--base-href=${BASE_HREF}`], source);

    git(temp, 'clone', '--quiet', '--depth', '1', '--branch', BRANCH, git(root, 'remote', 'get-url', 'origin'), pages);
    git(pages, 'rm', '-r', '--quiet', '.');
    cpSync(join(source, 'dist/pgr-test/browser'), pages, { recursive: true });
    // Addresses inside the app do not exist as files: GitHub Pages opens the app through its 404 page.
    copyFileSync(join(pages, 'index.html'), join(pages, '404.html'));
    writeFileSync(join(pages, '.nojekyll'), '');

    git(pages, 'add', '--all');
    git(pages, 'commit', '--quiet', '-m', `Deploy ${commit}`);
    checkHashes(pages);

    if (dryRun) {
        console.log('Dry run: nothing is published');
    } else {
        run('git', ['push', 'origin', BRANCH], pages);
        console.log('Published; the site updates in about a minute');
    }
} finally {
    // The link goes first, so that deleting the copy cannot reach the real node_modules.
    if (existsSync(modules)) {
        unlinkSync(modules);
    }
    rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
    git(root, 'worktree', 'prune');
}
