import { Router } from 'express';
import { auth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/requireRole.js';
import * as controller from './controller.js';

export const appointmentNotesRouter = Router();
appointmentNotesRouter.post('/:id/notes', auth, requireRole('DOCTOR'), controller.create);
appointmentNotesRouter.get('/:id/notes', auth, controller.listForAppointment);

export const notesRouter = Router();
notesRouter.get('/:id', auth, controller.getOne);
notesRouter.patch('/:id', auth, requireRole('DOCTOR'), controller.update);
notesRouter.delete('/:id', auth, requireRole('DOCTOR'), controller.remove);
