import { Router } from 'express';
import { auth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/requireRole.js';
import * as controller from './controller.js';

const router = Router();

router.get('/doctors', auth, controller.listDoctors);
router.get('/patients/me/profile', auth, requireRole('PATIENT'), controller.getOwnProfile);
router.put('/patients/me/profile', auth, requireRole('PATIENT'), controller.updateOwnProfile);
router.get('/patients/:patientId/profile', auth, requireRole('DOCTOR'), controller.getDoctorVisibleProfile);

export default router;
