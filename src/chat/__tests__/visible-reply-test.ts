import { visibleReply } from '@/chat/visible-reply';

describe('visibleReply', () => {
  test('returns plain replies unchanged', () => {
    expect(visibleReply('Hello from the phone.')).toBe('Hello from the phone.');
  });

  test('strips a closed think block', () => {
    expect(visibleReply('<think>plan the answer</think>\nPoznań is worth a day.')).toBe(
      '\nPoznań is worth a day.',
    );
  });

  test('hides an unfinished think block while tokens are still streaming', () => {
    expect(visibleReply('Intro. <think>still reasoning')).toBe('Intro. ');
  });
});
