import { asyncHandler } from '../../utils/asyncHandler.js';
import * as service from './service.js';

export const upload = asyncHandler(async (req, res) => {
  const report = await service.uploadReport(req.user.id, req.file, req.body.title);
  res.status(201).json({ report });
});

export const listReports = asyncHandler(async (req, res) => {
  const reports = await service.listReports(req.user, req.query);
  res.status(200).json(reports);
});

export const download = asyncHandler(async (req, res) => {
  const { report, absolutePath } = await service.getReportForDownload(
    Number(req.params.id),
    req.user.id
  );
  res.setHeader('Content-Type', report.mime_type);
  res.setHeader('Content-Disposition', `attachment; filename="${report.original_name}"`);
  res.setHeader('Content-Length', String(report.size_bytes));
  res.sendFile(absolutePath);
});

export const remove = asyncHandler(async (req, res) => {
  const result = await service.deleteReport(Number(req.params.id), req.user.id);
  res.status(200).json(result);
});
