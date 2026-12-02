const bearer = { security: [{ bearerAuth: [] }] };
const idParam = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
};
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: object) => ({ content: { 'application/json': { schema } } });
const body = (name: string) => ({ required: true, ...json(ref(name)) });
const ok = (description: string, schema?: object) => ({
  description,
  ...(schema ? json(schema) : {}),
});
const error = (description: string) => ({ description, ...json(ref('Error')) });

const e401 = { '401': error('Não autenticado') };
const e403 = { '403': error('Perfil sem permissão') };
const e404 = { '404': error('Não encontrada (ou de outro solicitante)') };
const e400 = { '400': error('Dados inválidos') };

const statusEnum = ['ABERTA', 'EM_ANALISE', 'EM_ATENDIMENTO', 'RESOLVIDA', 'CANCELADA'];
const priorityEnum = ['BAIXA', 'MEDIA', 'ALTA', 'URGENTE'];
const userSummary = {
  type: 'object',
  nullable: true,
  properties: { id: { type: 'string' }, name: { type: 'string' } },
};

export const swaggerDoc = {
  openapi: '3.0.3',
  info: {
    title: 'Resolve Aí API',
    version: '1.0.0',
    description:
      'Plataforma de gestão de ocorrências — Hackathon Fase 5 (FIAP). ' +
      'Use POST /auth/login e clique em "Authorize" com o token retornado. ' +
      'Credenciais de demonstração: gestor@resolveai.com / joao@resolveai.com (senha 123456).',
  },
  tags: [
    { name: 'Auth' },
    { name: 'Categorias' },
    { name: 'Usuários' },
    { name: 'Ocorrências' },
    { name: 'Comentários' },
    { name: 'Avaliação' },
    { name: 'Dashboard' },
    { name: 'Health' },
  ],
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'INVALID_TRANSITION' },
              message: { type: 'string' },
              details: { nullable: true },
            },
          },
        },
      },
      RegisterInput: {
        type: 'object',
        required: ['name', 'email', 'password'],
        properties: {
          name: { type: 'string', example: 'João Silva' },
          email: { type: 'string', format: 'email', example: 'novo@resolveai.com' },
          password: { type: 'string', minLength: 6, example: '123456' },
        },
      },
      LoginInput: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', example: 'gestor@resolveai.com' },
          password: { type: 'string', example: '123456' },
        },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          email: { type: 'string' },
          role: { type: 'string', enum: ['SOLICITANTE', 'GESTOR'] },
        },
      },
      Session: {
        type: 'object',
        properties: { token: { type: 'string' }, user: ref('User') },
      },
      Category: {
        type: 'object',
        properties: { id: { type: 'string' }, name: { type: 'string' } },
      },
      OccurrenceListItem: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          status: { type: 'string', enum: statusEnum },
          priority: { type: 'string', enum: priorityEnum },
          category: ref('Category'),
          locationText: { type: 'string' },
          requester: userSummary,
          assignee: userSummary,
          hasImage: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      OccurrenceDetail: {
        allOf: [
          ref('OccurrenceListItem'),
          {
            type: 'object',
            properties: {
              description: { type: 'string' },
              latitude: { type: 'number', nullable: true },
              longitude: { type: 'number', nullable: true },
              solution: { type: 'string', nullable: true },
              resolvedAt: { type: 'string', format: 'date-time', nullable: true },
              imageUrl: { type: 'string', nullable: true },
              rating: {
                type: 'object',
                nullable: true,
                properties: {
                  score: { type: 'integer' },
                  comment: { type: 'string', nullable: true },
                },
              },
              permissions: {
                type: 'object',
                properties: {
                  allowedTransitions: {
                    type: 'array',
                    items: { type: 'string', enum: statusEnum },
                  },
                  canRate: { type: 'boolean' },
                  canComment: { type: 'boolean' },
                  canManage: { type: 'boolean' },
                },
              },
            },
          },
        ],
      },
      OccurrencePage: {
        type: 'object',
        properties: {
          data: { type: 'array', items: ref('OccurrenceListItem') },
          meta: {
            type: 'object',
            properties: {
              page: { type: 'integer' },
              size: { type: 'integer' },
              total: { type: 'integer' },
              totalPages: { type: 'integer' },
            },
          },
        },
      },
      CreateOccurrenceInput: {
        type: 'object',
        required: ['title', 'description', 'categoryId', 'locationText'],
        properties: {
          title: { type: 'string', minLength: 5, maxLength: 120 },
          description: { type: 'string', minLength: 10, maxLength: 2000 },
          categoryId: { type: 'string', format: 'uuid' },
          locationText: { type: 'string', minLength: 3, maxLength: 200 },
          latitude: { type: 'number' },
          longitude: { type: 'number' },
          image: { type: 'string', format: 'binary', description: 'JPEG, PNG ou WEBP até 5 MB' },
        },
      },
      ChangeStatusInput: {
        type: 'object',
        required: ['status'],
        properties: {
          status: { type: 'string', enum: statusEnum },
          note: { type: 'string', description: 'Obrigatória ao cancelar' },
          solution: { type: 'string', description: 'Obrigatória ao resolver' },
        },
        example: { status: 'EM_ANALISE', note: 'Verificando com a zeladoria' },
      },
      ChangePriorityInput: {
        type: 'object',
        required: ['priority'],
        properties: { priority: { type: 'string', enum: priorityEnum } },
      },
      AssignInput: {
        type: 'object',
        required: ['assigneeId'],
        properties: { assigneeId: { type: 'string', format: 'uuid', nullable: true } },
      },
      HistoryEntry: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          fromStatus: { type: 'string', enum: statusEnum, nullable: true },
          toStatus: { type: 'string', enum: statusEnum },
          note: { type: 'string', nullable: true },
          changedAt: { type: 'string', format: 'date-time' },
          changedBy: ref('User'),
        },
      },
      CommentInput: {
        type: 'object',
        required: ['content'],
        properties: { content: { type: 'string', maxLength: 1000 } },
      },
      RatingInput: {
        type: 'object',
        required: ['score'],
        properties: {
          score: { type: 'integer', minimum: 1, maximum: 5 },
          comment: { type: 'string' },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Status da API e do banco',
        responses: { '200': ok('OK') },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Cria conta de solicitante',
        requestBody: body('RegisterInput'),
        responses: {
          '201': ok('Criado', ref('Session')),
          ...e400,
          '409': error('E-mail já cadastrado'),
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Autentica e retorna o JWT',
        requestBody: body('LoginInput'),
        responses: { '200': ok('OK', ref('Session')), ...e400, ...e401 },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Usuário logado',
        ...bearer,
        responses: { '200': ok('OK', ref('User')), ...e401 },
      },
    },
    '/categories': {
      get: {
        tags: ['Categorias'],
        summary: 'Categorias ativas',
        ...bearer,
        responses: { '200': ok('OK', { type: 'array', items: ref('Category') }), ...e401 },
      },
    },
    '/users/managers': {
      get: {
        tags: ['Usuários'],
        summary: 'Lista gestores (combo de responsável)',
        ...bearer,
        responses: { '200': ok('OK', { type: 'array', items: ref('User') }), ...e401, ...e403 },
      },
    },
    '/users/{id}/role': {
      patch: {
        tags: ['Usuários'],
        summary: 'Promove ou rebaixa um usuário (gestor)',
        ...bearer,
        parameters: [idParam],
        requestBody: {
          required: true,
          ...json({
            type: 'object',
            properties: { role: { type: 'string', enum: ['SOLICITANTE', 'GESTOR'] } },
          }),
        },
        responses: { '200': ok('OK', ref('User')), ...e400, ...e401, ...e403, ...e404 },
      },
    },
    '/occurrences': {
      post: {
        tags: ['Ocorrências'],
        summary: 'Registra ocorrência (multipart com imagem opcional)',
        ...bearer,
        requestBody: {
          required: true,
          content: { 'multipart/form-data': { schema: ref('CreateOccurrenceInput') } },
        },
        responses: {
          '201': ok('Criada', ref('OccurrenceDetail')),
          ...e400,
          ...e401,
          '413': error('Imagem acima do limite'),
          '415': error('Formato de imagem não suportado'),
          '422': error('Categoria inválida'),
        },
      },
      get: {
        tags: ['Ocorrências'],
        summary: 'Lista paginada (solicitante vê só as próprias)',
        ...bearer,
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'size', in: 'query', schema: { type: 'integer', default: 10, maximum: 50 } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: statusEnum } },
          { name: 'priority', in: 'query', schema: { type: 'string', enum: priorityEnum } },
          { name: 'categoryId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'assigneeId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          {
            name: 'q',
            in: 'query',
            description: 'Busca em título, descrição e local',
            schema: { type: 'string' },
          },
          {
            name: 'sort',
            in: 'query',
            schema: { type: 'string', default: 'createdAt:desc', example: 'priority:desc' },
            description: 'Campo (createdAt, updatedAt, priority, status) e direção (asc, desc)',
          },
        ],
        responses: { '200': ok('OK', ref('OccurrencePage')), ...e400, ...e401 },
      },
    },
    '/occurrences/{id}': {
      get: {
        tags: ['Ocorrências'],
        summary: 'Detalhe com permissões do usuário logado',
        ...bearer,
        parameters: [idParam],
        responses: { '200': ok('OK', ref('OccurrenceDetail')), ...e401, ...e404 },
      },
    },
    '/occurrences/{id}/image': {
      get: {
        tags: ['Ocorrências'],
        summary: 'Imagem anexada (binário)',
        ...bearer,
        parameters: [idParam],
        responses: { '200': { description: 'Imagem' }, ...e401, ...e404 },
      },
    },
    '/occurrences/{id}/status': {
      patch: {
        tags: ['Ocorrências'],
        summary: 'Muda status e grava histórico (solicitante só cancela se ABERTA)',
        ...bearer,
        parameters: [idParam],
        requestBody: body('ChangeStatusInput'),
        responses: {
          '200': ok('OK', ref('OccurrenceDetail')),
          ...e400,
          ...e401,
          ...e403,
          ...e404,
          '409': error('Alterada por outro usuário'),
          '422': error('Transição inválida'),
        },
      },
    },
    '/occurrences/{id}/priority': {
      patch: {
        tags: ['Ocorrências'],
        summary: 'Altera prioridade (gestor)',
        ...bearer,
        parameters: [idParam],
        requestBody: body('ChangePriorityInput'),
        responses: {
          '200': ok('OK', ref('OccurrenceDetail')),
          ...e400,
          ...e401,
          ...e403,
          ...e404,
          '422': error('Ocorrência finalizada'),
        },
      },
    },
    '/occurrences/{id}/assignee': {
      patch: {
        tags: ['Ocorrências'],
        summary: 'Atribui responsável (gestor). null remove',
        ...bearer,
        parameters: [idParam],
        requestBody: body('AssignInput'),
        responses: {
          '200': ok('OK', ref('OccurrenceDetail')),
          ...e400,
          ...e401,
          ...e403,
          ...e404,
          '422': error('Responsável não é gestor ou ocorrência finalizada'),
        },
      },
    },
    '/occurrences/{id}/history': {
      get: {
        tags: ['Ocorrências'],
        summary: 'Histórico de status',
        ...bearer,
        parameters: [idParam],
        responses: {
          '200': ok('OK', { type: 'array', items: ref('HistoryEntry') }),
          ...e401,
          ...e404,
        },
      },
    },
    '/occurrences/{id}/comments': {
      get: {
        tags: ['Comentários'],
        summary: 'Lista comentários',
        ...bearer,
        parameters: [idParam],
        responses: { '200': ok('OK'), ...e401, ...e404 },
      },
      post: {
        tags: ['Comentários'],
        summary: 'Adiciona comentário',
        ...bearer,
        parameters: [idParam],
        requestBody: body('CommentInput'),
        responses: {
          '201': ok('Criado'),
          ...e400,
          ...e401,
          ...e404,
          '422': error('Ocorrência cancelada'),
        },
      },
    },
    '/occurrences/{id}/rating': {
      post: {
        tags: ['Avaliação'],
        summary: 'Avalia a resolução (dono, status RESOLVIDA, uma vez)',
        ...bearer,
        parameters: [idParam],
        requestBody: body('RatingInput'),
        responses: {
          '201': ok('Criada'),
          ...e400,
          ...e401,
          ...e403,
          ...e404,
          '409': error('Já avaliada'),
          '422': error('Ocorrência não resolvida'),
        },
      },
    },
    '/dashboard/summary': {
      get: {
        tags: ['Dashboard'],
        summary: 'Indicadores (gestor)',
        ...bearer,
        parameters: [
          { name: 'from', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'to', in: 'query', schema: { type: 'string', format: 'date' } },
        ],
        responses: { '200': ok('OK'), ...e400, ...e401, ...e403 },
      },
    },
  },
};
