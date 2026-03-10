import { Request, Response, NextFunction } from 'express';

export const blockManagerWrite = (req: Request, res: Response, next: NextFunction) => {
    if (req.globalContext && req.context.role === 'manager') {
        res.status(403).json({ error: 'Managers are restricted from performing write operations.' });
        return;
    }
    // Check req.context direct access as well just in case (depends on how context is attached)
    if ((req as any).context && (req as any).context.role === 'manager') {
        res.status(403).json({ error: 'Managers are restricted from performing write operations.' });
        return;
    }
    next();
};
