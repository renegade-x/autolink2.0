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
