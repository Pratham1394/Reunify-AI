import type { NextFunction, Request, Response } from 'express';
import type Database from 'better-sqlite3';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'supervisor';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function attachUser(db: Database.Database) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const requestedId = (req.header('x-user-id') ?? 'user-alex').trim();
    const user = db
      .prepare('SELECT id, name, email, role FROM users WHERE id = ?')
      .get(requestedId) as AuthUser | undefined;

    if (user) {
      req.user = user;
    } else {
      const fallback = db
        .prepare("SELECT id, name, email, role FROM users WHERE role = 'user' LIMIT 1")
        .get() as AuthUser | undefined;
      req.user = fallback;
    }
    next();
  };
}

export function requireSupervisor(req: Request, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'supervisor') {
    res.status(403).json({
      error: 'Forbidden: Supervisor / Admin privileges required for this action.',
    });
    return;
  }
  next();
}
