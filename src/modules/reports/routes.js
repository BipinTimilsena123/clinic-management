import { Router } from 'express';
import { auth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { uploadSingleReport, ensureUploadedReport } from '../../middleware/upload.js';
import * as controller from './controller.js';

const router = Router();

router.post('/', auth, requireRole('PATIENT'), uploadSingleReport, ensureUploadedReport, controller.upload);
router.get('/', auth, requireRole('PATIENT', 'DOCTOR'), controller.listReports);
router.get('/:id/download', auth, requireRole('PATIENT'), controller.download);
router.delete('/:id', auth, requireRole('PATIENT'), controller.remove);

export default router;
