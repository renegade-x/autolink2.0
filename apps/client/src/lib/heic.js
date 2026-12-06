/**
 * HEIC/HEIF → JPEG in the browser (PRD 5.4). heic2any needs runtime code generation,
 * which the app's CSP forbids, so it runs in a sandboxed frame with its own policy
 * (public/heic/, served with heicFrameHeaders). The frame has an opaque origin and
 * cannot touch this page; we only trust messages from its window.
 */
const FRAME_URL = '/heic/frame.html';
const READY_TIMEOUT_MS = 20_000;

/** @type {Promise<HTMLIFrameElement> | null} */
let framePromise = null;
let nextId = 0;

function loadFrame() {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.src = FRAME_URL;
    frame.sandbox.add('allow-scripts');
    frame.hidden = true;
    frame.title = 'Photo converter';
    const timer = setTimeout(() => {
      window.removeEventListener('message', onReady);
      frame.remove();
      reject(new Error('The HEIC converter did not start.'));
    }, READY_TIMEOUT_MS);
    function onReady(event) {
      if (event.source !== frame.contentWindow || event.data?.type !== 'heic-ready') return;
      clearTimeout(timer);
      window.removeEventListener('message', onReady);
      if (event.data.ok) return resolve(frame);
      frame.remove();
      return reject(new Error('The HEIC converter could not load.'));
    }
    window.addEventListener('message', onReady);
    document.body.append(frame);
  });
}

/** One frame for the whole session, started on the first HEIC file. */
function getFrame() {
  framePromise ??= loadFrame().catch((error) => {
    framePromise = null;
    throw error;
  });
  return framePromise;
}

/**
 * @param {File} file a HEIC/HEIF photo
 * @returns {Promise<File>} the same photo as JPEG, named *.jpg
 * @throws {Error} when the file cannot be converted
 */
export async function convertHeicToJpeg(file) {
  const frame = await getFrame();
  const id = (nextId += 1);
  const blob = await new Promise((resolve, reject) => {
    function onResult(event) {
      const data = event.data;
      if (event.source !== frame.contentWindow || data?.type !== 'heic-result' || data.id !== id) {
        return;
      }
      window.removeEventListener('message', onResult);
      if (data.blob instanceof Blob) resolve(data.blob);
      else reject(new Error('This HEIC photo could not be converted.'));
    }
    window.addEventListener('message', onResult);
    // The frame's origin is opaque, so it cannot be named as the target.
    frame.contentWindow.postMessage({ type: 'heic-convert', id, blob: file }, '*');
  });
  const name = file.name.replace(/\.(heic|heif)$/i, '') + '.jpg';
  return new File([blob], name, { type: 'image/jpeg', lastModified: file.lastModified });
}
