"use strict";

// Keep the card, video overlay and native share caption on the same metrics.
function storyData(lift, metric) {
  const pr = !!metric || records.some(r => r.l === lift);
  const fields = ["weight", "distance", "height", "timeSeconds"];
  const primary = metric || fields.find(field => lift[field] != null);
  const badge = {
    distance: "DISTANCE PR", height: "HEIGHT PR",
    timeSeconds: "FASTEST TIME PR", estimate: "EST. 1RM PR",
  }[metric] || (pr ? "PERSONAL RECORD" : "WORKOUT LIFT");
  function display(field) {
    if (field === "timeSeconds") return lift.timeSeconds + "s";
    const estimate = field === "estimate";
    const kind = estimate ? "weight" : field;
    const unit = p[pref(kind)];
    const from = lift[kind + "Unit"] || Object.keys(units[kind])[0];
    const converted = estimate ? score(lift, field) / units.weight[unit]
      : lift[kind] * units[kind][from] / units[kind][unit];
    const amount = !estimate && from === unit ? lift[kind]
      : +converted.toFixed(kind === "weight" ? 1 : 2);
    return (estimate ? "~" : "") + amount + " " + unit;
  }
  const {sets, reps, rpe} = lift;
  const volume = sets && reps ? sets + "×" + reps
    : sets ? sets + " SETS" : reps ? reps + " REPS" : "";
  const hero = primary ? display(primary) : volume + (sets && reps ? " REPS" : "") || "LOGGED";
  const stats = [];
  if (lift.weight != null && primary !== "weight") stats.push(display("weight"));
  if (volume && primary) stats.push(volume);
  for (const field of fields.slice(1))
    if (field !== primary && lift[field] != null) stats.push(display(field));
  if (rpe) stats.push("RPE " + rpe);
  const secondary = stats.join("  •  ");
  const movement = lift.implementName + " — " + lift.exerciseName;
  const date = new Date(lift.date + "T12:00").toLocaleDateString("en-US", {
    month:"short", day:"numeric", year:"numeric",
  });
  const byline = [date, p.displayName?.trim()].filter(Boolean).join("  •  ");
  const caption = movement + ": " + hero + (pr ? " (" + badge + ")" : "") +
    (secondary ? " | " + secondary : "") + " #ImplementStrength #Strongman";
  return {pr, badge, hero, secondary, movement, byline, caption};
}

// Prepaint the static layer once, including the scrims for user media.
function storyLayer(data, media) {
  const layer = document.createElement("canvas");
  layer.width = 1080;
  layer.height = 1920;
  const ctx = layer.getContext("2d");
  const grad = media ? ctx.createLinearGradient(0, 0, 0, 1920)
    : ctx.createLinearGradient(0, 0, 1080, 1920);
  if (media) {
    grad.addColorStop(0, "#000000d7");
    grad.addColorStop(520 / 1920, "transparent");
    grad.addColorStop(0.5, "transparent");
    grad.addColorStop(1, "#0c0c0cf0");
  } else {
    grad.addColorStop(0, "#111111");
    grad.addColorStop(1, "#221714");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1920);
  if (!media) {
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#383838";
    ctx.strokeRect(44, 44, 992, 1832);
  }
  const logo = $("#logo");
  ctx.drawImage(logo, 300, 80, 480, 480 * logo.naturalHeight / logo.naturalWidth);
  function line(text, x, y, font, color, spacing = 0) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.letterSpacing = spacing + "px";
    const max = 1000 - x;
    if (ctx.measureText(text).width > max) {
      const chars = Array.from(text);
      while (chars.length && ctx.measureText(chars.join("") + "…").width > max) chars.pop();
      text = chars.join("") + "…";
    }
    ctx.fillText(text, x, y);
  }
  ctx.font = "bold 32px Barlow";
  ctx.letterSpacing = "2.56px";
  const width = ctx.measureText(data.badge).width + 40;
  ctx.fillStyle = data.pr ? "#f59e0b" : "#df5b36";
  ctx.beginPath();
  ctx.roundRect(80, 1360, width, 56, 10);
  ctx.fill();
  line(data.badge, 100, 1399, "bold 32px Barlow", "#111", 2.56);
  line(data.byline, 104 + width, 1399, "30px Inter", "#d4d2cd");
  line(data.movement.toUpperCase(), 80, 1510, "bold 84px Barlow", "#e8e6e1", 3.36);
  line(data.hero, 80, 1605, "bold 84px Mono", "#df5b36");
  line(data.secondary, 80, 1685, "40px Mono", "#e8e6e1");
  return layer;
}

function studio(lift, metric) {
  const data = storyData(lift, metric);
  modal.innerHTML = `<div class="stack story">
    <div class="spread"><div><h2>Share 9:16 story</h2>
      <small>1080 × 1920 for Reels, Shorts &amp; Stories</small></div>
      <button data-do="close">Close</button></div>
    <canvas width="1080" height="1920"></canvas>
    <input hidden type="file" id="media" accept="image/*,video/*">
    <div class="actions"><button id="pick">Add photo / video</button><button id="clear" hidden>Clear</button></div>
    <small id="status" role="status"></small>
    <div class="actions"><button id="download" disabled>Save image</button>
      <button class="primary" id="send" hidden>Share card</button></div>
  </div>`;
  modal.showModal();
  const canvas = $("dialog canvas"), ctx = canvas.getContext("2d");
  canvas.setAttribute("aria-label", data.caption);
  const input = $("#media"), pick = $("#pick"), clear = $("#clear");
  const status = $("#status"), save = $("#download"), send = $("#send");
  const assets = Promise.all([$("#logo").decode(), document.fonts.load("bold 84px Barlow"),
    document.fonts.load("bold 84px Mono"), document.fonts.load("30px Inter")]);
  let current, file;
  function release() {
    const job = current;
    current = null;
    if (!job) return;
    cancelAnimationFrame(job.frame);
    job.video?.pause();
    if (job.recorder?.state === "recording") job.recorder.stop();
    job.stream?.getTracks().forEach(track => track.stop());
    job.audio?.close();
    if (job.url) URL.revokeObjectURL(job.url);
  }
  modal.onclose = release;
  pick.onclick = () => input.click();
  clear.onclick = () => render();
  input.onchange = () => {
    const src = input.files[0];
    input.value = "";
    if (src) render(src);
  };
  save.onclick = () => {
    const url = URL.createObjectURL(file);
    download(url, file.name);
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  send.onclick = async () => {
    try {
      await navigator.share({files:[file], text:data.caption});
    } catch (error) {
      if (error.name !== "AbortError") status.textContent = "Sharing unavailable. Save the file instead.";
    }
  };
  async function render(src, fallback = false) {
    release();
    const job = current = {};
    const active = () => current === job && modal.open;
    const video = src?.type.startsWith("video/");
    let mimeType;
    save.disabled = send.disabled = true;
    save.textContent = video ? "Save video" : "Save image";
    send.textContent = video ? "Share video" : "Share card";
    clear.hidden = !src;
    pick.textContent = src ? "Change media" : "Add photo / video";
    status.textContent = video ? "Preparing video…" : "Preparing image…";
    function finish(blob, ext) {
      if (!active()) return;
      release();
      file = new File([blob], "implement_strength_9x16_" + Date.now() + "." + ext, {type:blob.type});
      save.disabled = send.disabled = false;
      send.hidden = !navigator.canShare?.({files:[file]});
      status.textContent = "1080 × 1920 " + ext.toUpperCase();
    }
    function fail() {
      if (!active()) return;
      if (mimeType === "video/mp4" && MediaRecorder.isTypeSupported("video/webm"))
        return render(src, true);
      release();
      status.textContent = "Unable to render. Try different media or clear the attachment.";
    }
    try {
      await assets;
      if (!active()) return;
      const layer = storyLayer(data, !!src);
      if (!video) {
        if (src) {
          const image = await createImageBitmap(src);
          if (active()) cover(ctx, image);
          image.close();
          if (!active()) return;
        }
        ctx.drawImage(layer, 0, 0);
        canvas.toBlob(blob => blob ? finish(blob, "png") : fail());
        return;
      }
      const v = job.video = document.createElement("video");
      v.playsInline = true;
      v.src = job.url = URL.createObjectURL(src);
      const stream = job.stream = canvas.captureStream(30);
      // Route the clip through the recorder only. Never use the microphone.
      if (window.AudioContext) {
        const audio = job.audio = new AudioContext();
        const dest = audio.createMediaStreamDestination();
        audio.createMediaElementSource(v).connect(dest);
        await audio.resume();
        if (!active()) return;
        stream.addTrack(dest.stream.getAudioTracks()[0]);
      } else v.muted = true;
      mimeType = (fallback ? ["video/webm"] : ["video/mp4", "video/webm"])
        .find(type => MediaRecorder.isTypeSupported(type));
      const recorder = job.recorder = new MediaRecorder(stream, {mimeType,videoBitsPerSecond:6500000});
      const chunks = [];
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onerror = fail;
      recorder.onstop = async () => {
        if (!active()) return;
        if (!chunks.length) return fail();
        const type = recorder.mimeType.split(";")[0];
        // Some encoders return an audio-only container without raising an error.
        const blob = new Blob(chunks, {type});
        const probe = document.createElement("video");
        const url = URL.createObjectURL(blob);
        try {
          probe.muted = true;
          probe.playsInline = true;
          probe.src = url;
          await probe.play();
          probe.pause();
          if (probe.videoWidth !== 1080 || probe.videoHeight !== 1920) return fail();
          finish(blob, type.includes("mp4") ? "mp4" : "webm");
        } catch {
          fail();
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      v.onerror = fail;
      await new Promise((resolve, reject) => {
        if (v.readyState >= 2) return resolve();
        v.onloadeddata = resolve;
        v.onerror = reject;
      });
      if (!active()) return;
      v.onerror = fail;
      recorder.start();
      cover(ctx, v);
      ctx.drawImage(layer, 0, 0);
      stream.getVideoTracks()[0].requestFrame?.();
      await v.play();
      if (!active()) return;
      function tick() {
        if (!active()) return;
        cover(ctx, v);
        ctx.drawImage(layer, 0, 0);
        const progress = Number.isFinite(v.duration) ? Math.floor(100 * v.currentTime / v.duration) + "%" : Math.floor(v.currentTime) + "s";
        status.textContent = "Rendering video · " + progress + " · Keep this tab open";
        if (v.ended) recorder.stop();
        else job.frame = requestAnimationFrame(tick);
      }

      tick();
    } catch {
      fail();
    }
  }
  render();
}
