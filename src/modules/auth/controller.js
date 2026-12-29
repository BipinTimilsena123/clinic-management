import { asyncHandler } from '../../utils/asyncHandler.js';
import * as service from './service.js';

export const register = asyncHandler(async (req, res) => {
  const user = await service.register(req.body);
  res.status(201).json(user);
});

export const login = asyncHandler(async (req, res) => {
  const result = await service.login(req.body);
  res.status(200).json(result);
});
