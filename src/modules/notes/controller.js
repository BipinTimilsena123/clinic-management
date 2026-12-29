import { asyncHandler } from '../../utils/asyncHandler.js';
import * as service from './service.js';

export const create = asyncHandler(async (req, res) => {
  const note = await service.createNote(Number(req.params.id), req.user.id, req.body.note);
  res.status(201).json(note);
});

export const listForAppointment = asyncHandler(async (req, res) => {
  const notes = await service.listNotes(Number(req.params.id), req.user.id);
  res.status(200).json(notes);
});

export const getOne = asyncHandler(async (req, res) => {
  const note = await service.getNote(Number(req.params.id), req.user.id);
  res.status(200).json(note);
});

export const update = asyncHandler(async (req, res) => {
  const note = await service.updateNote(Number(req.params.id), req.user.id, req.body.note);
  res.status(200).json(note);
});

export const remove = asyncHandler(async (req, res) => {
  const result = await service.deleteNote(Number(req.params.id), req.user.id);
  res.status(200).json(result);
});
