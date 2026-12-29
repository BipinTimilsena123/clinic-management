import { asyncHandler } from '../../utils/asyncHandler.js';
import * as service from './service.js';

export const createAppointment = asyncHandler(async (req, res) => {
  const result = await service.createAppointment(req.user.id, req.body);
  res.status(201).json(result);
});

export const listAppointments = asyncHandler(async (req, res) => {
  const appointments = await service.listAppointments(req.user);
  res.status(200).json(appointments);
});

export const updateAppointmentStatus = asyncHandler(async (req, res) => {
  const result = await service.updateAppointmentStatus(req.user.id, Number(req.params.id), req.body);
  res.status(200).json(result);
});
