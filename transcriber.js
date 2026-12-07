// Processo utilitário: roda o Whisper (via transformers.js + onnxruntime-node) fora da UI.
const path = require('path');

let pipelinePromise = null;
let loadedModel = null;

async function getPipeline(model, cacheDir, onProgress) {
  if (pipelinePromise && loadedModel === model) return pipelinePromise;
  loadedModel = model;
  pipelinePromise = (async () => {
    const { pipeline, env } = await import('@huggingface/transformers');
    env.cacheDir = cacheDir;
    env.allowLocalModels = false;
    return pipeline('automatic-speech-recognition', model, {
      dtype: { encoder_model: 'fp32', decoder_model_merged: 'q8' },
      progress_callback: (p) => {
        if (p.status === 'progress' && p.total) {
          onProgress({ stage: 'download', file: p.file, pct: Math.round((p.loaded / p.total) * 100) });
        }
      },
    });
  })();
  pipelinePromise.catch(() => { pipelinePromise = null; });
  return pipelinePromise;
}

async function transcribe(msg, send) {
  const { samples, model, language, cacheDir } = msg;
  const asr = await getPipeline(model, cacheDir, (p) => send({ type: 'progress', ...p }));
  send({ type: 'progress', stage: 'transcribe', pct: 0 });
  const audio = samples instanceof Float32Array ? samples : new Float32Array(samples);
  const opts = { chunk_length_s: 30, stride_length_s: 5, return_timestamps: true, task: 'transcribe' };
  if (language && language !== 'auto') opts.language = language;
  const out = await asr(audio, opts);
  return (out.chunks || []).map((c) => ({ text: c.text.trim(), start: c.timestamp[0], end: c.timestamp[1] }));
}

function wire(onMessage, send) {
  onMessage(async (msg) => {
    if (msg.type !== 'transcribe') return;
    try {
      const segments = await transcribe(msg, send);
      send({ type: 'done', id: msg.id, segments });
    } catch (e) {
      send({ type: 'error', id: msg.id, error: String((e && e.stack) || e) });
    }
  });
}

if (process.parentPort) {
  wire((cb) => process.parentPort.on('message', (e) => cb(e.data)), (m) => process.parentPort.postMessage(m));
}

module.exports = { transcribe };
