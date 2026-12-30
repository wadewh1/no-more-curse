(function () {
  "use strict";

  var played = new Set();
  var finished = new Set();
  var queue = [];
  var retryTimer = null;
  var retryCount = 0;
  var MAX_RETRIES = 40;
  var RETRY_MS = 250;

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function filenameFromUrl(url) {
    if (!url) return "";
    var clean = String(url).split("#")[0].split("?")[0];
    var slash = Math.max(clean.lastIndexOf("/"), clean.lastIndexOf("\\"));
    return slash >= 0 ? clean.slice(slash + 1) : clean;
  }

  function keyFromFilename(name) {
    if (!name) return null;
    if (/NoMoreCurse_FULL\.mp3$/i.test(name)) return "complete";
    if (/The_Stone_Cut_Out_Without_Hands\.mp3$/i.test(name)) return "stone";
    if (/From_the_Statue_to_the_Beast\.mp3$/i.test(name)) return "statue";
    if (/S24_NoMoreCurse\.mp3$/i.test(name)) return "stanza-24";
    var lesson = name.match(/^L(\d+)_NoMoreCurse\.mp3$/i);
    if (lesson) {
      var lessonNum = parseInt(lesson[1], 10);
      if (lessonNum >= 13 && lessonNum <= 35) {
        return "stanza-" + pad2(lessonNum - 12);
      }
    }
    return null;
  }

  function keyFromDataset(audio) {
    if (!audio || !audio.dataset) return null;
    var raw = audio.dataset.stanza || audio.dataset.track || "";
    if (!raw) return null;
    if (/^stone$/i.test(raw)) return "stone";
    if (/^statue$/i.test(raw)) return "statue";
    if (/^complete$/i.test(raw)) return "complete";
    var n = parseInt(raw, 10);
    if (n >= 1 && n <= 24) return "stanza-" + pad2(n);
    return null;
  }

  function currentAudioUrl(audio) {
    if (!audio) return "";
    if (audio.currentSrc) return audio.currentSrc;
    if (audio.src) return audio.src;
    var source = audio.querySelector && audio.querySelector("source");
    return source ? source.src || source.getAttribute("src") || "" : "";
  }

  function keyFromAudio(audio) {
    var fromSrc = keyFromFilename(filenameFromUrl(currentAudioUrl(audio)));
    if (fromSrc) return fromSrc;
    return keyFromDataset(audio);
  }

  function goatcounterReady() {
    return window.goatcounter && typeof window.goatcounter.count === "function";
  }

  function sendNow(path, title) {
    try {
      if (!goatcounterReady()) return false;
      window.goatcounter.count({ path: path, title: title, event: true });
      return true;
    } catch (err) {
      return false;
    }
  }

  function flushQueue() {
    if (!queue.length) return;
    if (!goatcounterReady()) return;
    var pending = queue.slice();
    queue = [];
    for (var i = 0; i < pending.length; i++) {
      if (!sendNow(pending[i].path, pending[i].title)) {
        queue.push(pending[i]);
      }
    }
  }

  function scheduleRetry() {
    if (retryTimer || !queue.length) return;
    if (retryCount >= MAX_RETRIES) return;
    retryTimer = setTimeout(function () {
      retryTimer = null;
      retryCount += 1;
      try {
        flushQueue();
      } catch (err) {}
      if (queue.length) scheduleRetry();
    }, RETRY_MS);
  }

  function enqueue(path, title) {
    if (sendNow(path, title)) return;
    queue.push({ path: path, title: title });
    scheduleRetry();
  }

  function eventMeta(kind, key) {
    if (key === "complete") {
      return {
        path: kind === "play" ? "audio/play/complete" : "audio/finished/complete",
        title: kind === "play" ? "Played Complete Poem" : "Finished Complete Poem"
      };
    }
    if (key === "stone") {
      return {
        path: kind === "play" ? "audio/play/stone" : "audio/finished/stone",
        title: kind === "play" ? "Played The Stone Cut Out Without Hands" : "Finished The Stone Cut Out Without Hands"
      };
    }
    if (key === "statue") {
      return {
        path: kind === "play" ? "audio/play/statue" : "audio/finished/statue",
        title: kind === "play" ? "Played From the Statue to the Beast" : "Finished From the Statue to the Beast"
      };
    }
    var num = key.replace("stanza-", "");
    return {
      path: (kind === "play" ? "audio/play/" : "audio/finished/") + key,
      title: (kind === "play" ? "Played Stanza " : "Finished Stanza ") + num
    };
  }

  function track(kind, key) {
    if (!key) return;
    var seen = kind === "play" ? played : finished;
    if (seen.has(key)) return;
    seen.add(key);
    var meta = eventMeta(kind, key);
    enqueue(meta.path, meta.title);
  }

  function bindAudio(audio) {
    if (!audio || audio.getAttribute("data-gc-audio-bound") === "1") return;
    audio.setAttribute("data-gc-audio-bound", "1");
    audio.addEventListener("play", function () {
      try {
        track("play", keyFromAudio(audio));
      } catch (err) {}
    });
    audio.addEventListener("ended", function () {
      try {
        track("finished", keyFromAudio(audio));
      } catch (err) {}
    });
  }

  function bindAll() {
    try {
      var nodes = document.querySelectorAll("audio");
      for (var i = 0; i < nodes.length; i++) bindAudio(nodes[i]);
    } catch (err) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindAll);
  } else {
    bindAll();
  }

  window.addEventListener("load", function () {
    try {
      bindAll();
      flushQueue();
    } catch (err) {}
    if (queue.length) scheduleRetry();
  });
})();
