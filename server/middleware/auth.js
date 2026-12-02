// Checks that the user is logged in.
// The browser sends "Authorization: Bearer <login token>" (a JWT from Supabase).
// We ask Supabase if the token is valid. If yes, we put the user on req.user.
import { unauthorized } from '../errors.js';

export function requireUser(verifyUser) {
  return async (req, _res, next) => {
    const token = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!token) throw unauthorized('Please log in first.');

    const user = await verifyUser(token);
    if (!user) throw unauthorized('Your login has expired. Please log in again.');

    req.user = user;
    req.token = token; // used to talk to the database AS this user (Row Level Security)
    next();
  };
}
