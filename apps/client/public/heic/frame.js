/* global heic2any */
/**
 * HEIC → JPEG inside the sandboxed converter frame. Talks only to the page that
 * embeds it: { type: 'heic-convert', id, blob } in, { type: 'heic-result', id, blob | error } out.
 */
(function () {
  'use strict';

  var JPEG_QUALITY = 0.9;

  function reply(message) {
    // This frame has an opaque origin, so it cannot name its parent's origin.
    window.parent.postMessage(message, '*');
  }

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (event.source !== window.parent || !data || data.type !== 'heic-convert') return;
    heic2any({ blob: data.blob, toType: 'image/jpeg', quality: JPEG_QUALITY })
      .then(function (result) {
        reply({
          type: 'heic-result',
          id: data.id,
          blob: Array.isArray(result) ? result[0] : result,
        });
      })
      .catch(function () {
        reply({ type: 'heic-result', id: data.id, error: true });
      });
  });

  // ok is false when heic2any failed to load (for example, blocked by a CSP).
  reply({ type: 'heic-ready', ok: typeof heic2any === 'function' });
})();
