import helmet from 'helmet';

/**
 * Helmet defaults plus a CSP that allows only our own origin, with `blob:` and
 * `data:` images for upload previews (ARCHITECTURE 11). No third-party hosts:
 * fonts are self-hosted and there are no maps, analytics or CDNs.
 */
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", 'blob:', 'data:'],
      fontSrc: ["'self'"],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
});

/**
 * Only for the HEIC converter frame (/heic/*). heic2any compiles code at runtime,
 * so this page alone allows 'unsafe-eval'. It runs in a sandboxed frame with an
 * opaque origin, so its scripts are fetched cross-origin (hence CORP cross-origin),
 * and only our own pages may embed it.
 */
export const heicFrameHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'none'"],
      scriptSrc: ["'self'", "'unsafe-eval'"],
      imgSrc: ['blob:', 'data:'],
      workerSrc: ['blob:'],
      connectSrc: ['blob:', 'data:'],
      baseUri: ["'none'"],
      formAction: ["'none'"],
      frameAncestors: ["'self'"],
    },
  },
  crossOriginResourcePolicy: { policy: 'cross-origin' },
});
