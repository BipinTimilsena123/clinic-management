import { asyncHandler } from '../../utils/asyncHandler.js';
import * as service from './service.js';

export const listDoctors = asyncHandler(async (req, res) => {
  const doctors = await service.listDoctors(req.query.specialization);
  res.status(200).json(doctors);
});

export const getOwnProfile = asyncHandler(async (req, res) => {
  // Authorization check: PATIENT identity is taken only from the JWT.
  const profile = await service.getOwnProfile(req.user.id);
  res.status(200).json(profile);
});

export const updateOwnProfile = asyncHandler(async (req, res) => {
  // Authorization check: PATIENT identity is taken only from the JWT.
  const profile = await service.updateOwnProfile(req.user.id, req.body);
  res.status(200).json(profile);
});

export const getDoctorVisibleProfile = asyncHandler(async (req, res) => {
  const profile = await service.getDoctorVisibleProfile(req.user.id, Number(req.params.patientId));
  res.status(200).json(profile);
});
