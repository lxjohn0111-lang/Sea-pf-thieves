import { generateCharacter } from './generate.js';

self.onmessage = (e) => {
  const { id, spec } = e.data;
  try {
    const r = generateCharacter(spec);
    self.postMessage({ id, r }, [r.pos.buffer, r.nrm.buffer, r.col.buffer, r.surf.buffer, r.si.buffer, r.sw.buffer, r.idx.buffer]);
  } catch (err) {
    self.postMessage({ id, error: String(err && err.stack || err) });
  }
};
