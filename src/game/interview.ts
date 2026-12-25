export interface InterviewQuestion {
  prompt: string;
  options: string[];
  answer: number;
}

export interface InterviewState {
  level: number;
  step: number;
  correct: number;
  passed: boolean | null;
}

export const INTERVIEW_QUESTIONS: InterviewQuestion[] = [
  {
    prompt: 'Qual comando mostra o histórico de commits de um repositório?',
    options: ['git status', 'git log', 'git push', 'git clone'],
    answer: 1,
  },
  {
    prompt: 'Qual comando mostra o caminho do diretório em que você está?',
    options: ['ls', 'cd', 'pwd', 'mkdir'],
    answer: 2,
  },
  {
    prompt: 'Para que serve o comando git add?',
    options: [
      'Enviar os commits ao repositório remoto',
      'Preparar alterações para o próximo commit',
      'Criar um novo repositório',
      'Desfazer o último commit',
    ],
    answer: 1,
  },
];

export const INTERVIEW_PASS_SCORE = 2;

export function interviewPassed(correct: number): boolean {
  return correct >= INTERVIEW_PASS_SCORE;
}
