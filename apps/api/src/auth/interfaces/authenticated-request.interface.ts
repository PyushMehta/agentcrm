import { Request } from 'express';
import { AuthenticatedUser } from './jwt-payload.interface';

/** An Express Request after JwtAuthGuard has run and attached `user`. */
export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}
