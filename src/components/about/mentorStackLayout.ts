export const MAX_VISIBLE_MENTOR_STACK_LAYERS = 4;

export type MentorLayoutMode = 'hidden' | 'single' | 'static' | 'stack';

export function getMentorLayoutMode(count: number, isMobile: boolean, reducedMotion: boolean): MentorLayoutMode {
  if (count <= 0) return 'hidden';
  if (count === 1) return 'single';
  if (count < MAX_VISIBLE_MENTOR_STACK_LAYERS || isMobile || reducedMotion) return 'static';
  return 'stack';
}

export function getMentorStackLayer(index: number): number {
  return Math.min(Math.max(0, Math.floor(index)), MAX_VISIBLE_MENTOR_STACK_LAYERS - 1);
}

export function promoteMentor(mentorIds: string[], mentorId: string): string[] {
  const index = mentorIds.indexOf(mentorId);
  if (index <= 0) return mentorIds;
  return [mentorId, ...mentorIds.slice(0, index), ...mentorIds.slice(index + 1)];
}

export function cycleMentorIds(mentorIds: string[], direction: 1 | -1): string[] {
  if (mentorIds.length < 2) return mentorIds;
  return direction === 1
    ? [...mentorIds.slice(1), mentorIds[0]]
    : [mentorIds[mentorIds.length - 1], ...mentorIds.slice(0, -1)];
}
