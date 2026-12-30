/** Whether a project keeps its protective film: true for the ones Hakim says they're still learning. */
export const stillLearning = (role: string) => /\blearning\b/.test(role);
