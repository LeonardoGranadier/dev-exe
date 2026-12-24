export interface TeamEvent {
  id: string;
  from: string;
  role: string;
  text: string;
  xp: number;
}

export const TEAM_EVENTS: TeamEvent[] = [
  {
    id: 'cafe-parou',
    from: 'Bruno',
    role: 'Dev Sênior',
    text: 'A cafeteira da copa parou de funcionar. Se você mexer no script de manutenção, abra uma branch só para isso.',
    xp: 15,
  },
  {
    id: 'pipeline-vermelho',
    from: 'Lívia',
    role: 'Tech Lead',
    text: 'O pipeline de integração ficou vermelho depois do último push. Rode npm test antes da próxima publicação.',
    xp: 20,
  },
  {
    id: 'sexta-sem-deploy',
    from: 'Marcos',
    role: 'Gerente de Produto',
    text: 'Nada de publicar na sexta depois das 17h. Combinado?',
    xp: 10,
  },
  {
    id: 'cliente-bug',
    from: 'Sofia',
    role: 'Suporte',
    text: 'Um cliente reclamou que o cupom de frete não aparece no carrinho. Anote para a próxima revisão.',
    xp: 15,
  },
];

export const TEAM_EVENT_CHANCE = 0.15;

export function pickTeamEvent(
  seen: string[],
  random: () => number = Math.random,
): TeamEvent | null {
  if (random() >= TEAM_EVENT_CHANCE) return null;
  const pool = TEAM_EVENTS.filter((e) => !seen.includes(e.id));
  const candidates = pool.length > 0 ? pool : TEAM_EVENTS;
  return candidates[Math.floor(random() * candidates.length)];
}
