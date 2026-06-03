import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import ffmpegPath from "ffmpeg-static";

const root = resolve(new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const publicDir = join(root, "public");
const tempDir = join(root, "generated", "impact-video-frames");
const htmlPath = join(publicDir, "impact-video-slides.html");
const output = join(publicDir, "evantor-ai-impact-loop-4k-v2.mp4");
const width = 3840;
const height = 2160;
const fps = 30;
const slideCount = 7;
const slideDuration = 4.8;
const transitionDuration = 0.72;
const transitions = ["smoothleft", "circleopen", "wipeup", "smoothright", "horzopen", "slidedown"];
const chromeCandidates = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
];

const chromePath = chromeCandidates.find((candidate) => existsSync(candidate));
if (!chromePath) {
  throw new Error("Chrome or Edge was not found. Install one browser to render the 4K artboards.");
}

mkdirSync(publicDir, { recursive: true });
rmSync(tempDir, { recursive: true, force: true });
mkdirSync(tempDir, { recursive: true });

function fileUrl(path, slide) {
  return `file:///${path.replace(/\\/g, "/")}?slide=${slide}`;
}

function run(command, args, label) {
  console.log(label);
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

for (let slide = 1; slide <= slideCount; slide += 1) {
  const frame = join(tempDir, `slide-${slide}.png`);
  run(
    chromePath,
    [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      `--window-size=${width},${height}`,
      `--screenshot=${frame}`,
      fileUrl(htmlPath, slide)
    ],
    `Rendering 4K slide ${slide}/${slideCount}`
  );
}

const ffmpegInputs = [];
for (let slide = 1; slide <= slideCount; slide += 1) {
  ffmpegInputs.push("-loop", "1", "-t", String(slideDuration), "-i", join(tempDir, `slide-${slide}.png`));
}

const prepared = [];
for (let i = 0; i < slideCount; i += 1) {
  const zoom = i % 2 === 0 ? "1+0.00016*on" : "1.032-0.00016*on";
  prepared.push(
    `[${i}:v]scale=${width}:${height},setsar=1,zoompan=z='${zoom}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${
      slideDuration * fps
    }:s=${width}x${height}:fps=${fps},trim=duration=${slideDuration},setpts=PTS-STARTPTS[v${i}]`
  );
}

let chain = "";
let previous = "[v0]";
for (let i = 1; i < slideCount; i += 1) {
  const out = i === slideCount - 1 ? "[vout]" : `[x${i}]`;
  const offset = i * (slideDuration - transitionDuration);
  const transition = transitions[(i - 1) % transitions.length];
  chain += `${previous}[v${i}]xfade=transition=${transition}:duration=${transitionDuration}:offset=${offset}${out};`;
  previous = out;
}

const filter = `${prepared.join(";")};${chain}`.replace(/;$/, "");

run(
  ffmpegPath,
  [
    "-y",
    ...ffmpegInputs,
    "-filter_complex",
    filter,
    "-map",
    "[vout]",
    "-c:v",
    "libx264",
    "-profile:v",
    "high",
    "-level:v",
    "5.2",
    "-pix_fmt",
    "yuv420p",
    "-r",
    String(fps),
    "-preset",
    "slow",
    "-crf",
    "11",
    "-maxrate",
    "80M",
    "-bufsize",
    "160M",
    "-movflags",
    "+faststart",
    output
  ],
  "Encoding premium 4K MP4"
);

const sizeMb = (statSync(output).size / 1024 / 1024).toFixed(1);
console.log(`Done: ${output} (${sizeMb} MB)`);
