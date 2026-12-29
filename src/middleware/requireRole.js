import { ApiError } from '../utils/ApiError.js';

export function requireRole(...roles) {
  return (req, res, next) => {
    // Authorization check: only the specified role may access this route.
    if (!req.user || !roles.includes(req.user.role)) {
      throw new ApiError(403, 'Forbidden', 'FORBIDDEN');
    }
    next();
  };
}
