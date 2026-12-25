import { answerIndex, forStudent, gradingCases } from './question-access';

describe('question access', () => {
  it.each([
    ['letter answer', { type: 'MCQ', options: ['x', 'y', 'z'], correctAnswer: 'c' }, 2],
    ['answer stored as option text', { type: 'MCQ', options: ['Queue', 'Stack'], correctAnswer: 'Stack' }, 1],
    ['output question using expectedOutput', { type: 'OP', options: ['30', '12'], correctAnswer: '', expectedOutput: '12' }, 1],
    ['output whose text is also a letter', { type: 'OP', options: ['B', 'A'], correctAnswer: '', expectedOutput: 'A' }, 1],
    ['letter outside the options', { type: 'MCQ', options: ['x', 'y'], correctAnswer: 'D' }, -1],
    ['answer matching no option', { type: 'OP', options: ['1', '2'], expectedOutput: '3' }, -1],
  ])('finds the correct option: %s', (_name, question, expected) => {
    expect(answerIndex(question)).toBe(expected);
  });

  const coding = {
    id: 1, type: 'PQ', correctCode: 'SECRET', explanation: 'SECRET',
    testCases: [{ input: '1', output: '2', isHidden: false }, { input: 'SECRET', output: 'SECRET', isHidden: true }],
  };

  it('never sends answers, solutions or hidden tests to students', () => {
    const choice = { id: 2, type: 'MCQ', options: ['a', 'b'], correctAnswer: 'SECRET', expectedOutput: 'SECRET', explanation: 'SECRET' };
    expect(JSON.stringify([forStudent(coding), forStudent(choice)])).not.toContain('SECRET');
    expect(forStudent(coding)).toHaveProperty('samples', [{ input: '1', output: '2', explanation: undefined }]);
  });

  it('grades with every test case and keeps hidden ones marked', () => {
    expect(gradingCases(coding).map((c: any) => c.isPublic)).toEqual([true, false]);
  });
});
