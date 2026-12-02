import type { OccurrenceStatus, Priority, Role } from '@prisma/client';

export const SEED_CATEGORIES = [
  'Iluminação',
  'Equipamento',
  'Acessibilidade',
  'Limpeza',
  'Vazamento',
  'Segurança',
  'Manutenção',
  'Outros',
];

export type SeedUserKey = 'carla' | 'roberto' | 'joao' | 'ana';

export const SEED_USERS: Record<SeedUserKey, { name: string; email: string; role: Role }> = {
  carla: { name: 'Carla Mendes', email: 'gestor@resolveai.com', role: 'GESTOR' },
  roberto: { name: 'Roberto Lima', email: 'gestora@resolveai.com', role: 'GESTOR' },
  joao: { name: 'João Silva', email: 'joao@resolveai.com', role: 'SOLICITANTE' },
  ana: { name: 'Ana Souza', email: 'ana@resolveai.com', role: 'SOLICITANTE' },
};

export interface SeedStep {
  to: OccurrenceStatus;
  hoursAgo: number;
  by: SeedUserKey;
  note?: string;
}

export interface SeedOccurrence {
  title: string;
  description: string;
  category: string;
  locationText: string;
  priority: Priority;
  requester: SeedUserKey;
  assignee?: SeedUserKey;
  createdHoursAgo: number;
  steps: SeedStep[];
  solution?: string;
  rating?: { score: number; comment?: string };
  comments?: { by: SeedUserKey; hoursAgo: number; content: string }[];
}

const day = 24;

export const SEED_OCCURRENCES: SeedOccurrence[] = [
  {
    title: 'Lâmpada queimada no hall do bloco B',
    description:
      'A lâmpada do hall de entrada do bloco B está queimada há dois dias, deixando o acesso escuro à noite.',
    category: 'Iluminação',
    locationText: 'Bloco B, hall de entrada',
    priority: 'MEDIA',
    requester: 'joao',
    createdHoursAgo: 5,
    steps: [],
  },
  {
    title: 'Vazamento no teto da garagem',
    description:
      'Há uma infiltração com gotejamento constante sobre a vaga 32 da garagem, formando poça no piso.',
    category: 'Vazamento',
    locationText: 'Garagem subsolo, vaga 32',
    priority: 'ALTA',
    requester: 'ana',
    createdHoursAgo: 20,
    steps: [],
  },
  {
    title: 'Portão da garagem não fecha sozinho',
    description:
      'O portão automático da garagem não está fechando após a passagem dos carros, ficando aberto.',
    category: 'Segurança',
    locationText: 'Portão principal da garagem',
    priority: 'URGENTE',
    requester: 'joao',
    assignee: 'carla',
    createdHoursAgo: 2 * day,
    steps: [
      {
        to: 'EM_ANALISE',
        hoursAgo: 2 * day - 3,
        by: 'carla',
        note: 'Acionando a empresa do portão',
      },
    ],
    comments: [
      { by: 'carla', hoursAgo: 2 * day - 4, content: 'Técnico agendado para amanhã pela manhã.' },
      {
        by: 'joao',
        hoursAgo: 2 * day - 6,
        content: 'Obrigado! Enquanto isso o porteiro está fechando manualmente.',
      },
    ],
  },
  {
    title: 'Rampa de acesso com piso solto',
    description:
      'O piso da rampa de acessibilidade da entrada social está com placas soltas, risco para cadeirantes.',
    category: 'Acessibilidade',
    locationText: 'Entrada social, rampa lateral',
    priority: 'ALTA',
    requester: 'ana',
    assignee: 'roberto',
    createdHoursAgo: 9 * day,
    steps: [
      { to: 'EM_ANALISE', hoursAgo: 9 * day - 5, by: 'roberto' },
      {
        to: 'EM_ATENDIMENTO',
        hoursAgo: 8 * day,
        by: 'roberto',
        note: 'Material comprado, aguardando pedreiro',
      },
    ],
  },
  {
    title: 'Elevador social parando entre andares',
    description:
      'O elevador social do bloco A parou entre o 3º e o 4º andar duas vezes nesta semana.',
    category: 'Equipamento',
    locationText: 'Bloco A, elevador social',
    priority: 'URGENTE',
    requester: 'joao',
    assignee: 'carla',
    createdHoursAgo: 3 * day,
    steps: [
      { to: 'EM_ANALISE', hoursAgo: 3 * day - 1, by: 'carla' },
      {
        to: 'EM_ATENDIMENTO',
        hoursAgo: 2 * day,
        by: 'carla',
        note: 'Empresa de manutenção acionada',
      },
    ],
  },
  {
    title: 'Lixeira do playground quebrada',
    description:
      'A lixeira de coleta seletiva do playground está com a tampa quebrada e o lixo espalhando.',
    category: 'Limpeza',
    locationText: 'Playground',
    priority: 'BAIXA',
    requester: 'ana',
    assignee: 'roberto',
    createdHoursAgo: 20 * day,
    steps: [
      { to: 'EM_ANALISE', hoursAgo: 20 * day - 4, by: 'roberto' },
      { to: 'EM_ATENDIMENTO', hoursAgo: 19 * day, by: 'roberto' },
      { to: 'RESOLVIDA', hoursAgo: 18 * day, by: 'roberto', note: 'Troca realizada' },
    ],
    solution: 'Lixeira substituída por modelo novo com tampa reforçada.',
    rating: { score: 5, comment: 'Resolvido rápido, obrigada!' },
  },
  {
    title: 'Refletor da quadra apagado',
    description:
      'Um dos refletores da quadra poliesportiva não acende, prejudicando o uso à noite.',
    category: 'Iluminação',
    locationText: 'Quadra poliesportiva',
    priority: 'MEDIA',
    requester: 'joao',
    assignee: 'carla',
    createdHoursAgo: 30 * day,
    steps: [
      { to: 'EM_ANALISE', hoursAgo: 30 * day - 2, by: 'carla' },
      { to: 'EM_ATENDIMENTO', hoursAgo: 28 * day, by: 'carla' },
      { to: 'RESOLVIDA', hoursAgo: 25 * day, by: 'carla' },
    ],
    solution: 'Reator do refletor substituído pelo eletricista.',
    rating: { score: 4, comment: 'Demorou um pouco, mas ficou ótimo.' },
  },
  {
    title: 'Torneira pingando na área de churrasco',
    description: 'A torneira da pia da churrasqueira 2 está pingando continuamente mesmo fechada.',
    category: 'Vazamento',
    locationText: 'Área de churrasco, churrasqueira 2',
    priority: 'BAIXA',
    requester: 'ana',
    assignee: 'carla',
    createdHoursAgo: 12 * day,
    steps: [
      { to: 'EM_ANALISE', hoursAgo: 12 * day - 6, by: 'carla' },
      { to: 'EM_ATENDIMENTO', hoursAgo: 11 * day, by: 'carla' },
      { to: 'RESOLVIDA', hoursAgo: 11 * day - 5, by: 'carla' },
    ],
    solution: 'Reparo do vedante da torneira.',
  },
  {
    title: 'Interfone do apartamento 302 sem som',
    description: 'O interfone do apartamento 302 do bloco A não recebe o áudio da portaria.',
    category: 'Equipamento',
    locationText: 'Bloco A, apartamento 302',
    priority: 'MEDIA',
    requester: 'joao',
    assignee: 'roberto',
    createdHoursAgo: 40 * day,
    steps: [
      { to: 'EM_ANALISE', hoursAgo: 40 * day - 3, by: 'roberto' },
      { to: 'EM_ATENDIMENTO', hoursAgo: 38 * day, by: 'roberto' },
      { to: 'RESOLVIDA', hoursAgo: 35 * day, by: 'roberto' },
    ],
    solution: 'Fiação do interfone refeita no quadro do andar.',
    rating: { score: 3 },
  },
  {
    title: 'Escada de incêndio suja',
    description:
      'A escada de incêndio do bloco B está com acúmulo de poeira e caixas deixadas por moradores.',
    category: 'Limpeza',
    locationText: 'Bloco B, escada de incêndio',
    priority: 'MEDIA',
    requester: 'ana',
    createdHoursAgo: 15 * day,
    steps: [
      {
        to: 'CANCELADA',
        hoursAgo: 15 * day - 2,
        by: 'ana',
        note: 'Registrei em duplicidade, a limpeza já foi feita.',
      },
    ],
  },
  {
    title: 'Pintura descascando no salão de festas',
    description: 'A parede do fundo do salão de festas está com a pintura descascando por umidade.',
    category: 'Manutenção',
    locationText: 'Salão de festas',
    priority: 'BAIXA',
    requester: 'joao',
    assignee: 'roberto',
    createdHoursAgo: 25 * day,
    steps: [
      { to: 'EM_ANALISE', hoursAgo: 25 * day - 8, by: 'roberto' },
      {
        to: 'CANCELADA',
        hoursAgo: 24 * day,
        by: 'roberto',
        note: 'Será tratada na reforma geral aprovada em assembleia.',
      },
    ],
  },
  {
    title: 'Câmera da portaria sem imagem',
    description:
      'A câmera que monitora a portaria social está sem imagem no monitor do porteiro desde ontem.',
    category: 'Segurança',
    locationText: 'Portaria social',
    priority: 'ALTA',
    requester: 'ana',
    assignee: 'carla',
    createdHoursAgo: 6 * day,
    steps: [
      { to: 'EM_ANALISE', hoursAgo: 6 * day - 1, by: 'carla' },
      { to: 'EM_ATENDIMENTO', hoursAgo: 5 * day, by: 'carla' },
      { to: 'RESOLVIDA', hoursAgo: 4 * day, by: 'carla', note: 'Fonte trocada' },
    ],
    solution: 'Fonte de alimentação da câmera substituída.',
    rating: { score: 5 },
  },
];
