// CI build helper: fetch the standalone canvas source (public repo),
// build client/ standalone bundle into web/, and sync the Windows shell.
// Runs only in GitHub Actions (windows-latest) during `npm install`.
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = __dirname;
const tmp = path.join(root, ".standalone-src");
const tgz = path.join(root, ".standalone-src.tar.gz");

function run(cmd, args, cwd) {
  console.log("+", cmd, args.join(" "));
  const r = spawnSync(cmd, args, { cwd: cwd || root, stdio: "inherit", shell: true });
  if (r.status !== 0) { console.error("FAILED", cmd, r.status); process.exit(r.status || 1); }
}
async function main() {
  if (fs.existsSync(path.join(root, "web", "index.html")) && process.env.SKIP_STANDALONE_BUILD === "1") return;
  const url = "https://codeload.github.com/shuting52/muse-canvas-source/tar.gz/refs/heads/main";
  console.log("downloading", url);
  const res = await fetch(url);
  if (!res.ok) { console.error("download failed", res.status); process.exit(1); }
  fs.writeFileSync(tgz, Buffer.from(await res.arrayBuffer()));
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  run("tar", ["-xzf", tgz, "-C", tmp, "--strip-components=1"]);
  // Sync Windows shell (main process, icons) from standalone source.
  fs.cpSync(path.join(tmp, "platforms/windows/src"), path.join(root, "src"), { recursive: true, force: true });
  if (fs.existsSync(path.join(tmp, "platforms/windows/build"))) {
    fs.cpSync(path.join(tmp, "platforms/windows/build"), path.join(root, "build"), { recursive: true, force: true });
  }
  // Build standalone client bundle.
  run("npm", ["install", "-g", "bun"]);
  run("bun", ["install"], tmp);
  run("bun", ["run", "build:standalone:windows"], tmp);
  const builtWeb = path.join(tmp, "platforms/windows/web");
  if (!fs.existsSync(path.join(builtWeb, "index.html"))) { console.error("web build missing"); process.exit(1); }
  fs.rmSync(path.join(root, "web"), { recursive: true, force: true });
  fs.cpSync(builtWeb, path.join(root, "web"), { recursive: true });
  // Also keep a web zip beside the exe build output for release/manual hosting.
  console.log("standalone web ready:", fs.readdirSync(path.join(root, "web")).join(", "));
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.rmSync(tgz, { force: true });
}
main().catch((e) => { console.error(e); process.exit(1); });
