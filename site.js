const tracks = [...document.querySelectorAll("button[data-track]")];
const audio = document.getElementById("recording");
const playButton = document.getElementById("play-toggle");
const playLabel = document.getElementById("play-label");
const muteButton = document.getElementById("mute");
const seek = document.getElementById("seek");
const elapsed = document.getElementById("elapsed");
const duration = document.getElementById("duration");
const playerTitle = document.getElementById("player-title");
const playerStatus = document.getElementById("player-status");
const lyricsTitle = document.getElementById("lyrics-title");
const lyricsContent = document.getElementById("lyrics-content");
const lyricsSource = document.getElementById("lyrics-source");
const albumQuote = document.querySelector(".album-quote");
const booklet = document.querySelector(".booklet");
const readerHead = document.querySelector(".reader-head");
const lyricsPanel = document.getElementById("lyrics");
const scorePanel = document.getElementById("score");
const scoreTitle = document.getElementById("score-title");
const scoreMeta = document.getElementById("score-meta");
const scoreSource = document.getElementById("score-source");
const scoreFull = document.getElementById("score-full");
const scoreImage = document.getElementById("score-image");
const scoreNarrow = document.getElementById("score-narrow");
const scoreFrame = document.querySelector(".score-frame");

let selected = 0;
let playbackAttempt = 0;
let previewingSeek = false;
let lyricsRequest;

function renderLyrics(text) {
  const groups = document.createDocumentFragment();
  for (const block of text.trim().split(/\r?\n\s*\r?\n/)) {
    const lines = block.split(/\r?\n/);
    const group = document.createElement("section");
    group.className = "lyric-stanza";

    const heading = lines[0].match(/^\[([^:\]]+)(?::\s*([^\]]+))?\]$/);
    if (heading) {
      const title = document.createElement("h3");
      title.textContent = heading[1];
      group.append(title);
      if (heading[2]) {
        const voice = document.createElement("span");
        voice.className = "lyric-voice";
        voice.textContent = heading[2];
        title.append(" ", voice);
      }
      lines.shift();
    }

    const verse = document.createElement("p");
    lines.forEach((line, index) => {
      if (index) verse.append(document.createElement("br"));
      verse.append(document.createTextNode(line));
    });
    group.append(verse);
    groups.append(group);
  }
  return groups;
}

async function loadLyrics(track) {
  lyricsRequest?.abort();
  const request = new AbortController();
  lyricsRequest = request;
  lyricsTitle.textContent = track.title;
  albumQuote.textContent = "";
  lyricsContent.setAttribute("aria-busy", "true");

  const message = document.createElement("p");
  message.lang = "zh-CN";
  message.textContent = "歌词加载中…";
  lyricsContent.replaceChildren(message);
  try {
    const response = await fetch(track.lyrics, { signal: request.signal });
    if (!response.ok) throw new Error("Lyrics unavailable");
    const text = await response.text();
    if (request.signal.aborted) return;
    const stanzas = renderLyrics(text);
    const firstLine = stanzas.querySelector("p")?.firstChild?.textContent;
    albumQuote.textContent = firstLine ? "“" + firstLine + "”" : "";
    lyricsContent.replaceChildren(stanzas);
  } catch {
    if (request.signal.aborted) return;
    message.textContent = "歌词暂时无法加载。";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "重新加载歌词";
    retry.addEventListener("click", () => loadLyrics(track), { once: true });
    message.append(" ", retry);
  } finally {
    if (!request.signal.aborted) lyricsContent.removeAttribute("aria-busy");
  }
}

function formatTime(seconds) {
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
}

function updatePosition(time = audio.currentTime) {
  const total = Number.isFinite(audio.duration) ? audio.duration : Number(tracks[selected].dataset.duration);
  const position = Math.min(time, total);
  seek.max = String(total);
  seek.value = String(position);
  seek.style.setProperty("--progress", (total ? position / total * 100 : 0) + "%");
  seek.setAttribute("aria-valuetext", formatTime(position) + " / " + formatTime(total));
  elapsed.textContent = formatTime(position);
  duration.textContent = formatTime(total);
  seek.disabled = audio.readyState < HTMLMediaElement.HAVE_METADATA || Boolean(audio.error);
}

function updateButtons() {
  const playing = !audio.paused && !audio.ended && !audio.error;
  document.body.dataset.playing = String(playing);
  playButton.setAttribute("aria-pressed", String(playing));
  playLabel.textContent = playing ? "暂停" : "播放";
  playButton.setAttribute("aria-label", playLabel.textContent + " " + tracks[selected].dataset.title);
  tracks.forEach((button, index) => {
    const action = index === selected && playing ? "暂停" : "播放";
    button.setAttribute("aria-label", action + " " + button.dataset.title);
  });
  muteButton.setAttribute("aria-pressed", String(audio.muted));
  muteButton.title = audio.muted ? "取消静音" : "静音";
  muteButton.setAttribute("aria-label", muteButton.title);
}

async function startPlayback() {
  const attempt = ++playbackAttempt;
  if (audio.error) audio.load();
  if (audio.ended) audio.currentTime = 0;
  playerStatus.textContent = audio.readyState < HTMLMediaElement.HAVE_FUTURE_DATA ? "录音缓冲中…" : "";
  try {
    await audio.play();
  } catch (error) {
    if (attempt !== playbackAttempt || error.name === "AbortError") return;
    playerStatus.textContent = error.name === "NotAllowedError"
      ? "请点播放按钮开始播放。"
      : "录音加载失败，请点播放重试。";
    updateButtons();
  }
}

function togglePlayback() {
  if (audio.paused || audio.ended || audio.error) {
    startPlayback();
  } else {
    ++playbackAttempt;
    audio.pause();
  }
}

function updateReader() {
  const hash = location.hash;
  if (hash && hash !== "#lyrics" && hash !== "#score") return;
  const showScore = hash === "#score";
  lyricsPanel.hidden = lyricsSource.hidden = showScore;
  scorePanel.hidden = scoreSource.hidden = !showScore;
  booklet.classList.toggle("reading-score", showScore);
  for (const link of readerHead.querySelectorAll("nav a")) {
    if (link.hash === (showScore ? "#score" : "#lyrics")) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
  if (hash) readerHead.scrollIntoView({ block: "start" });
}

function updateScore(track) {
  scoreTitle.textContent = track.title;
  scoreMeta.textContent = track.scoreMeta;
  scoreSource.href = track.abc;
  scoreFull.href = track.score;
  scoreNarrow.srcset = track.scoreNarrow;
  scoreImage.alt = track.title + " 的人声、器乐双声部五线谱及和弦标记";
  scoreImage.src = track.score;
  scoreFrame.scrollTop = 0;
  scoreFrame.scrollLeft = 0;
}

function selectTrack(index, play = true) {
  ++playbackAttempt;
  selected = index;
  previewingSeek = false;
  const track = tracks[index].dataset;
  tracks.forEach((button, position) => {
    if (position === index) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  });
  audio.src = track.audio;
  audio.load();
  playerStatus.textContent = "";
  playerTitle.textContent = track.title;
  lyricsSource.href = track.lyrics;
  updateScore(track);
  updatePosition(0);
  updateButtons();
  loadLyrics(track);
  if (play) startPlayback();
}

tracks.forEach((button, index) => {
  button.addEventListener("click", () => {
    if (index === selected) togglePlayback();
    else selectTrack(index);
  });
});
playButton.addEventListener("click", togglePlayback);
document.getElementById("previous").addEventListener("click", () => {
  selectTrack((selected + tracks.length - 1) % tracks.length);
});
document.getElementById("next").addEventListener("click", () => {
  selectTrack((selected + 1) % tracks.length);
});
muteButton.addEventListener("click", () => {
  audio.muted = !audio.muted;
});

seek.addEventListener("input", () => {
  previewingSeek = true;
  updatePosition(seek.valueAsNumber);
});
seek.addEventListener("change", () => {
  previewingSeek = false;
  if (!seek.disabled) audio.currentTime = seek.valueAsNumber;
});
function cancelSeekPreview() {
  previewingSeek = false;
  updatePosition();
}
seek.addEventListener("pointercancel", cancelSeekPreview);
seek.addEventListener("blur", cancelSeekPreview);

for (const name of ["timeupdate", "durationchange", "loadedmetadata", "seeked"]) {
  audio.addEventListener(name, () => {
    if (!previewingSeek) updatePosition();
  });
}
for (const name of ["play", "volumechange"]) audio.addEventListener(name, updateButtons);
for (const name of ["playing", "pause"]) {
  audio.addEventListener(name, () => {
    if (!audio.error) playerStatus.textContent = "";
    updateButtons();
  });
}
for (const name of ["waiting", "stalled"]) {
  audio.addEventListener(name, () => {
    if (!audio.paused && audio.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
      playerStatus.textContent = "录音缓冲中…";
    }
  });
}
audio.addEventListener("error", () => {
  playerStatus.textContent = "录音加载失败，请点播放重试。";
  updatePosition();
  updateButtons();
});
audio.addEventListener("ended", () => {
  if (selected < tracks.length - 1) selectTrack(selected + 1);
  else {
    playerStatus.textContent = "";
    updatePosition();
    updateButtons();
  }
});

selectTrack(0, false);
window.addEventListener("hashchange", updateReader);
updateReader();
