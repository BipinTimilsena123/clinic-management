export const appointmentTransitions = {
  REQUESTED: ['ACCEPTED', 'REJECTED'],
  ACCEPTED: ['COMPLETED']
};

export function canTransition(from, to) {
  return Boolean(appointmentTransitions[from]?.includes(to));
}
