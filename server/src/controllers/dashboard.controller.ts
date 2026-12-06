import { Response } from 'express';
import { AuthenticatedRequest } from '../types/auth.js';
import {
  getAgricultureDashboard,
  getStationDashboard,
  getSystemAdminDashboard,
  getTradeDashboard,
} from '../services/dashboard.service.js';

function parseOptionalInt(value: unknown): number | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export const getDashboardStats = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const role = req.user?.role;
    const month = parseOptionalInt(req.query.month);
    const year = parseOptionalInt(req.query.year);

    if (role === 'AGRICULTURE_OFFICE') {
      const data = await getAgricultureDashboard(month, year);
      res.json(data);
      return;
    }

    if (role === 'TRADE_OFFICE') {
      const data = await getTradeDashboard(month, year);
      res.json(data);
      return;
    }

    if (role === 'STATION_ADMIN') {
      const fuelStationId = req.user?.fuelStationId;
      if (!fuelStationId) {
        res.status(403).json({ success: false, message: 'No fuel station assigned to this representative' });
        return;
      }
      const data = await getStationDashboard(fuelStationId, month, year);
      res.json(data);
      return;
    }

    if (role === 'SYSTEM_ADMIN') {
      const data = await getSystemAdminDashboard();
      res.json(data);
      return;
    }

    res.status(403).json({ success: false, message: 'Invalid role for dashboard' });
  } catch (error: any) {
    console.error('Error generating dashboard stats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve dashboard metrics',
      error: error.message,
    });
  }
};
