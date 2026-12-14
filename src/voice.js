// Captura de voz com detecção de fala (VAD simples por volume).
// Grava uma frase, para sozinho após um silêncio e devolve o áudio.
/* global window, navigator, MediaRecorder, AudioContext */
(() => {
  let stream, ctx, analyser, data;

  async function ensureMic() {
    if (stream && stream.active) return;
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    ctx = new AudioContext();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    data = new Float32Array(analyser.fftSize);
  }

  function level() {
    analyser.getFloatTimeDomainData(data);
    let sum = 0;
    for (const v of data) sum += v * v;
    return Math.sqrt(sum / data.length);
  }

  /**
   * Grava uma frase.
   * waitMs: quanto esperar a pessoa começar a falar (Infinity = modo "sempre ouvindo").
   * onLevel(l): para animar a onda.  signal.cancelled = true interrompe.
   */
  async function listenOnce({ waitMs = 6000, silenceMs = 1100, maxMs = 15000, threshold = 0.018, onLevel, signal = {} } = {}) {
    await ensureMic();
    if (ctx.state === 'suspended') await ctx.resume();
    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
    const rec = new MediaRecorder(stream, { mimeType: mime });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    // Mantém ~400 ms antes da fala gravando desde já
    rec.start(100);

    const t0 = performance.now();
    let speaking = false, lastVoice = 0, speechStart = 0;
    await new Promise((resolve) => {
      const tick = () => {
        if (signal.cancelled) return resolve();
        const now = performance.now();
        const l = level();
        onLevel && onLevel(l);
        if (l > threshold) {
          if (!speaking) { speaking = true; speechStart = now; }
          lastVoice = now;
        }
        if (!speaking && now - t0 > waitMs) return resolve();
        if (speaking && now - lastVoice > silenceMs) return resolve();
        if (speaking && now - speechStart > maxMs) return resolve();
        // no modo contínuo, descarta o áudio de espera para não crescer
        if (!speaking && waitMs === Infinity && chunks.length > 8) chunks.splice(1, chunks.length - 5);
        setTimeout(tick, 50);
      };
      tick();
    });
    await new Promise((r) => { rec.onstop = r; rec.stop(); });
    const spokenMs = speaking ? lastVoice - speechStart : 0;
    if (signal.cancelled || !speaking || spokenMs < 350) return null;
    const blob = new Blob(chunks, { type: mime });
    return { buffer: await blob.arrayBuffer(), mime };
  }

  function speak(text) {
    if (!text || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/\[\d+\]/g, '').replace(/[*#_`]/g, '').slice(0, 400));
    u.lang = 'pt-BR';
    const voice = speechSynthesis.getVoices().find((v) => /pt-BR/i.test(v.lang))
      || speechSynthesis.getVoices().find((v) => /^pt/i.test(v.lang));
    if (voice) u.voice = voice;
    u.rate = 1.05;
    speechSynthesis.speak(u);
  }

  window.voice = { listenOnce, speak };
})();
