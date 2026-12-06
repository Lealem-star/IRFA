import { Response } from 'express';
import { DiscrepancyStatus, UserRole } from '@prisma/client';
import { AuthenticatedRequest } from '../types/auth.js';
import { reportHistoricalEnvelopeSchema } from '../validators/reconciliation.validator.js';
import {
  getDiscrepancyDetail,
  listDiscrepancies,
  ReconciliationError,
  recordAgricultureFindings,
  reportHistoricalDiscrepancyItem,
  reviewDiscrepancy,
} from '../services/reconciliation.service.js';

export const reportHistoricalDiscrepancies = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  const stationId = req.user?.fuelStationId;
  const operatorId = req.user?.userId;
  if (!stationId || !operatorId) {
    res.status(403).json({ success: false, message: 'Station representative assignment required.' });
    return;
  }

  const envelope = reportHistoricalEnvelopeSchema.safeParse(req.body);
  if (!envelope.success) {
    res.status(400).json({
      success: false,
      code: 'INVALID_BATCH_ENVELOPE',
      message: envelope.error.issues[0]?.message || 'Invalid batch request envelope.',
    });
    return;
  }

  const results = [];
  for (const rawItem of envelope.data.items) {
    const outcome = await reportHistoricalDiscrepancyItem({
      rawItem,
      stationId,
      operatorId,
      ipAddress: req.ip,
      userAgent: req.get('user-agent') || undefined,
    });
    results.push(outcome);
  }

  const summary = {
    total: results.length,
    created: results.filter((r) => r.outcome === 'CREATED').length,
    alreadyReported: results.filter((r) => r.outcome === 'ALREADY_REPORTED').length,
    conflicts: results.filter((r) => r.outcome === 'CONFLICT').length,
    invalid: results.filter((r) => r.outcome === 'INVALID').length,
  };

  res.status(200).json({
    success: true,
    summary,
    results,
  });
};

export const listDiscrepancyReports = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const role = req.user!.role as UserRole;
    const rawStatus = typeof req.query.status === 'string' ? req.query.status : undefined;
    const status =
      rawStatus && Object.values(DiscrepancyStatus).includes(rawStatus as DiscrepancyStatus)
        ? (rawStatus as DiscrepancyStatus)
        : undefined;

    const result = await listDiscrepancies({
      role,
      userStationId: req.user?.fuelStationId,
      stationId: typeof req.query.stationId === 'string' ? req.query.stationId : undefined,
      subCityId: typeof req.query.subCityId === 'string' ? req.query.subCityId : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      fuelTypeId: typeof req.query.fuelTypeId === 'string' ? req.query.fuelTypeId : undefined,
      status,
      fromDate: typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined,
      toDate: typeof req.query.toDate === 'string' ? req.query.toDate : undefined,
      page: typeof req.query.page === 'string' ? Number.parseInt(req.query.page, 10) : undefined,
      limit: typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : undefined,
    });

    res.json(result);
  } catch (err: any) {
    if (err instanceof ReconciliationError) {
      res.status(err.statusCode).json({ success: false, code: err.code, message: err.message });
      return;
    }
    console.error('Failed to list discrepancies:', err);
    res.status(500).json({ success: false, message: 'Failed to retrieve discrepancies.' });
  }
};

export const getDiscrepancyReportById = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const result = await getDiscrepancyDetail({
      id: req.params.id,
      role: req.user!.role as UserRole,
      userStationId: req.user?.fuelStationId,
    });
    res.json(result);
  } catch (err: any) {
    if (err instanceof ReconciliationError) {
      res.status(err.statusCode).json({ success: false, code: err.code, message: err.message });
      return;
    }
    console.error('Failed to retrieve discrepancy detail:', err);
    res.status(500).json({ success: false, message: 'Failed to retrieve discrepancy details.' });
  }
};

export const submitAgricultureFindings = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const result = await recordAgricultureFindings({
      id: req.params.id,
      userId: req.user!.userId,
      rawBody: req.body,
      ipAddress: req.ip,
      userAgent: req.get('user-agent') || undefined,
    });
    res.json(result);
  } catch (err: any) {
    if (err instanceof ReconciliationError) {
      res.status(err.statusCode).json({ success: false, code: err.code, message: err.message });
      return;
    }
    console.error('Failed to record agriculture findings:', err);
    res.status(500).json({ success: false, message: 'Failed to record Agriculture findings.' });
  }
};

export const reviewDiscrepancyReport = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const result = await reviewDiscrepancy({
      id: req.params.id,
      userId: req.user!.userId,
      rawBody: req.body,
      ipAddress: req.ip,
      userAgent: req.get('user-agent') || undefined,
    });
    res.json(result);
  } catch (err: any) {
    if (err instanceof ReconciliationError) {
      res.status(err.statusCode).json({ success: false, code: err.code, message: err.message });
      return;
    }
    console.error('Failed to review discrepancy:', err);
    res.status(500).json({ success: false, message: 'Failed to update discrepancy status.' });
  }
};
