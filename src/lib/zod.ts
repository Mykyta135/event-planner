import { z } from 'zod';

// zod probes `new Function` to compile faster parsers. The CSP forbids eval, so the probe fails
// anyway, and the browser reports it as a policy violation on every page that validates a form.
z.config({ jitless: true });

export { z };
