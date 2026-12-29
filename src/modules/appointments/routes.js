import { Router } from 'express';
import { auth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/requireRole.js';
import * as controller from './controller.js';

const router = Router();

router.post('/', auth, requireRole('PATIENT'), controller.createAppointment);
router.get('/', auth, requireRole('PATIENT', 'DOCTOR'), controller.listAppointments);
router.patch('/:id/status', auth, requireRole('DOCTOR'), controller.updateAppointmentStatus);

export default router;
