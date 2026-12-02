// Gives every request a unique ID and sends it back in the "X-Request-Id" header.
// If something goes wrong, the error message shows this ID and the server log prints it,
// so you can find exactly that request in the logs.
import { randomUUID } from 'node:crypto';

export function requestId(req, res, next) {
  req.id = randomUUID();
  res.set('X-Request-Id', req.id);
  next();
}
