(() => {
  "use strict";

  const config = window.SURPRISE_CONFIG || {};
  const copy = config.text || {};
  const preloadedImages = new Map();
  [...new Set(Object.values(config.images || {}).filter(Boolean))].forEach((imagePath) => {
    const preload = new Image();
    preload.src = imagePath;
    preloadedImages.set(imagePath, preload);
  });
  const screens = [...document.querySelectorAll("[data-screen]")];
  const songAudio = document.querySelector(".song-audio");
  const playerCover = document.querySelector(".player-cover");
  const seekBar = document.querySelector(".seek-bar");
  const playButton = document.querySelector(".play-button");
  const playerHint = document.querySelector(".player-hint");
  const card = document.querySelector(".card");
  let currentScreen = "loading";
  let loadTimer;
  let typingTimer;
  let scanTimer;
  let scanStartedAt = 0;
  let scanActive = false;
  let noCount = 0;
  let songStarted = false;

  const fillText = (key, fallback) => {
    const value = copy[key];
    return typeof value === "string" ? value : fallback;
  };

  document.querySelectorAll("[data-text]").forEach((node) => {
    const key = node.dataset.text;
    const fallback = node.textContent.trim();
    let value = fillText(key, fallback).replaceAll("{name}", config.name || "เธอ");
    if (key === "introEyebrow") {
      node.textContent = value;
    } else {
      node.textContent = value;
    }
  });
  document.querySelectorAll("[data-name]").forEach((node) => {
    node.textContent = config.name || "เธอ";
  });

  const playerConfig = config.player || {};
  document.querySelector(".track-title").textContent = playerConfig.title || "ไม่ระบุชื่อเพลง";
  document.querySelector(".track-artist").textContent = playerConfig.artist || "ไม่ระบุศิลปิน";
  if (playerConfig.cover) {
    playerCover.src = playerConfig.cover;
    playerCover.addEventListener("load", () => {
      playerCover.closest(".cover-wrap").classList.add("has-cover");
    }, { once: true });
    playerCover.addEventListener("error", () => {
      playerCover.closest(".cover-wrap").classList.remove("has-cover");
      playerCover.hidden = true;
    }, { once: true });
  }
  if (playerConfig.audio) songAudio.src = playerConfig.audio;

  document.querySelectorAll("[data-illustration]").forEach((illustration) => {
    const imagePath = config.images?.[illustration.dataset.illustration];
    const image = illustration.querySelector("img");
    if (!imagePath || !image) return;
    image.loading = "eager";
    image.decoding = "async";
    image.src = preloadedImages.get(imagePath)?.src || imagePath;
    image.addEventListener("error", () => {
      illustration.classList.add("image-missing");
      image.hidden = true;
    }, { once: true });
    image.addEventListener("load", () => {
      illustration.classList.remove("image-missing");
      image.hidden = false;
    }, { once: true });
  });

  function showScreen(name) {
    clearInterval(loadTimer);
    clearInterval(typingTimer);
    clearInterval(scanTimer);
    scanActive = false;
    currentScreen = name;
    screens.forEach((screen) => {
      const active = screen.dataset.screen === name;
      screen.hidden = !active;
      screen.classList.toggle("is-active", active);
    });
    card.classList.remove("screen-bump");
    requestAnimationFrame(() => {
      card.classList.add("screen-bump");
      window.setTimeout(() => card.classList.remove("screen-bump"), 420);
    });
    if (name === "letter") startTyping();
    if (name === "joy") launchConfetti();
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const totalSeconds = Math.floor(seconds);
    const minutes = Math.floor(totalSeconds / 60);
    const remainingSeconds = String(totalSeconds % 60).padStart(2, "0");
    return `${minutes}:${remainingSeconds}`;
  }

  function updatePlayerTime() {
    const duration = songAudio.duration;
    const currentTime = songAudio.currentTime || 0;
    document.querySelector(".elapsed-time").textContent = formatTime(currentTime);
    document.querySelector(".remaining-time").textContent = `-${formatTime(Number.isFinite(duration) ? Math.max(0, duration - currentTime) : 0)}`;
    if (Number.isFinite(duration) && duration > 0) {
      seekBar.max = String(duration);
      seekBar.value = String(currentTime);
      seekBar.style.setProperty("--progress", `${(currentTime / duration) * 100}%`);
    }
  }

  function stopOtherAudio() {
    document.querySelectorAll("audio").forEach((audioElement) => {
      if (audioElement === songAudio) return;
      audioElement.pause();
      audioElement.currentTime = 0;
    });
  }

  function startSongFromYesTap() {
    if (!songAudio.src || songStarted) return;
    stopOtherAudio();
    songStarted = true;
    playerHint.textContent = "กำลังเปิดเพลง...";
    const playPromise = songAudio.play();
    if (playPromise && typeof playPromise.then === "function") {
      playPromise.then(() => {
        playerHint.textContent = "";
      }).catch(() => {
        songStarted = false;
        playerHint.textContent = "แตะปุ่มเล่นเพลงเพื่อเริ่มฟังนะ";
      });
    }
  }

  function syncPlaybackButton() {
    const playing = !songAudio.paused && !songAudio.ended;
    playButton.textContent = playing ? "❚❚" : "▶";
    playButton.setAttribute("aria-label", playing ? "หยุดเพลงชั่วคราว" : "เล่นเพลง");
    playButton.setAttribute("aria-pressed", String(playing));
  }

  songAudio.addEventListener("loadedmetadata", () => {
    seekBar.disabled = false;
    document.querySelectorAll(".skip-button").forEach((button) => {
      button.disabled = false;
    });
    updatePlayerTime();
  });
  songAudio.addEventListener("durationchange", updatePlayerTime);
  songAudio.addEventListener("timeupdate", updatePlayerTime);
  songAudio.addEventListener("seeked", updatePlayerTime);
  songAudio.addEventListener("play", () => {
    syncPlaybackButton();
    playerHint.textContent = "";
  });
  songAudio.addEventListener("pause", syncPlaybackButton);
  songAudio.addEventListener("ended", syncPlaybackButton);
  songAudio.addEventListener("error", () => {
    playerHint.textContent = "เปิดไฟล์เพลงไม่ได้ ตรวจสอบ assets/song.mp3 อีกครั้งนะ";
  });

  seekBar.addEventListener("input", () => {
    if (Number.isFinite(songAudio.duration)) {
      songAudio.currentTime = Number(seekBar.value);
      updatePlayerTime();
    }
  });
  document.querySelectorAll(".skip-button").forEach((button) => {
    button.addEventListener("click", () => {
      if (!Number.isFinite(songAudio.duration)) return;
      const offset = Number(button.dataset.seek);
      songAudio.currentTime = Math.max(0, Math.min(songAudio.duration, songAudio.currentTime + offset));
      updatePlayerTime();
    });
  });
  playButton.addEventListener("click", () => {
    if (songAudio.paused) {
      stopOtherAudio();
      songAudio.play().then(() => {
        songStarted = true;
        playerHint.textContent = "";
      }).catch(() => {
        playerHint.textContent = "แตะปุ่มเล่นอีกครั้งเพื่อลองใหม่นะ";
      });
    } else {
      songAudio.pause();
    }
  });

  function startLoading() {
    const track = document.querySelector(".progress-track");
    const fill = document.querySelector(".progress-fill");
    const number = document.querySelector(".progress-number");
    const started = performance.now();
    const duration = 2600;
    const update = () => {
      const progress = Math.min(100, Math.round(((performance.now() - started) / duration) * 100));
      fill.style.width = `${progress}%`;
      number.textContent = String(progress);
      track.setAttribute("aria-valuenow", String(progress));
      if (progress >= 100) showScreen("intro");
    };
    loadTimer = window.setInterval(update, 30);
    document.querySelector(".skip-loading").addEventListener("click", () => showScreen("intro"), { once: true });
    document.querySelector("#screen-loading").addEventListener("click", (event) => {
      showScreen("intro");
    }, { once: true });
  }

  function startTyping() {
    const output = document.querySelector(".typed-letter");
    const next = document.querySelector(".letter-next");
    const caret = document.querySelector(".typing-caret");
    const message = fillText("letter", "ขอบคุณที่อยู่ด้วยกันนะ รักนะ").replaceAll("{name}", config.name || "เธอ");
    let position = 0;
    output.textContent = "";
    next.hidden = true;
    caret.hidden = false;
    typingTimer = window.setInterval(() => {
      output.textContent += message.charAt(position);
      position += 1;
      if (position >= message.length) {
        clearInterval(typingTimer);
        caret.hidden = true;
        next.hidden = false;
      }
    }, 42);
  }

  function beginScan(event) {
    if (scanActive || currentScreen !== "scan") return;
    event.preventDefault();
    scanActive = true;
    scanStartedAt = performance.now();
    const button = document.querySelector(".fingerprint");
    const status = document.querySelector(".scan-status");
    button.classList.add("is-scanning");
    status.textContent = "กำลังสแกน...";
    scanTimer = window.setInterval(() => {
      const progress = Math.min(1, (performance.now() - scanStartedAt) / 2000);
      button.style.setProperty("--scan-progress", `${progress * 360}deg`);
      if (progress >= 1) {
        clearInterval(scanTimer);
        scanActive = false;
        button.classList.remove("is-scanning");
        status.textContent = "ผ่านแล้ว 💖";
        window.setTimeout(() => showScreen("question"), 650);
      }
    }, 16);
  }

  function cancelScan() {
    if (!scanActive) return;
    clearInterval(scanTimer);
    scanActive = false;
    const button = document.querySelector(".fingerprint");
    button.classList.remove("is-scanning");
    button.style.setProperty("--scan-progress", "0deg");
    document.querySelector(".scan-status").textContent = "กดค้างเลย";
  }

  function launchConfetti() {
    const container = document.querySelector(".confetti");
    container.replaceChildren();
    const colors = ["#f27e9c", "#f2bd69", "#8aaf82", "#be91c7", "#efaa8a"];
    for (let index = 0; index < 42; index += 1) {
      const piece = document.createElement("i");
      piece.style.setProperty("--x", `${Math.random() * 100}%`);
      piece.style.setProperty("--delay", `${Math.random() * 1.4}s`);
      piece.style.setProperty("--duration", `${1.7 + Math.random() * 1.7}s`);
      piece.style.setProperty("--color", colors[index % colors.length]);
      container.append(piece);
    }
  }

  document.querySelectorAll('[data-action="continue"]').forEach((button) => {
    button.addEventListener("click", () => {
      const nextByScreen = { intro: "scan", joy: "letter", letter: "finale" };
      showScreen(nextByScreen[currentScreen] || "intro");
    });
  });
  document.querySelector('[data-action="yes"]').addEventListener("click", () => {
    startSongFromYesTap();
    showScreen("joy");
  });
  document.querySelector('[data-action="no"]').addEventListener("click", () => {
    noCount += 1;
    document.querySelector(".plea").textContent = (copy.pleas || ["คิดอีกทีนะ 🥺"])[Math.min(noCount - 1, (copy.pleas || []).length - 1)] || "คิดอีกทีนะ 🥺";
    document.querySelector(".yes-button").style.setProperty("--yes-scale", String(Math.min(1.48, 1 + noCount * 0.08)));
  });
  document.querySelector('[data-action="read-again"]').addEventListener("click", () => showScreen("letter"));

  const finger = document.querySelector(".fingerprint");
  finger.addEventListener("pointerdown", beginScan);
  finger.addEventListener("pointerup", cancelScan);
  finger.addEventListener("pointerleave", cancelScan);
  finger.addEventListener("pointercancel", cancelScan);
  finger.addEventListener("contextmenu", (event) => event.preventDefault());

  document.addEventListener("contextmenu", (event) => event.preventDefault());
  startLoading();
})();
