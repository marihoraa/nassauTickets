export const TICKET_TYPES = {
  SP: {
    code: 'SP',
    label: 'Atendimento Prioritário',
    shortLabel: 'Prioritário',
    description:
      'Lei nº 10.048/2000: pessoas com 60 anos ou mais, gestantes, lactantes, PcD, pessoas com TEA e acompanhantes com criança de colo.',
    targetMinutes: 15,
    varianceLabel: '15 min (± 5 min)',
    speechName: 'Senha Prioritária',
  },
  SE: {
    code: 'SE',
    label: 'Retirada de Exames',
    shortLabel: 'Exames',
    description:
      'Entrega de laudos, resultados impressos, mídias de imagem e protocolos laboratoriais liberados.',
    targetMinutes: 2,
    varianceLabel: '< 2 min (1 min em 95% / 5 min em 5%)',
    speechName: 'Senha para retirada de exames',
  },
  SG: {
    code: 'SG',
    label: 'Atendimento Geral',
    shortLabel: 'Geral',
    description:
      'Abertura de ficha, autorização de convênios, orçamento, cadastro de pedidos médicos e encaminhamento para coleta.',
    targetMinutes: 5,
    varianceLabel: '5 min (± 3 min)',
    speechName: 'Senha Geral',
  },
};

export const TICKET_STATES = {
  EMITIDA: 'EMITIDA',
  AGUARDANDO: 'AGUARDANDO',
  CHAMADA: 'CHAMADA',
  CHAMADA_NOVAMENTE: 'CHAMADA_NOVAMENTE',
  EM_ATENDIMENTO: 'EM_ATENDIMENTO',
  ATENDIDA: 'ATENDIDA',
  NAO_COMPARECEU: 'NÃO_COMPARECEU',
};

export const STATE_LABELS = {
  EMITIDA: 'Emitida',
  AGUARDANDO: 'Aguardando',
  CHAMADA: '1ª Chamada',
  CHAMADA_NOVAMENTE: '2ª Chamada',
  EM_ATENDIMENTO: 'Em Atendimento',
  ATENDIDA: 'Atendida',
  'NÃO_COMPARECEU': 'Não Compareceu',
};

export const STATE_FLOW_ORDER = [
  'EMITIDA',
  'AGUARDANDO',
  'CHAMADA',
  'CHAMADA_NOVAMENTE',
  'EM_ATENDIMENTO',
  'ATENDIDA',
];

export function getDateKey(date = new Date()) {
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yy}${mm}${dd}`;
}

export function buildTicketCode(type, sequence, date = new Date()) {
  const seqPart = String(sequence).padStart(3, '0');
  return `${getDateKey(date)}-${type}${seqPart}`;
}

export function isWithinBusinessHours(shiftMode = 'simulated_open', now = new Date()) {
  if (shiftMode === 'simulated_open') return true;
  if (shiftMode === 'simulated_closed') return false;
  const h = now.getHours();
  return h >= 7 && h < 17;
}

export function pickNextTicketByRule(tickets, lastCalledPriority) {
  const waiting = tickets
    .filter((t) => t.status === TICKET_STATES.AGUARDANDO && !t.discarded)
    .sort((a, b) => new Date(a.issuedAt) - new Date(b.issuedAt));

  if (waiting.length === 0) return null;

  const order = lastCalledPriority === 'SP' ? ['SE', 'SG', 'SP'] : ['SP', 'SE', 'SG'];
  for (const prio of order) {
    const found = waiting.find((t) => t.type === prio);
    if (found) return found;
  }
  return waiting[0];
}

export function getExpectedNextCycleSlot(lastCalledPriority) {
  if (lastCalledPriority === 'SP') {
    return 'Próxima prioridade do ciclo: Retirada de Exames (SE) ou Geral (SG)';
  }
  return 'Próxima prioridade do ciclo: Prioritária (SP)';
}
